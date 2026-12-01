import { createClient } from 'npm:@supabase/supabase-js@2';

const APP_URL = Deno.env.get('APP_URL') || 'https://health-id-partner-hub.vercel.app';
const BREVO_SENDER_EMAIL = Deno.env.get('BREVO_SENDER_EMAIL') || 'hidirectoryhq@gmail.com';
const BREVO_SENDER_NAME = Deno.env.get('BREVO_SENDER_NAME') || 'Health ID';
const HEALTH_ID_EMAIL = Deno.env.get('HEALTH_ID_EMAIL') || 'hidirectoryhq@gmail.com';

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': APP_URL,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json',
  };
}

function esc(s: string) {
  return String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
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

    const bearer = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
    if (!bearer) return new Response(JSON.stringify({ error: 'Authentication required' }), { status: 401, headers });

    const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
    const { data: { user }, error: authErr } = await admin.auth.getUser(bearer);
    if (authErr || !user) return new Response(JSON.stringify({ error: 'Invalid session' }), { status: 401, headers });

    const { data: profile } = await admin
      .from('profiles')
      .select('id,full_name,email,role')
      .eq('auth_user_id', user.id)
      .maybeSingle();
    if (!profile) throw new Error('Profile not found');

    const body = await req.json().catch(() => ({}));
    const requestedVersion = typeof body.agreement_version === 'string' ? body.agreement_version.trim() : '';

    let version: string;
    let title = 'Aggregator Participation Agreement';
    let effective = '';
    if (requestedVersion) {
      const { data: v } = await admin.from('agreement_versions').select('version,title,effective_date').eq('version', requestedVersion).maybeSingle();
      version = (v as { version: string } | null)?.version || requestedVersion;
      title = (v as { title: string } | null)?.title || title;
      effective = (v as { effective_date: string } | null)?.effective_date || '';
    } else {
      const { data: v } = await admin.from('agreement_versions').select('version,title,effective_date').eq('is_active', true).order('version', { ascending: false }).limit(1).maybeSingle();
      version = (v as { version: string } | null)?.version || '1.0';
      title = (v as { title: string } | null)?.title || title;
      effective = (v as { effective_date: string } | null)?.effective_date || '';
    }

    const { data: acceptance } = await admin
      .from('agreement_acceptances')
      .select('accepted_at,role_at_acceptance,invited_by,agreement_version')
      .eq('profile_id', profile.id)
      .eq('agreement_version', version)
      .order('accepted_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const acceptedAt: string = (acceptance as { accepted_at: string } | null)?.accepted_at || new Date().toISOString();
    const roleAt = (acceptance as { role_at_acceptance: string } | null)?.role_at_acceptance || profile.role;
    const invitedById = (acceptance as { invited_by: string | null } | null)?.invited_by || null;
    let invitedByName = 'Health ID';
    if (invitedById) {
      const { data: inv } = await admin.from('profiles').select('full_name').eq('id', invitedById).maybeSingle();
      invitedByName = (inv as { full_name: string } | null)?.full_name || 'Health ID';
    } else {
      const { data: agg } = await admin.from('aggregators').select('parent_aggregator_id').eq('profile_id', profile.id).maybeSingle();
      const pid = (agg as { parent_aggregator_id: string | null } | null)?.parent_aggregator_id;
      if (pid) {
        const { data: parentAgg } = await admin.from('aggregators').select('profile_id').eq('id', pid).maybeSingle();
        const ppid = (parentAgg as { profile_id: string } | null)?.profile_id;
        if (ppid) {
          const { data: pp } = await admin.from('profiles').select('full_name').eq('id', ppid).maybeSingle();
          invitedByName = (pp as { full_name: string } | null)?.full_name || 'Health ID';
        }
      }
    }

    const acceptedLabel = new Date(acceptedAt).toLocaleString('en-NG', {
      timeZone: 'Africa/Lagos',
      dateStyle: 'long',
      timeStyle: 'short',
    });

    const hubLink = APP_URL;
    const safeName = esc(profile.full_name);
    const safeEmail = esc(profile.email);
    const safeVersion = esc(version);
    const safeRole = esc(roleAt);
    const safeInvited = esc(invitedByName);
    const safeAccepted = esc(acceptedLabel);
    const safeTitle = esc(title);

    const metaRows = `
      <tr><td style="padding:8px 12px;border:1px solid #e8ecf2;background:#f9fbff;font-size:11px;color:#7c8798">Aggregator Name</td><td style="padding:8px 12px;border:1px solid #e8ecf2;font-size:12px;color:#172235"><strong>${safeName}</strong></td></tr>
      <tr><td style="padding:8px 12px;border:1px solid #e8ecf2;background:#f9fbff;font-size:11px;color:#7c8798">Aggregator Email</td><td style="padding:8px 12px;border:1px solid #e8ecf2;font-size:12px;color:#172235">${safeEmail}</td></tr>
      <tr><td style="padding:8px 12px;border:1px solid #e8ecf2;background:#f9fbff;font-size:11px;color:#7c8798">Aggregator Role</td><td style="padding:8px 12px;border:1px solid #e8ecf2;font-size:12px;color:#172235;text-transform:capitalize">${safeRole}</td></tr>
      <tr><td style="padding:8px 12px;border:1px solid #e8ecf2;background:#f9fbff;font-size:11px;color:#7c8798">Invited By</td><td style="padding:8px 12px;border:1px solid #e8ecf2;font-size:12px;color:#172235">${safeInvited}</td></tr>
      <tr><td style="padding:8px 12px;border:1px solid #e8ecf2;background:#f9fbff;font-size:11px;color:#7c8798">Agreement</td><td style="padding:8px 12px;border:1px solid #e8ecf2;font-size:12px;color:#172235">${safeTitle} — Version ${safeVersion}</td></tr>
      <tr><td style="padding:8px 12px;border:1px solid #e8ecf2;background:#f9fbff;font-size:11px;color:#7c8798">Effective</td><td style="padding:8px 12px;border:1px solid #e8ecf2;font-size:12px;color:#172235">${esc(effective || acceptedLabel)}</td></tr>
      <tr><td style="padding:8px 12px;border:1px solid #e8ecf2;background:#f9fbff;font-size:11px;color:#7c8798">Acceptance Date</td><td style="padding:8px 12px;border:1px solid #e8ecf2;font-size:12px;color:#172235">${safeAccepted} (Africa/Lagos)</td></tr>
      <tr><td style="padding:8px 12px;border:1px solid #e8ecf2;background:#f9fbff;font-size:11px;color:#7c8798">Acceptance Status</td><td style="padding:8px 12px;border:1px solid #e8ecf2;font-size:12px;color:#25835c"><strong>Accepted</strong></td></tr>
    `;

    const baseShell = (inner: string) => `
      <div style="font-family:Inter,Helvetica,Arial,sans-serif;max-width:600px;margin:0 auto;background:#ffffff">
        <div style="background:#142b59;padding:22px 28px;border-radius:14px 14px 0 0">
          <div style="color:#92b1ee;font-size:9px;letter-spacing:0.16em;font-weight:700">HEALTH ID · PARTNER HUB</div>
          <div style="color:#ffffff;font-size:18px;font-weight:700;margin-top:6px;letter-spacing:-0.02em">Health ID Partner Hub</div>
          <div style="color:#9eb0ce;font-size:11px;margin-top:4px">Building a more connected healthcare ecosystem</div>
        </div>
        <div style="border:1px solid #e8ecf2;border-top:0;border-radius:0 0 14px 14px;padding:26px">
          ${inner}
          <div style="margin-top:22px;padding-top:16px;border-top:1px solid #eef2f6">
            <p style="margin:0;font-size:10px;color:#9aa3b2;line-height:1.7">This receipt is retained for legal and audit purposes. Access is by invitation. Nigeria Data Protection Act 2023 applies. Gov. house along tanke, Ilorin — Health Identity Directory.</p>
          </div>
        </div>
      </div>`.trim();

    const aggregatorHtml = baseShell(`
      <div style="display:inline-block;background:#edf2ff;color:#1F4FD8;font-size:10px;font-weight:700;letter-spacing:0.08em;padding:6px 10px;border-radius:20px">AGREEMENT ACCEPTED</div>
      <h1 style="font-size:20px;color:#172235;margin:14px 0 8px;letter-spacing:-0.02em">You're all set, ${safeName}.</h1>
      <p style="font-size:12px;color:#5a6980;line-height:1.7;margin:0 0 16px">Thank you for accepting the <strong>${safeTitle} (Version ${safeVersion})</strong>. Your acceptance has been recorded and your Partner Hub workspace is now active. Keep this email for your records.</p>
      <table style="width:100%;border-collapse:collapse;border:1px solid #e8ecf2;border-radius:10px;overflow:hidden;margin:14px 0">${metaRows}</table>
      <p style="font-size:11px;color:#7c8798;line-height:1.7">By accepting, you confirmed you have read the agreement, accept the responsibilities for your <strong>${safeRole}</strong> role, and understand that commission eligibility is governed by the applicable commission schedule.</p>
      <div style="margin:18px 0">
        <a href="${esc(hubLink)}" style="display:inline-block;background:#1F4FD8;color:#ffffff;text-decoration:none;font-size:12px;font-weight:600;padding:11px 18px;border-radius:9px">Go to Partner Hub</a>
        <span style="font-size:11px;color:#7c8798;margin-left:10px">or paste <span style="color:#344054">${esc(hubLink)}</span> in your browser</span>
      </div>
      <p style="font-size:11px;color:#7c8798">Questions? Contact your Health ID administrator at <a href="mailto:${esc(HEALTH_ID_EMAIL)}" style="color:#1F4FD8">${esc(HEALTH_ID_EMAIL)}</a>.</p>
    `);

    const healthIdHtml = baseShell(`
      <div style="display:inline-block;background:#fff7e7;color:#92400e;font-size:10px;font-weight:700;letter-spacing:0.08em;padding:6px 10px;border-radius:20px;border:1px solid #fde68a">NEW ACCEPTANCE — ACTION LOG</div>
      <h1 style="font-size:18px;color:#172235;margin:14px 0 8px;letter-spacing:-0.02em">New aggregator acceptance — ${safeVersion}</h1>
      <p style="font-size:12px;color:#5a6980;line-height:1.7;margin:0 0 14px"><strong>${safeName}</strong> (<span style="text-transform:capitalize">${safeRole}</span> · ${safeEmail}) accepted the ${safeTitle} (Version ${safeVersion}) on ${safeAccepted} (Africa/Lagos). Invited by: ${safeInvited}.</p>
      <table style="width:100%;border-collapse:collapse;border:1px solid #e8ecf2;border-radius:10px;overflow:hidden;margin:12px 0">${metaRows}</table>
      <div style="margin:16px 0">
        <a href="${esc(hubLink)}/aggregators" style="display:inline-block;background:#ffffff;color:#344054;text-decoration:none;font-size:12px;font-weight:600;padding:10px 16px;border-radius:9px;border:1px solid #dfe5ed">View aggregators</a>
        <span style="font-size:11px;color:#7c8798;margin-left:10px">${esc(hubLink)}/aggregators</span>
      </div>
      <p style="font-size:11px;color:#8b97a9">This is an automated audit receipt. The record is stored in <code>agreement_acceptances</code> (version + profile + accepted_at + role_at_acceptance + invited_by).</p>
    `);

    async function sendBrevo(toEmail: string, subject: string, html: string, text: string, tag: string) {
      const r = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': BREVO_API_KEY!, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          sender: { name: BREVO_SENDER_NAME, email: BREVO_SENDER_EMAIL },
          to: [{ email: toEmail }],
          subject,
          htmlContent: html,
          textContent: text,
          tags: ['agreement', tag],
        }),
      });
      const body = await r.text();
      if (!r.ok) throw new Error(`Brevo ${r.status}: ${body.slice(0, 400)}`);
      try { return JSON.parse(body).messageId as string; } catch { return body.slice(0, 80); }
    }

    const [aggId, hidId] = await Promise.all([
      sendBrevo(
        profile.email,
        `Health ID — Agreement accepted (Version ${version}) — Confirmation`,
        aggregatorHtml,
        `Health ID: You accepted the ${title} (Version ${version}) on ${acceptedLabel} (Africa/Lagos). Invited by: ${invitedByName}. Your Partner Hub workspace is now active: ${hubLink}. Keep this receipt for audit.`,
        'agreement-aggregator',
      ),
      sendBrevo(
        HEALTH_ID_EMAIL,
        `New acceptance — ${profile.full_name} (${roleAt}) — Agreement ${version}`,
        healthIdHtml,
        `Health ID audit: ${profile.full_name} (${roleAt}, ${profile.email}) accepted ${title} v${version} on ${acceptedLabel}. Invited by: ${invitedByName}. See ${hubLink}/aggregators.`,
        'agreement-healthid',
      ),
    ]);

    return new Response(JSON.stringify({ message: 'Agreement notifications sent', aggregatorMessageId: aggId, healthIdMessageId: hidId, version }), { headers });
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Unable to send notifications';
    return new Response(JSON.stringify({ error: msg }), { status: 400, headers: corsHeaders() });
  }
});
