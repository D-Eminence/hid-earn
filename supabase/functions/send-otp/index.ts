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
  return String(s ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

Deno.serve(async (req: Request) => {
  const headers = corsHeaders();
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers });
  }
  try {
    const BREVO_API_KEY = Deno.env.get('BREVO_API_KEY');
    if (!BREVO_API_KEY) throw new Error('Email service not configured — set BREVO_API_KEY');
    const url = Deno.env.get('SUPABASE_URL');
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !serviceKey) throw new Error('Server not configured');
    const body = await req.json().catch(() => ({}));
    const rawEmail = String(body.email || '').trim().toLowerCase();
    if (!rawEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      throw new Error('Enter a valid email address');
    }

    const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

    const { data: profile } = await admin.from('profiles').select('id,status').ilike('email', rawEmail).maybeSingle();
    if (!profile || profile.status !== 'active') {
      return new Response(JSON.stringify({ message: 'If an account exists, a code has been sent.' }), { headers });
    }

    const { data, error } = await admin.auth.admin.generateLink({
      type: 'magiclink',
      email: rawEmail,
      options: { redirectTo: APP_URL + '/auth/callback' },
    });
    if (error) throw new Error(error.message);
    const rec = data as unknown as { email_otp?: string; properties?: { email_otp?: string } };
    const code = rec.email_otp || rec.properties?.email_otp;
    if (!code) throw new Error('Could not generate a code — try again');

    const html = `
      <div style="font-family:Inter,Helvetica,Arial,sans-serif;max-width:600px;margin:0 auto;background:#ffffff">
        <div style="background:#142b59;padding:22px 28px;border-radius:14px 14px 0 0">
          <div style="color:#92b1ee;font-size:9px;letter-spacing:0.16em;font-weight:700">HEALTH ID · PARTNER HUB</div>
          <div style="color:#ffffff;font-size:18px;font-weight:700;margin-top:6px;letter-spacing:-0.02em">Your verification code</div>
          <div style="color:#9eb0ce;font-size:11px;margin-top:4px">One-time sign-in · expires in 10 minutes</div>
        </div>
        <div style="border:1px solid #e8ecf2;border-top:0;border-radius:0 0 14px 14px;padding:26px">
          <p style="font-size:12px;color:#5a6980;line-height:1.75;margin:0 0 16px">Hi there — use this code to sign in to <strong style="color:#172235">Health ID Partner Hub</strong>. It was requested for <strong style="color:#172235">${esc(rawEmail)}</strong> and can be used once.</p>
          <div style="background:#edf2ff;border:1px solid #dde6fc;border-radius:12px;padding:20px;text-align:center;margin:18px 0">
            <div style="font-size:10px;letter-spacing:0.14em;color:#5a6980;font-weight:700">VERIFICATION CODE</div>
            <div style="font-size:30px;letter-spacing:0.32em;font-weight:800;color:#1F4FD8;margin-top:8px;line-height:1">${esc(code)}</div>
            <div style="font-size:10px;color:#7c8798;margin-top:10px">Valid for 10 minutes · single use · do not share</div>
          </div>
          <p style="font-size:11px;color:#8b97a9;line-height:1.7;margin:0">If you didn't request this, you can safely ignore this email — no changes will be made. Access is by invitation. Questions? Contact your Health ID administrator at <a href="mailto:${esc(BREVO_SENDER_EMAIL)}" style="color:#1F4FD8">${esc(BREVO_SENDER_EMAIL)}</a>.</p>
          <div style="margin-top:18px;padding-top:14px;border-top:1px solid #eef2f6">
            <p style="margin:0;font-size:10px;color:#9aa3b2;line-height:1.7">Health Identity Directory · Gov. house along tanke, Ilorin · Nigeria Data Protection Act 2023 applies. This is an automated message — please do not reply.</p>
          </div>
        </div>
      </div>`.trim();

    const brevoRes = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: { name: BREVO_SENDER_NAME, email: BREVO_SENDER_EMAIL },
        to: [{ email: rawEmail }],
        subject: 'Health ID — Your verification code',
        htmlContent: html,
        textContent: `Your Health ID verification code is ${code}. It expires in 10 minutes and is single-use. Requested for ${rawEmail}. If you didn't request it, ignore this email.`,
        tags: ['otp'],
      }),
    });
    if (!brevoRes.ok) throw new Error('Could not send email: ' + (await brevoRes.text()).slice(0, 400));
    return new Response(JSON.stringify({ message: 'Code sent' }), { headers });
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Unable to send code';
    return new Response(JSON.stringify({ error: msg }), { status: 400, headers: corsHeaders() });
  }
});
