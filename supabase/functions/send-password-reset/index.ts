import { createClient } from 'npm:@supabase/supabase-js@2';

const APP_URL = Deno.env.get('APP_URL') || 'https://health-id-partner-hub.vercel.app';
const BREVO_SENDER_EMAIL = Deno.env.get('BREVO_SENDER_EMAIL') || 'hidirectoryhq@gmail.com';
const BREVO_SENDER_NAME = Deno.env.get('BREVO_SENDER_NAME') || 'Health ID';

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': APP_URL,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json',
  };
}

function esc(s: string) {
  return String(s ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

Deno.serve(async (req: Request) => {
  const headers = corsHeaders();
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers });
  try {
    const BREVO_API_KEY = Deno.env.get('BREVO_API_KEY');
    if (!BREVO_API_KEY) throw new Error('Email service not configured — set BREVO_API_KEY');
    const url = Deno.env.get('SUPABASE_URL');
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !serviceKey) throw new Error('Server not configured');

    const body = await req.json().catch(() => ({}));
    const rawEmail = String(body.email || '').trim().toLowerCase();
    if (!rawEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) throw new Error('Enter a valid email address');

    const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

    const { data: profile } = await admin.from('profiles').select('id,status').ilike('email', rawEmail).maybeSingle();
    if (!profile || profile.status !== 'active') {
      return new Response(JSON.stringify({ message: 'If an account exists, a reset link has been sent.' }), { headers });
    }

    const { data, error } = await admin.auth.admin.generateLink({
      type: 'recovery',
      email: rawEmail,
      options: { redirectTo: APP_URL + '/auth/callback' },
    });
    if (error) throw new Error(error.message);

    const rec = data as unknown as {
      properties?: { action_link?: string; email_otp?: string; hashed_token?: string };
      email_otp?: string;
      hashed_token?: string;
    };
    const code = rec.email_otp || rec.properties?.email_otp || '';
    let actionLink: string | undefined = rec.properties?.action_link;
    if (!actionLink && rec.hashed_token) {
      actionLink = `${url}/auth/v1/verify?token=${rec.hashed_token}&type=recovery&redirect_to=${encodeURIComponent(APP_URL + '/auth/callback')}`;
    }
    if (!actionLink && rec.properties?.hashed_token) {
      actionLink = `${url}/auth/v1/verify?token=${rec.properties.hashed_token}&type=recovery&redirect_to=${encodeURIComponent(APP_URL + '/auth/callback')}`;
    }
    if (!actionLink) throw new Error('Could not generate reset link — try again');

    const html = `
      <div style="font-family:Inter,Helvetica,Arial,sans-serif;max-width:600px;margin:0 auto;background:#ffffff">
        <div style="background:#142b59;padding:22px 28px;border-radius:14px 14px 0 0">
          <div style="color:#92b1ee;font-size:9px;letter-spacing:0.16em;font-weight:700">HEALTH ID · PARTNER HUB</div>
          <div style="color:#ffffff;font-size:18px;font-weight:700;margin-top:6px;letter-spacing:-0.02em">Reset your password</div>
          <div style="color:#9eb0ce;font-size:11px;margin-top:4px">Health ID Partner Hub — secure workspace access</div>
        </div>
        <div style="border:1px solid #e8ecf2;border-top:0;border-radius:0 0 14px 14px;padding:26px">
          <p style="font-size:12px;color:#5a6980;line-height:1.75;margin:0 0 14px">We received a request to reset the password for <strong style="color:#172235">${esc(rawEmail)}</strong>. Choose a new password with the button below. This link expires in 10 minutes and can be used once.</p>
          <div style="text-align:center;margin:20px 0">
            <a href="${esc(actionLink)}" style="display:inline-block;background:#1F4FD8;color:#ffffff;text-decoration:none;font-size:13px;font-weight:600;padding:12px 22px;border-radius:9px">Reset password</a>
          </div>
          <p style="font-size:11px;color:#7c8798;line-height:1.7;margin:0 0 10px">If the button doesn't work, copy and paste this link into your browser:</p>
          <p style="font-size:10px;color:#344054;word-break:break-all;background:#f9fbff;border:1px solid #e8ecf2;border-radius:8px;padding:10px 12px;margin:0 0 14px">${esc(actionLink)}</p>
          ${code ? `<div style="margin:14px 0;padding:12px 14px;background:#edf2ff;border:1px solid #dde6fc;border-radius:9px;text-align:center"><div style="font-size:10px;letter-spacing:0.08em;color:#5a6980;font-weight:700">OR USE THIS CODE AT THE RESET PAGE</div><div style="font-size:22px;letter-spacing:0.22em;font-weight:700;color:#1F4FD8;margin-top:6px">${esc(code)}</div><div style="font-size:10px;color:#7c8798;margin-top:4px">Type: recovery · valid 10 minutes</div></div>` : ``}
          <p style="font-size:11px;color:#8b97a9;line-height:1.7;margin:14px 0 0">If you didn't request this, you can safely ignore this email — your password will not change. Access is by invitation. Questions? Contact <a href="mailto:${esc(BREVO_SENDER_EMAIL)}" style="color:#1F4FD8">${esc(BREVO_SENDER_EMAIL)}</a>.</p>
          <div style="margin-top:18px;padding-top:14px;border-top:1px solid #eef2f6">
            <p style="margin:0;font-size:10px;color:#9aa3b2;line-height:1.7">This link was generated for audit. Nigeria Data Protection Act 2023 applies. Gov. house along tanke, Ilorin — Health Identity Directory.</p>
          </div>
        </div>
      </div>`.trim();

    const brevoRes = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: { name: BREVO_SENDER_NAME, email: BREVO_SENDER_EMAIL },
        to: [{ email: rawEmail }],
        subject: 'Health ID — Reset your password',
        htmlContent: html,
        textContent: `Reset your password: ${actionLink} (expires in 10 minutes). If you didn't request this, ignore this email.`,
        tags: ['password-reset'],
      }),
    });
    if (!brevoRes.ok) throw new Error('Could not send email: ' + (await brevoRes.text()).slice(0, 400));
    return new Response(JSON.stringify({ message: 'Reset link sent' }), { headers });
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Unable to send reset link';
    return new Response(JSON.stringify({ error: msg }), { status: 400, headers: corsHeaders() });
  }
});
