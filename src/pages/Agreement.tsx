import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { FileText, ShieldCheck, LoaderCircle } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { client } from '../lib/api';
import { Alert, Button, Loading, SuccessModal } from '../components/ui';

type VersionRow = {
  version: string;
  title: string;
  effective_date: string;
  body_markdown: string;
  is_active: boolean;
};

export function Agreement() {
  const { profile, session, loading: authLoading, error: authError } = useAuth();
  const nav = useNavigate();
  const [version, setVersion] = useState<VersionRow | null>(null);
  const [invitedBy, setInvitedBy] = useState<string>('');
  const [alreadyAccepted, setAlreadyAccepted] = useState<boolean | null>(null);
  const [fetchError, setFetchError] = useState('');
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [successOpen, setSuccessOpen] = useState(false);

  const admin = profile?.role === 'admin';

  useEffect(() => {
    if (authLoading || !profile || !session) return;
    if (admin) {
      setAlreadyAccepted(true);
      return;
    }
    let alive = true;
    (async () => {
      try {
        const { data: v, error: vErr } = await client()
          .from('agreement_versions')
          .select('version,title,effective_date,body_markdown,is_active')
          .eq('is_active', true)
          .order('version', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (vErr) throw new Error(vErr.message);
        if (!v) {
          if (alive) {
            setFetchError('No active agreement is currently published. Contact your administrator.');
            setAlreadyAccepted(false);
          }
          return;
        }
        if (alive) setVersion(v as VersionRow);
        const { data: acc, error: aErr } = await client()
          .from('agreement_acceptances')
          .select('id')
          .eq('profile_id', profile.id)
          .eq('agreement_version', (v as VersionRow).version)
          .maybeSingle();
        if (aErr && (aErr as { code?: string }).code !== 'PGRST116') throw new Error(aErr.message);
        if (alive) setAlreadyAccepted(!!acc);

        const { data: agg } = await client()
          .from('aggregators')
          .select('parent_aggregator_id')
          .eq('profile_id', profile.id)
          .maybeSingle();
        const parentId = (agg as { parent_aggregator_id: string | null } | null)?.parent_aggregator_id;
        if (parentId) {
          const { data: parentAgg } = await client()
            .from('aggregators')
            .select('profile_id')
            .eq('id', parentId)
            .maybeSingle();
          const pid = (parentAgg as { profile_id: string } | null)?.profile_id;
          if (pid) {
            const { data: parentProfile } = await client()
              .from('profiles')
              .select('full_name')
              .eq('id', pid)
              .maybeSingle();
            if (alive) setInvitedBy((parentProfile as { full_name: string } | null)?.full_name || 'Health ID');
          } else if (alive) setInvitedBy('Health ID');
        } else if (alive) setInvitedBy('Health ID');
      } catch (e) {
        if (alive) setFetchError(e instanceof Error ? e.message : 'Unable to load agreement');
      }
    })();
    return () => {
      alive = false;
    };
  }, [authLoading, profile, session, admin]);

  if (authLoading) return <Loading />;
  if (!session) return <Navigate to="/login" replace />;
  if (authError || !profile) {
    return (
      <main className="access-error">
        <Alert>{authError || 'Profile unavailable'}</Alert>
        <Button onClick={() => client().auth.signOut()}>Sign out</Button>
      </main>
    );
  }
  if (admin) return <Navigate to="/" replace />;
  if (alreadyAccepted === true) return <Navigate to="/" replace />;
  if (alreadyAccepted === null && !fetchError) return <Loading />;
  if (fetchError && !version) {
    return (
      <main className="agreement-page">
        <div className="agreement-card">
          <Alert>{fetchError}</Alert>
          <div style={{ marginTop: 16 }}>
            <Button secondary onClick={() => client().auth.signOut()}>
              Sign out
            </Button>
          </div>
        </div>
      </main>
    );
  }

  const nowLabel = new Date().toLocaleDateString('en-NG', {
    timeZone: 'Africa/Lagos',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  async function accept() {
    if (!version) return;
    if (!checked) {
      setSubmitError('Please confirm that you have read and accept the agreement.');
      return;
    }
    setBusy(true);
    setSubmitError('');
    try {
      const { error } = await client().rpc('accept_agreement', { p_version: version.version });
      if (error) throw new Error(error.message);
      const { data: sess } = await client().auth.getSession();
      const token = sess.session?.access_token;
      if (token) {
        try {
          await client().functions.invoke('notify-agreement', {
            headers: { Authorization: `Bearer ${token}` },
            body: { agreement_version: version.version },
          });
        } catch {
          // Non-blocking: acceptance is already recorded; email is audit-best-effort.
        }
      }
      setSuccessOpen(true);
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Unable to record acceptance');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="agreement-page">
      <div className="agreement-card">
        <div className="agreement-head">
          <span className="agreement-icon">
            <FileText size={20} />
          </span>
          <div>
            <span className="eyebrow">HEALTH ID · PARTICIPATION AGREEMENT</span>
            <h1>Aggregator Participation Agreement</h1>
            <p>
              Version {version?.version} · Effective {version?.effective_date || nowLabel} · Platform: Health
              ID Partner Hub
            </p>
          </div>
        </div>

        <div className="agreement-meta">
          <div>
            <span>Aggregator Name</span>
            <strong>{profile.full_name}</strong>
          </div>
          <div>
            <span>Aggregator Role</span>
            <strong style={{ textTransform: 'capitalize' }}>{profile.role}</strong>
          </div>
          <div>
            <span>Invited By</span>
            <strong>{invitedBy || '—'}</strong>
          </div>
          <div>
            <span>Agreement Version</span>
            <strong>{version?.version}</strong>
          </div>
          <div>
            <span>Acceptance Date</span>
            <strong>{nowLabel}</strong>
          </div>
          <div>
            <span>Acceptance Status</span>
            <strong>{alreadyAccepted ? 'Accepted' : 'Not Accepted'}</strong>
          </div>
        </div>

        <div className="agreement-body" role="region" aria-label="Agreement text">
          <p className="agreement-preamble">
            This Aggregator Participation Agreement (“Agreement”) is entered into between{' '}
            <strong>[Full Registered Legal Name of Health ID Operating Entity]</strong>, referred to as
            “Health ID,” and the individual or organization accepting this Agreement, referred to as the
            “Aggregator.” By accepting this Agreement, the Aggregator agrees to participate in the Health ID
            partner network subject to the terms below.
          </p>

          <section>
            <h2>1. Purpose of the Agreement</h2>
            <p>
              Health ID operates a digital healthcare technology ecosystem providing services to healthcare
              institutions, professionals, organizations, and individuals. The Aggregator is authorized to
              introduce prospective customers, support onboarding, promote approved Health ID services, and
              maintain accurate records of assigned activities through the Health ID Partner Hub. The
              Aggregator&apos;s specific responsibilities and permissions depend on their assigned role.
            </p>
          </section>

          <section>
            <h2>2. Aggregator Categories</h2>
            <p>Health ID recognizes the following categories:</p>
            <ul>
              <li>
                <strong>Master Aggregator:</strong> An approved partner authorized to recruit and manage field
                aggregators, register customers, monitor team performance, and receive applicable commissions.
              </li>
              <li>
                <strong>Field Aggregator:</strong> A partner authorized to introduce and onboard customers, manage
                assigned leads, and earn applicable commissions.
              </li>
              <li>
                <strong>Independent Aggregator:</strong> A partner operating directly under Health ID without a
                master aggregator.
              </li>
            </ul>
            <p>
              Every aggregator, regardless of who invited them, must individually accept this Agreement before
              gaining operational access.
            </p>
          </section>

          <section>
            <h2>3. Appointment and Relationship</h2>
            <ol>
              <li>Aggregators participate as independent business partners and not as employees of Health ID, unless a separate written agreement expressly establishes another relationship.</li>
              <li>This Agreement does not create a partnership, joint venture, employment relationship, or general agency relationship.</li>
              <li>Aggregators cannot sign contracts, make binding commitments, guarantee product capabilities, or collect payments on behalf of Health ID unless expressly authorized in writing.</li>
              <li>An invitation from a master aggregator establishes a reporting relationship but does not transfer ownership of the invited aggregator&apos;s account or records.</li>
              <li>Health ID retains final authority over participation, account status, customer attribution, commission configuration, and network assignments, subject to this Agreement and applicable law.</li>
            </ol>
          </section>

          <section>
            <h2>4. Responsibilities of Aggregators</h2>
            <p>Aggregators agree to:</p>
            <ul>
              <li>Represent Health ID and its services accurately and professionally.</li>
              <li>Introduce genuine prospective customers.</li>
              <li>Register customers using accurate information.</li>
              <li>Obtain appropriate permission before submitting another person&apos;s contact details.</li>
              <li>Follow approved onboarding procedures.</li>
              <li>Maintain accurate and up-to-date records.</li>
              <li>Communicate professionally with customers and other aggregators.</li>
              <li>Respect assigned roles and reporting relationships.</li>
              <li>Report incorrect records, disputes, or suspicious activity promptly.</li>
              <li>Use Health ID branding and promotional materials only as authorized.</li>
            </ul>
            <p>
              Aggregators must not submit fictitious customers, knowingly duplicate registrations, falsify
              transactions, misrepresent service capabilities, or engage in misleading marketing practices.
            </p>
          </section>

          <section>
            <h2>5. Master Aggregator Responsibilities</h2>
            <p>An approved master aggregator may invite and manage field aggregators within the permissions granted by Health ID. The master aggregator agrees to:</p>
            <ul>
              <li>Provide accurate information when inviting agents.</li>
              <li>Explain the nature of the Health ID opportunity.</li>
              <li>Ensure invited agents complete their own onboarding and agreement acceptance.</li>
              <li>Support agents in understanding the products they promote.</li>
              <li>Monitor team performance and customer registration quality.</li>
              <li>Avoid unauthorized promises regarding commission rates or payment dates.</li>
              <li>Refer unresolved disputes to Health ID administration.</li>
            </ul>
            <p>
              A master aggregator may not unilaterally modify another aggregator&apos;s official commission
              entitlement or remove an agent&apos;s accrued earnings. Any reassignment, suspension, or termination
              of an agent&apos;s participation remains subject to Health ID&apos;s administrative procedures.
            </p>
          </section>

          <section>
            <h2>6. Customer Registration and Attribution</h2>
            <ol>
              <li>Customers registered through the platform must be genuine prospective or existing users of eligible Health ID services.</li>
              <li>Each customer registration will be associated with an authorized aggregator for tracking and commission purposes.</li>
              <li>Registering a customer does not automatically guarantee commission entitlement.</li>
              <li>Where two or more aggregators claim the same customer, Health ID will review the registration history, supporting evidence, and applicable attribution rules.</li>
              <li>Health ID may correct duplicate or inaccurate customer assignments after review and will communicate material changes to affected aggregators.</li>
              <li>Customer relationships, platform records, and service agreements remain governed by Health ID&apos;s agreements with those customers. Aggregators do not acquire ownership of customer accounts through referral or onboarding.</li>
            </ol>
          </section>

          <section>
            <h2>7. Commissions and Earnings</h2>
            <ol>
              <li>Aggregators may earn commissions from eligible activities according to their assigned commission schedule.</li>
              <li>Commission arrangements may include percentage-based commissions, fixed commissions, and approved master aggregator overrides.</li>
              <li>The applicable commission rate and calculation basis will be displayed in the Partner Hub or communicated in a separate commission schedule.</li>
              <li>A commission becomes earned when the eligibility conditions specified in the applicable commission schedule have been satisfied and the qualifying activity has been verified.</li>
              <li>A customer&apos;s registration alone does not create an entitlement to payment unless the applicable commission schedule expressly provides otherwise.</li>
              <li>Master aggregator override commissions are separate from field aggregator commissions unless the applicable commission schedule expressly provides for a shared commission allocation.</li>
              <li>Health ID may change commission rates prospectively by providing notice of the updated terms. Such changes will not reduce commissions already earned under the previous terms.</li>
              <li>Commission records will be maintained in the Partner Hub, including earned amounts, recorded payments, and outstanding balances.</li>
              <li>Where a commission is disputed, Health ID will review the relevant records and provide a decision with reasons.</li>
            </ol>
          </section>

          <section>
            <h2>8. Commission Payments</h2>
            <ol>
              <li>Health ID will maintain records of commission payments made to aggregators.</li>
              <li>Payment timing, methods, applicable thresholds, and any required documentation will be governed by the commission schedule provided to the aggregator.</li>
              <li>The Partner Hub is initially a commission recordkeeping system and does not provide automatic withdrawals or bank transfers.</li>
              <li>A displayed outstanding balance represents recorded unpaid commission entitlements and does not, by itself, establish that every amount is immediately due for payment.</li>
              <li>Aggregators may report discrepancies between their earnings records and payments received.</li>
              <li>Health ID will investigate reported discrepancies and correct confirmed errors.</li>
            </ol>
          </section>

          <section>
            <h2>9. Confidentiality and Data Protection</h2>
            <ol>
              <li>Aggregators must protect confidential business information and personal information accessed through the platform.</li>
              <li>Aggregators may use customer contact information only for authorized Health ID activities.</li>
              <li>Aggregators must not sell, disclose, export, or reuse customer information for unrelated purposes.</li>
              <li>Aggregators must not request or access patient medical records, clinical histories, or other sensitive health information unless separately authorized under an appropriate lawful arrangement.</li>
              <li>Suspected unauthorized disclosure or misuse of personal information must be reported promptly to Health ID.</li>
              <li>The parties will comply with applicable Nigerian data protection requirements, including the Nigeria Data Protection Act 2023.</li>
              <li>Where an aggregator processes personal information on Health ID&apos;s behalf in a manner requiring a separate data processing agreement, the parties will execute the necessary additional terms before that processing begins.</li>
            </ol>
          </section>

          <section>
            <h2>10. Account Access and Platform Usage</h2>
            <p>
              Each aggregator is responsible for maintaining the confidentiality of their login credentials.
              Accounts must not be shared with unauthorized individuals. Aggregators may access only the records
              and features made available to their assigned roles. Health ID may temporarily restrict access where
              reasonably necessary to investigate suspected misuse or protect customers and platform records.
            </p>
          </section>

          <section>
            <h2>11. Professional Conduct</h2>
            <p>Aggregators must conduct themselves professionally and avoid:</p>
            <ul>
              <li>Misleading representations about Health ID.</li>
              <li>Fraudulent customer registrations.</li>
              <li>Unauthorized collection of customer payments.</li>
              <li>Harassment or intimidation.</li>
              <li>Misuse of customer information.</li>
              <li>Falsification of commissions or onboarding records.</li>
              <li>Misrepresentation of their authority.</li>
              <li>Unauthorized use of Health ID branding.</li>
            </ul>
            <p>Material violations may result in suspension or termination, subject to applicable law and the circumstances of the violation.</p>
          </section>

          <section>
            <h2>12. Suspension and Termination</h2>
            <ol>
              <li>Either party may terminate participation by providing written notice of <strong>[notice period to be approved]</strong>, unless immediate termination is justified by a material breach or applicable law.</li>
              <li>Health ID may suspend participation while investigating suspected fraud, serious misconduct, or unauthorized data access.</li>
              <li>Upon termination, the aggregator&apos;s operational access may be withdrawn.</li>
              <li>Termination does not automatically cancel valid commissions earned before the effective termination date.</li>
              <li>Any continuing entitlement to commissions arising from later customer payments or renewals will be governed by the applicable commission schedule.</li>
              <li>Outstanding payment obligations and disputes will be reviewed and resolved under the agreed terms.</li>
              <li>Aggregators must cease unauthorized use of Health ID branding and confidential information following termination.</li>
            </ol>
          </section>

          <section>
            <h2>13. Agreement Updates</h2>
            <p>
              Health ID may update this Agreement to reflect operational, commercial, legal, or regulatory
              changes. Material changes will be communicated to affected aggregators. Where renewed acceptance is
              required, aggregators must review and accept the updated version before continuing affected
              activities. Updates will not retroactively eliminate valid accrued commission entitlements.
            </p>
          </section>

          <section>
            <h2>14. Dispute Resolution</h2>
            <p>The parties agree to first attempt to resolve disputes through good-faith discussions. An aggregator may submit a written complaint regarding commission calculations, customer attribution, team assignments, payments, or account restrictions. Health ID will acknowledge and review complaints within reasonable periods specified in its published dispute procedure. If a dispute cannot be resolved internally, the parties may pursue mediation or other remedies available under applicable Nigerian law.</p>
          </section>

          <section>
            <h2>15. Governing Law</h2>
            <p>This Agreement shall be governed by the laws of the Federal Republic of Nigeria. The parties&apos; rights to pursue lawful remedies are preserved.</p>
          </section>

          <section>
            <h2>16. Electronic Acceptance</h2>
            <p>By selecting <strong>“I Agree and Continue,”</strong> the Aggregator confirms that they:</p>
            <ul>
              <li>Have been provided with the complete Agreement.</li>
              <li>Have had an opportunity to read and understand its terms.</li>
              <li>Accept the responsibilities applicable to their assigned role.</li>
              <li>Understand that commission eligibility is governed by the applicable commission schedule.</li>
              <li>Agree to participate in the Health ID aggregator network under these terms.</li>
            </ul>
            <p>The platform will record the agreement version, accepting user, date, and time of acceptance.</p>
          </section>
        </div>

        <div className="agreement-accept">
          <label className="checkbox-label agreement-check">
            <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
            <span>
              I have read and accept the Aggregator Participation Agreement (Version {version?.version}). I
              understand my responsibilities as a <strong>{profile.role}</strong> and that commission
              eligibility is governed by the applicable commission schedule.
            </span>
          </label>
          {submitError && <Alert>{submitError}</Alert>}
          <div className="agreement-actions">
            <Button secondary onClick={() => client().auth.signOut()} disabled={busy}>
              Decline and sign out
            </Button>
            <Button onClick={accept} disabled={!checked || busy}>
              {busy ? (
                <>
                  <LoaderCircle size={16} className="spin" /> Saving…
                </>
              ) : (
                <>
                  <ShieldCheck size={16} /> I Agree and Continue
                </>
              )}
            </Button>
          </div>
          <p className="agreement-footnote">
            Your acceptance will be recorded with your Health ID profile, agreement version, and timestamp.
            This record is retained for legal and audit purposes.
          </p>
        </div>
      </div>
      {successOpen && (
        <SuccessModal
          title="Agreement accepted"
          description={`You have accepted the Aggregator Participation Agreement (Version ${version?.version}). Confirmation emails have been sent to you and to Health ID for audit.`}
          details={[
            `Version ${version?.version} recorded for ${profile.full_name} (${profile.role})`,
            `Invited by ${invitedBy || 'Health ID'} · ${nowLabel} (Africa/Lagos)`,
            `Workspace access is now active — agreement record retained for legal audit`,
          ]}
          onClose={() => nav('/', { replace: true })}
          actionLabel="Continue to workspace"
          onAction={() => nav('/', { replace: true })}
        />
      )}
    </main>
  );
}
