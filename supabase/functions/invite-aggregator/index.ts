import { createClient } from 'npm:@supabase/supabase-js@2';

const appUrl = Deno.env.get('APP_URL') || 'https://health-id-partner-hub.vercel.app';
const senderEmail = Deno.env.get('BREVO_SENDER_EMAIL') || Deno.env.get('HEALTH_ID_EMAIL') || 'hidirectoryhq@gmail.com';
const senderName = Deno.env.get('BREVO_SENDER_NAME') || 'Health ID';

const headers = {
  'Access-Control-Allow-Origin': appUrl,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Content-Type': 'application/json',
};

function esc(s: string) {
  return String(s ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers });
  try {
    if (!appUrl) throw new Error('APP_URL must be configured');
    const url = Deno.env.get('SUPABASE_URL');
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !serviceKey) throw new Error('Server not configured');
    const brevoKey = Deno.env.get('BREVO_API_KEY');
    if (!brevoKey) throw new Error('Email service not configured — set BREVO_API_KEY in Supabase secrets');

    const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

    const bearer = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
    if (!bearer) return new Response(JSON.stringify({ error: 'Authentication required' }), { status: 401, headers });
    const { data: { user }, error: authErr } = await admin.auth.getUser(bearer);
    if (authErr || !user) return new Response(JSON.stringify({ error: 'Invalid session' }), { status: 401, headers });

    const { data: actor } = await admin.from('profiles').select('*').eq('auth_user_id', user.id).eq('status', 'active').single();
    if (!actor || !['admin', 'master'].includes(actor.role)) throw new Error('Not authorized to invite');

    const { aggregator_id } = await req.json();
    if (!aggregator_id) throw new Error('Missing aggregator_id');
    const { data: target, error } = await admin.from('aggregators').select('*,profiles!inner(*)').eq('id', aggregator_id).single();
    if (error || !target) throw new Error('Aggregator not found');
    if (target.status !== 'active' || target.profiles.status !== 'active') throw new Error('Activate this aggregator before sending an invitation');
    if (actor.role === 'master') {
      const { data: master } = await admin.from('aggregators').select('id').eq('profile_id', actor.id).eq('status', 'active').single();
      if (!master || target.parent_aggregator_id !== master.id || target.aggregator_type !== 'field') throw new Error('Outside your team');
    }
    if (target.profiles.auth_user_id) return new Response(JSON.stringify({ message: 'Account already invited' }), { headers });

    // Use admin.generateLink + Brevo — bypasses Supabase SMTP entirely (no 42s rate limit, no noreply@mail.app.supabase.io)
    const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
      type: 'invite',
      email: target.profiles.email,
      options: { redirectTo: appUrl + '/auth/callback' },
    });
    if (linkErr) throw linkErr;

    const inviteUserId =
      (linkData as unknown as { id?: string; user?: { id: string } })?.id ||
      (linkData as unknown as { user?: { id: string } })?.user?.id;

    // Properties holds action_link / hashed_token per GoTrue; top-level is fallback
    const props = (linkData as unknown as { properties?: { action_link?: string; hashed_token?: string } })?.properties;
    let actionLink: string | undefined = props?.action_link || (linkData as unknown as { action_link?: string })?.action_link;
    if (!actionLink) {
      const ht = props?.hashed_token || (linkData as unknown as { hashed_token?: string })?.hashed_token;
      if (ht) actionLink = `${url}/auth/v1/verify?token=${ht}&type=invite&redirect_to=${encodeURIComponent(appUrl + '/auth/callback')}`;
    }
    if (!actionLink) throw new Error('Could not generate invitation link — try again');
    if (!inviteUserId) {
      // Re-list to resolve user id if generateLink shape differs
      const listed = await admin.auth.admin.listUsers();
      const found = (listed.data?.users || []).find((u) => (u.email || '').toLowerCase() === String(target.profiles.email).toLowerCase());
      if (found) {
        const { error: linkError2 } = await admin.from('profiles').update({ auth_user_id: found.id }).eq('id', target.profile_id).is('auth_user_id', null);
        if (linkError2) throw new Error('Could not link account; invitation rolled back. Retry invitation.');
      } else {
        throw new Error('Invitation created but account lookup failed — contact support');
      }
    } else {
      const { error: linkError } = await admin.from('profiles').update({ auth_user_id: inviteUserId }).eq('id', target.profile_id).is('auth_user_id', null);
      if (linkError) {
        try { await admin.auth.admin.deleteUser(inviteUserId); } catch { /* ignore */ }
        throw new Error('Could not link account; invitation rolled back. Retry invitation.');
      }
    }

    const recipientName = String(target.profiles.full_name || target.profiles.email);
    const recipientEmail = String(target.profiles.email);
    const recipientRole = String(target.profiles.role || target.aggregator_type);

    const html = `<div style="font-family:Inter,Helvetica,Arial,sans-serif;max-width:600px;margin:0 auto;background:#ffffff">`
      + `<div style="background:#142b59;padding:22px 28px;border-radius:14px 14px 0 0"><div style="color:#92b1ee;font-size:9px;letter-spacing:0.16em;font-weight:700">HEALTH ID · PARTNER HUB</div><div style="color:#ffffff;font-size:18px;font-weight:700;margin-top:6px;letter-spacing:-0.02em">You have been invited to Health ID Partner Hub</div><div style="color:#9eb0ce;font-size:11px;margin-top:4px">Health Identity Directory · Partner network</div></div>`
      + `<div style="border:1px solid #e8ecf2;border-top:0;border-radius:0 0 14px 14px;padding:26px">`
      + `<p style="font-size:12px;color:#5a6980;line-height:1.75;margin:0 0 14px">Hi ${esc(recipientName)} — <strong style="color:#172235">Health ID</strong> invited you as a <strong style="text-transform:capitalize">${esc(recipientRole)}</strong> on the Health ID Partner Hub. Accept your invitation to set your password and access your workspace.</p>`
      + `<div style="text-align:center;margin:20px 0"><a href="${esc(actionLink)}" style="display:inline-block;background:#1F4FD8;color:#ffffff;text-decoration:none;font-size:13px;font-weight:600;padding:12px 22px;border-radius:9px">Accept invitation &amp; set password</a></div>`
      + `<p style="font-size:11px;color:#7c8798;line-height:1.7;margin:0 0 8px">If the button does not work, copy and paste this link into your browser:</p><p style="font-size:10px;color:#344054;word-break:break-all;background:#f9fbff;border:1px solid #e8ecf2;border-radius:8px;padding:10px 12px;margin:0">${esc(actionLink)}</p>`
      + `<p style="font-size:11px;color:#8b97a9;line-height:1.7;margin:14px 0 0">This invitation expires in 24 hours and can be used once. After accepting you will be asked to agree to the Aggregator Participation Agreement before accessing the workspace. Questions? Contact <a href="mailto:${esc(senderEmail)}" style="color:#1F4FD8">${esc(senderEmail)}</a>.</p>`
      + `<div style="margin-top:18px;padding-top:14px;border-top:1px solid #eef2f6"><p style="margin:0;font-size:10px;color:#9aa3b2;line-height:1.7">Health Identity Directory · Gov. house along tanke, Ilorin · Nigeria Data Protection Act 2023 applies. This is an automated invitation.</p></div></div></div>`;

    const brevoRes = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': brevoKey, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: { name: senderName, email: senderEmail },
        to: [{ email: recipientEmail, name: recipientName }],
        subject: 'Health ID — You have been invited to Partner Hub',
        htmlContent: html,
        textContent: `You have been invited to Health ID Partner Hub as ${recipientRole}. Accept: ${actionLink}`,
        tags: ['invite'],
      }),
    });
    if (!brevoRes.ok) {
      const detail = await brevoRes.text();
      throw new Error(`Invitation created but email failed (${brevoRes.status}): ${detail.slice(0, 400)}`);
    }

    return new Response(JSON.stringify({ message: 'Invitation sent' }), { headers });
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Invitation failed';
    const isRateLimit = /rate limit|too many|429/i.test(msg);
    return new Response(JSON.stringify({ error: msg }), { status: isRateLimit ? 429 : 400, headers });
  }
});
