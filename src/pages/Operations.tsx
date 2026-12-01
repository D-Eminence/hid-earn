import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Plus, ArrowUpRight, Mail, Edit3 } from 'lucide-react';
import { useWorkspace } from '../lib/workspace';
import { invite, rpc } from '../lib/api';
import { aggregatorName, date, money, today, totals } from '../lib/domain';
import { statuses, type Row } from '../lib/types';
import {
  Badge,
  Button,
  Editor,
  Empty,
  PageHeading,
  Stats,
  SuccessModal,
  Table,
  type Field,
  Alert,
} from '../components/ui';
import { EarningsTable, PaymentsTable } from './Finance';
export const options = (rows: Row[], label = 'name') =>
  rows.map((r) => ({ value: r.id, label: r[label] }));
const activeOptions = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];
const input = (name: string, label: string, required = false, type = 'text'): Field => ({
  name,
  label,
  required,
  type,
});

export function AggregatorEditor({ row, onClose }: { row?: Row; onClose: () => void }) {
  const { db, profile, refresh } = useWorkspace();
  const p = db.profiles.find((p) => p.id === row?.profile_id);
  const [savedId, setSavedId] = useState<string | undefined>(row?.id);
  const [savedRuleId, setSavedRuleId] = useState<string | null>(null);
  const [service, setService] = useState(''),
    [rate, setRate] = useState('');
  const [success, setSuccess] = useState<{ email: string; type: string } | null>(null);
  const fields: Field[] = [
    input('full_name', 'Full name', true),
    { ...input('email', 'Email address', true, 'email'), disabled: Boolean(savedId) },
    input('phone', 'Phone number', true),
    ...(!row && profile.role === 'admin'
      ? [
          {
            name: 'aggregator_type',
            label: 'Aggregator type',
            required: true,
            disabled: Boolean(savedId),
            options: [
              { value: 'master', label: 'Master aggregator' },
              { value: 'field', label: 'Field aggregator' },
            ],
          },
        ]
      : []),
    ...(profile.role === 'admin'
      ? [
          {
            name: 'parent_aggregator_id',
            label: 'Manager (field agents only)',
            options: options(
              db.aggregators
                .filter(
                  (a) =>
                    a.aggregator_type === 'master' && a.status === 'active' && a.id !== row?.id,
                )
                .map((a) => ({ ...a, name: aggregatorName(db, a.id) })),
            ),
          },
          { name: 'status', label: 'Status', options: activeOptions, disabled: !row },
        ]
      : []),
    input('state', 'State'),
    input('city', 'City'),
    input('address', 'Address'),
    { ...input('notes', 'Notes', false, 'textarea'), wide: true, disabled: Boolean(row) && profile.role !== 'admin' },
  ];
  return (
    <Editor
      title={row ? 'Edit aggregator' : 'Invite an aggregator'}
      fields={fields}
      initial={{
        ...p,
        ...row,
        full_name: p?.full_name || '',
        email: p?.email || '',
        phone: p?.phone || '',
        aggregator_type: row?.aggregator_type || 'field',
        status: row?.status || 'active',
      }}
      onClose={onClose}
      saveLabel={row ? 'Save changes' : 'Save & send invitation'}
      onSave={async (v) => {
        if (v.aggregator_type === 'master' && v.parent_aggregator_id)
          throw new Error('A master aggregator cannot have a manager.');
        if (
          row &&
          v.status !== row.status &&
          !window.confirm(
            `Change this account to ${v.status}? Inactive accounts lose workspace access.`,
          )
        )
          throw new Error('Status change was not confirmed.');
        const id = savedId || (await rpc('save_aggregator', { p_id: null, p_data: v }));
        setSavedId(id);
        if (savedId) await rpc('save_aggregator', { p_id: savedId, p_data: v });
        if (!row && profile.role === 'admin' && service && rate !== '') {
          const ruleId = await rpc('save_configuration', {
            p_table: 'commission_rules',
            p_id: savedRuleId,
            p_data: {
              aggregator_id: id,
              service_id: service,
              commission_type: 'percentage',
              commission_value: rate,
              rule_scope: 'direct',
              effective_from: today(),
              status: 'active',
            },
          });
          setSavedRuleId(ruleId);
        }
        await refresh();
        if (!row) {
          try {
            await invite(id);
            setSuccess({ email: v.email, type: v.aggregator_type || 'field' });
            return;
          } catch (e) {
            throw new Error(
              `Account saved. Invitation failed: ${(e as Error).message}. You can retry from the aggregator profile.`,
            );
          }
        }
        setSuccess({ email: p?.email || v.email || '', type: 'updated' });
      }}
    >
      {!row && profile.role === 'admin' && (
        <div className="form-grid subsection">
          <label className="field">
            Optional service commission
            <select value={service} onChange={(e) => setService(e.target.value)}>
              <option value="">Use service default</option>
              {db.services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Direct commission (%)
            <input
              type="number"
              min="0"
              max="100"
              step="0.01"
              required={Boolean(service)}
              value={rate}
              onChange={(e) => setRate(e.target.value)}
            />
          </label>
        </div>
      )}
      {success && (
        <SuccessModal
          title={success.type === 'updated' ? 'Aggregator updated' : 'Invitation sent'}
          description={
            success.type === 'updated'
              ? `Changes to ${success.email || 'this aggregator'} have been saved.`
              : `Invitation sent to ${success.email}. They will receive a Health ID email to set their password — it expires in 24 hours and agreement acceptance is required before workspace access.`
          }
          details={
            success.type === 'updated'
              ? undefined
              : [
                  `Recipient: ${success.email}`,
                  `Role: ${success.type}`,
                  `Brevo sender: Health ID <hidirectoryhq@gmail.com> · Tag: invite`,
                ]
          }
          onClose={() => {
            setSuccess(null);
            onClose();
          }}
          actionLabel={success.type === 'updated' ? 'Done' : 'Great, invite sent'}
          onAction={() => {
            setSuccess(null);
            onClose();
          }}
        />
      )}
    </Editor>
  );
}
export function Aggregators() {
  const { db, profile } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState<Row | null | undefined>(
    params.has('add') ? null : undefined,
  );
  const [status, setStatus] = useState('');
  const own = db.aggregators.find((a) => a.profile_id === profile.id);
  const rows = db.aggregators
    .filter((a) => profile.role === 'admin' || a.parent_aggregator_id === own?.id)
    .filter((a) => !status || a.status === status)
    .map((a) => ({
      ...a,
      name: aggregatorName(db, a.id),
      email: db.profiles.find((p) => p.id === a.profile_id)?.email,
    }));
  const columns = [
    {
      label: 'Aggregator',
      render: (a: Row) => (
        <Link className="person" to={'/aggregators/' + a.id}>
          <span className="avatar">{a.name.slice(0, 2).toUpperCase()}</span>
          <span>
            <strong>{a.name}</strong>
            <small>{a.email}</small>
          </span>
        </Link>
      ),
    },
    {
      label: 'Type / manager',
      render: (a: Row) => (
        <>
          <Badge>{a.aggregator_type}</Badge>
          <small>
            {a.parent_aggregator_id ? aggregatorName(db, a.parent_aggregator_id) : 'Independent'}
          </small>
        </>
      ),
    },
    {
      label: 'Contact',
      render: (a: Row) => db.profiles.find((p) => p.id === a.profile_id)?.phone || '—',
    },
    {
      label: 'Facilities / onboarded',
      render: (a: Row) => {
        const m = db.performance.find((p) => p.aggregator_id === a.id);
        return `${m?.facilities || 0} / ${m?.onboarded || 0}`;
      },
    },
    {
      label: 'Commission rules',
      render: (a: Row) =>
        profile.role === 'admin' ? (
          <Link to={'/commissions?aggregator=' + a.id}>
            {
              db.commission_rules.filter((r) => r.aggregator_id === a.id && r.status === 'active')
                .length
            }{' '}
            specific rules
          </Link>
        ) : (
          <span>Admin configured</span>
        ),
    },
    {
      label: 'Earned',
      render: (a: Row) => money(db.performance.find((p) => p.aggregator_id === a.id)?.total_earned),
    },
    ...(profile.role === 'admin'
      ? [
          {
            label: 'Paid / outstanding',
            render: (a: Row) => {
              const t = totals(db, a.id);
              return (
                <>
                  {money(t.paid)}
                  <small>{money(t.outstanding)} outstanding</small>
                </>
              );
            },
          },
        ]
      : []),
    { label: 'Status', render: (a: Row) => <Badge>{a.status}</Badge> },
    { label: 'Joined', render: (a: Row) => date(a.joined_at) },
    {
      label: '',
      render: (a: Row) => (
        <button className="text-button" onClick={() => setEditing(a)}>
          Edit
        </button>
      ),
    },
  ];
  return (
    <>
      <PageHeading
        title={profile.role === 'admin' ? 'Aggregators' : 'My team'}
        description="Build strong partnerships. Keep every agent connected."
        actions={
          <Button onClick={() => setEditing(null)}>
            <Plus size={17} />
            {profile.role === 'admin' ? 'Add aggregator' : 'Add agent'}
          </Button>
        }
      />
      <Table
        title="Your partner network"
        rows={rows}
        columns={columns}
        filters={
          <select
            aria-label="Filter status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">All statuses</option>
            <option>active</option>
            <option>inactive</option>
          </select>
        }
        exportRows={rows.map((a: Row) => ({
          id: a.id,
          name: a.name,
          email: a.email,
          type: a.aggregator_type,
          manager: aggregatorName(db, a.parent_aggregator_id),
          status: a.status,
          joined: a.joined_at,
        }))}
      />
      {editing !== undefined && (
        <AggregatorEditor
          row={editing || undefined}
          onClose={() => {
            setEditing(undefined);
            setParams({});
          }}
        />
      )}
    </>
  );
}
export function AggregatorDetails() {
  const { id } = useParams();
  const { db, profile, refresh } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'Overview';
  const [editing, setEditing] = useState(false),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [successMsg, setSuccessMsg] = useState('');
  const a = db.aggregators.find((a) => a.id === id);
  if (!a)
    return (
      <Empty
        title="Aggregator unavailable"
        description="This record may be outside your permitted network."
      />
    );
  const p = db.profiles.find((p) => p.id === a.profile_id);
  const t = totals(db, a.id);
  const canFinance = profile.role === 'admin' || a.profile_id === profile.id;
  const perf = db.performance.find((r) => r.aggregator_id === id);
  return (
    <>
      <Link className="back-link" to="/aggregators">
        ← Partner network
      </Link>
      <PageHeading
        title={p?.full_name || 'Aggregator'}
        description={`${a.aggregator_type === 'master' ? 'Master' : 'Field'} aggregator · ${a.city || 'Location not set'} · Joined ${date(a.joined_at)}`}
        actions={
          <>
            <Button secondary onClick={() => setEditing(true)}>
              <Edit3 size={16} /> Edit profile
            </Button>
            {!p?.auth_user_id && (profile.role === 'admin' || profile.role === 'master') && (
              <Button
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError('');
                  try {
                    await invite(a.id);
                    await refresh();
                    setSuccessMsg(`Invitation sent to ${p?.email || 'this aggregator'} — check email (Brevo) · expires in 24 hours`);
                  } catch (e) {
                    setError((e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <Mail size={16} /> Retry invitation
              </Button>
            )}
            {profile.role === 'admin' && (
              <Link className="button" to={'/payments?add=1&aggregator=' + a.id}>
                Record payment
              </Link>
            )}
          </>
        }
      />
      {error && <Alert>{error}</Alert>}
      {successMsg && (
        <SuccessModal
          title="Invitation sent"
          description={successMsg}
          details={['Brevo sender: Health ID <hidirectoryhq@gmail.com>', 'Next: recipient accepts invite, sets password, then accepts the Participation Agreement (v1.0) to unlock workspace']}
          onClose={() => setSuccessMsg('')}
          actionLabel="Done"
          onAction={() => setSuccessMsg('')}
        />
      )}
      <div className="tabs">
        {['Overview', 'Team', 'Facilities', ...(canFinance ? ['Earnings', 'Payments'] : [])].map(
          (x) => (
            <button
              className={tab === x ? 'active' : ''}
              key={x}
              onClick={() => setParams({ tab: x })}
            >
              {x}
            </button>
          ),
        )}
      </div>
      {tab === 'Overview' && (
        <>
          <Stats
            items={[
              { label: 'Facilities registered', value: perf?.facilities || 0 },
              { label: 'Successfully onboarded', value: perf?.onboarded || 0 },
              { label: 'Total earned', value: money(perf?.total_earned) },
              ...(canFinance ? [{ label: 'Outstanding', value: money(t.outstanding) }] : []),
            ]}
          />
          <section className="card detail-card">
            <h2>Partner information</h2>
            <dl>
              {Object.entries({
                Email: p?.email,
                Phone: p?.phone,
                State: a.state,
                City: a.city,
                Address: a.address,
                Manager: a.parent_aggregator_id
                  ? aggregatorName(db, a.parent_aggregator_id)
                  : 'Independent',
                Status: a.status,
                Notes: a.notes,
              }).map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v || '—'}</dd>
                </div>
              ))}
            </dl>
          </section>
          <Activity entity={a.id} />
        </>
      )}
      {tab === 'Team' && (
        <Table
          title="Direct agents"
          rows={db.aggregators
            .filter((x) => x.parent_aggregator_id === a.id)
            .map((x) => ({ ...x, name: aggregatorName(db, x.id) }))}
          columns={[
            { label: 'Agent', render: (r) => <Link to={'/aggregators/' + r.id}>{r.name}</Link> },
            {
              label: 'Facilities',
              render: (r) => db.performance.find((p) => p.aggregator_id === r.id)?.facilities || 0,
            },
            {
              label: 'Onboarded',
              render: (r) => db.performance.find((p) => p.aggregator_id === r.id)?.onboarded || 0,
            },
            {
              label: 'Earned',
              render: (r) =>
                money(db.performance.find((p) => p.aggregator_id === r.id)?.total_earned),
            },
            { label: 'Status', render: (r) => <Badge>{r.status}</Badge> },
          ]}
        />
      )}
      {tab === 'Facilities' && (
        <FacilitiesTable rows={db.facilities.filter((f) => f.aggregator_id === id)} />
      )}
      {tab === 'Earnings' && canFinance && <EarningsTable aggregator={id} />}{' '}
      {tab === 'Payments' && canFinance && <PaymentsTable aggregator={id} />}
      {editing && <AggregatorEditor row={a} onClose={() => setEditing(false)} />}
    </>
  );
}
export function FacilityEditor({ row, onClose }: { row?: Row; onClose: () => void }) {
  const { db, profile, refresh, notify } = useWorkspace();
  const own = db.aggregators.find((a) => a.profile_id === profile.id);
  const [selected, setSelected] = useState<string[]>(
    db.facility_services.filter((x) => x.facility_id === row?.id).map((x) => x.service_id),
  );
  const [duplicateReason, setDuplicateReason] = useState('');
  const fields: Field[] = [
    input('name', 'Facility / customer name', true),
    {
      name: 'category_id',
      label: 'Category',
      required: true,
      options: options(
        db.facility_categories.filter((c) => c.status === 'active' || c.id === row?.category_id),
      ),
    },
    input('contact_person', 'Contact person', true),
    input('email', 'Email', false, 'email'),
    input('phone', 'Phone', true),
    input('state', 'State', true),
    input('city', 'City', true),
    input('address', 'Address'),
    {
      name: 'aggregator_id',
      label: 'Assigned aggregator',
      required: true,
      disabled: Boolean(row) && profile.role !== 'admin',
      options: options(
        db.aggregators
          .filter((a) => a.status === 'active')
          .map((a) => ({ ...a, name: aggregatorName(db, a.id) })),
      ),
    },
    { ...input('registered_at', 'Registration date', true, 'date'), max: today() },
    {
      name: 'onboarding_status',
      label: 'Onboarding status',
      required: true,
      options: statuses.map((s) => ({ value: s, label: s })),
    },
    { ...input('notes', 'Notes', false, 'textarea'), wide: true },
  ];
  return (
    <Editor
      title={row ? 'Update facility' : 'Register a facility'}
      fields={fields}
      initial={
        row || { aggregator_id: own?.id || '', registered_at: today(), onboarding_status: 'New' }
      }
      onClose={onClose}
      onSave={async (v) => {
        await rpc('save_facility', {
          p_id: row?.id || null,
          p_data: v,
          p_services: selected,
          p_duplicate_reason: duplicateReason || null,
        });
        await refresh();
        notify(row ? 'Facility updated' : 'Facility registered');
      }}
    >
      <fieldset className="subsection">
        <legend>Interested Health ID services</legend>
        <div className="checkbox-grid">
          {db.services
            .filter((s) => s.status === 'active')
            .map((s) => (
              <label key={s.id}>
                <input
                  type="checkbox"
                  checked={selected.includes(s.id)}
                  onChange={(e) =>
                    setSelected(
                      e.target.checked ? [...selected, s.id] : selected.filter((x) => x !== s.id),
                    )
                  }
                />
                {s.name}
              </label>
            ))}
        </div>
      </fieldset>
      {profile.role === 'admin' && (
        <details className="subsection">
          <summary>Potential duplicate review</summary>
          <p>
            Only proceed after reviewing the existing record. A reason of at least 10 characters is
            required to register a genuine separate facility.
          </p>
          <label className="field">
            Review reason
            <textarea
              value={duplicateReason}
              onChange={(e) => setDuplicateReason(e.target.value)}
            />
          </label>
        </details>
      )}
    </Editor>
  );
}
export function FacilitiesTable({ rows }: { rows: Row[] }) {
  const { db } = useWorkspace();
  return (
    <Table
      title="Facilities & customers"
      rows={rows.map((r) => ({
        ...r,
        partner: aggregatorName(db, r.aggregator_id),
        category: db.facility_categories.find((c) => c.id === r.category_id)?.name,
      }))}
      columns={[
        {
          label: 'Facility / customer',
          render: (f) => (
            <Link className="record-name" to={'/facilities/' + f.id}>
              <strong>{f.name}</strong>
              <small>{f.category}</small>
            </Link>
          ),
        },
        {
          label: 'Location',
          render: (f) => (
            <>
              {f.city}
              <small>{f.state}</small>
            </>
          ),
        },
        {
          label: 'Contact',
          render: (f) => (
            <>
              {f.contact_person}
              <small>{f.phone}</small>
            </>
          ),
        },
        { label: 'Aggregator', render: (f) => f.partner },
        { label: 'Status', render: (f) => <Badge>{f.onboarding_status}</Badge> },
        { label: 'Registered', render: (f) => date(f.registered_at) },
        {
          label: '',
          render: (f) => (
            <Link aria-label={'View ' + f.name} to={'/facilities/' + f.id}>
              <ArrowUpRight size={17} />
            </Link>
          ),
        },
      ]}
      exportRows={rows.map((f) => ({
        id: f.id,
        name: f.name,
        category: db.facility_categories.find((c) => c.id === f.category_id)?.name,
        aggregator: aggregatorName(db, f.aggregator_id),
        phone: f.phone,
        email: f.email,
        state: f.state,
        city: f.city,
        status: f.onboarding_status,
        registered: f.registered_at,
      }))}
    />
  );
}
export function Facilities() {
  const { db } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState(params.has('add'));
  const [status, setStatus] = useState(''),
    [category, setCategory] = useState('');
  return (
    <>
      <PageHeading
        title="Facilities & customers"
        description="From first contact to connected care. Track every onboarding."
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus size={17} /> Add facility
          </Button>
        }
      />
      <div className="filters">
        <label>
          Status
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {statuses.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Category
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All categories</option>
            {db.facility_categories.map((c) => (
              <option value={c.id} key={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <FacilitiesTable
        rows={db.facilities.filter(
          (f) =>
            (!status || f.onboarding_status === status) &&
            (!category || f.category_id === category),
        )}
      />
      {open && (
        <FacilityEditor
          onClose={() => {
            setOpen(false);
            setParams({});
          }}
        />
      )}
    </>
  );
}
export function FacilityDetails() {
  const { id } = useParams();
  const { db } = useWorkspace();
  const [edit, setEdit] = useState(false);
  const f = db.facilities.find((f) => f.id === id);
  if (!f)
    return (
      <Empty
        title="Facility unavailable"
        description="This record may be outside your permitted network."
      />
    );
  const a = db.aggregators.find((a) => a.id === f.aggregator_id);
  return (
    <>
      <Link className="back-link" to="/facilities">
        ← Facilities
      </Link>
      <PageHeading
        title={f.name}
        description={`${db.facility_categories.find((c) => c.id === f.category_id)?.name} · ${f.city}, ${f.state}`}
        actions={<Button onClick={() => setEdit(true)}>Update onboarding</Button>}
      />
      <section className="card detail-card">
        <div className="section-title">
          <h2>Onboarding progress</h2>
          <Badge>{f.onboarding_status}</Badge>
        </div>
        <div className="progress-steps">
          {statuses
            .filter((s) => s !== 'Not Interested')
            .map((s, i) => (
              <span
                className={
                  f.onboarding_status !== 'Not Interested' &&
                  statuses.indexOf(f.onboarding_status) >= i
                    ? 'complete'
                    : ''
                }
                key={s}
              >
                <b>{i + 1}</b>
                {s}
              </span>
            ))}
        </div>
        <dl>
          {Object.entries({
            Contact: f.contact_person,
            Email: f.email,
            Phone: f.phone,
            Address: f.address,
            Aggregator: aggregatorName(db, f.aggregator_id),
            Manager: a?.parent_aggregator_id
              ? aggregatorName(db, a.parent_aggregator_id)
              : 'Independent',
            Registered: date(f.registered_at),
            Services: db.facility_services
              .filter((x) => x.facility_id === id)
              .map((x) => db.services.find((s) => s.id === x.service_id)?.name)
              .join(', '),
            Notes: f.notes,
          }).map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v || '—'}</dd>
            </div>
          ))}
        </dl>
      </section>
      <EarningsTable facility={id} />
      <Activity entity={id} />
      {edit && <FacilityEditor row={f} onClose={() => setEdit(false)} />}
    </>
  );
}
export function Activity({ entity }: { entity?: string }) {
  const { db } = useWorkspace();
  const rows = db.activity_logs
    .filter((a) => !entity || a.entity_id === entity || a.aggregator_id === entity)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 8);
  return (
    <section className="card">
      <div className="section-title">
        <h2>Recent activity</h2>
        <span className="muted">Latest updates</span>
      </div>
      {rows.length ? (
        <div className="activity-list">
          {rows.map((r) => (
            <div key={r.id}>
              <span className="activity-dot" />
              <div>
                <strong>{r.description}</strong>
                <small>
                  {r.entity_type.replaceAll('_', ' ')} · {date(r.created_at)}
                </small>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <Empty
          title="A fresh start"
          description="New registrations, onboarding updates and earnings will appear here."
        />
      )}
    </section>
  );
}
export function Services() {
  const { db, refresh, notify } = useWorkspace();
  const [edit, setEdit] = useState<Row | null | undefined>();
  return (
    <>
      <PageHeading
        title="Health ID services"
        description="Products that connect care. Configure defaults for future transactions."
        actions={
          <Button onClick={() => setEdit(null)}>
            <Plus size={17} /> Add service
          </Button>
        }
      />
      <div className="service-grid">
        {db.services.map((s) => (
          <section className="card service-card" key={s.id}>
            <div className="section-title">
              <span className="service-initial">
                {s.name
                  .split(' ')
                  .map((x: string) => x[0])
                  .slice(0, 2)
                  .join('')}
              </span>
              <Badge>{s.status}</Badge>
            </div>
            <h2>{s.name}</h2>
            <p>{s.description || 'No description added.'}</p>
            <div className="service-footer">
              <span>
                {s.commission_type
                  ? s.commission_type === 'percentage'
                    ? s.default_commission_value + '%'
                    : money(s.default_commission_value)
                  : 'No default configured'}
              </span>
              <button className="text-button" onClick={() => setEdit(s)}>
                Edit service
              </button>
            </div>
          </section>
        ))}
      </div>
      {edit !== undefined && (
        <Editor
          title={edit ? 'Edit service' : 'Add service'}
          fields={[
            input('name', 'Service name', true),
            { ...input('description', 'Description', false, 'textarea'), wide: true },
            {
              name: 'commission_type',
              label: 'Default commission type',
              options: [
                { value: 'percentage', label: 'Percentage' },
                { value: 'fixed', label: 'Fixed amount (NGN)' },
              ],
            },
            {
              ...input('default_commission_value', 'Default commission value', false, 'number'),
              min: '0',
              step: '0.01',
              hint: 'Leave type and value empty when no default is configured.',
            },
            { name: 'status', label: 'Status', required: true, options: activeOptions },
          ]}
          initial={edit || { status: 'active' }}
          onClose={() => setEdit(undefined)}
          onSave={async (v) => {
            if (Boolean(v.commission_type) !== Boolean(v.default_commission_value))
              throw new Error('Set both commission type and value, or leave both empty.');
            await rpc('save_configuration', {
              p_table: 'services',
              p_id: edit?.id || null,
              p_data: v,
            });
            await refresh();
            notify('Service saved');
          }}
        />
      )}
    </>
  );
}
export function Settings() {
  const { db, profile, refresh, notify } = useWorkspace();
  const [category, setCategory] = useState<Row | null | undefined>(),
    [editProfile, setEditProfile] = useState(false),
    [settings, setSettings] = useState(false);
  const own = db.aggregators.find((a) => a.profile_id === profile.id);
  return (
    <>
      <PageHeading
        title={profile.role === 'admin' ? 'Settings' : 'My profile'}
        description="Keep your workspace and contact information up to date."
      />
      <section className="card detail-card">
        <h2>{profile.full_name}</h2>
        <p>
          {profile.email} · {profile.role} account
        </p>
        <p>{profile.phone || 'No phone number added'}</p>
        <Button secondary onClick={() => setEditProfile(true)}>
          Edit profile
        </Button>
      </section>
      {profile.role === 'admin' && (
        <>
          <section className="card detail-card">
            <h2>Organization</h2>
            <p>{db.app_settings[0]?.organization_name} · NGN</p>
            <p>{db.app_settings[0]?.support_email || 'Support email not set'}</p>
            <Button secondary onClick={() => setSettings(true)}>
              Edit settings
            </Button>
          </section>
          <Table
            title="Facility categories"
            rows={db.facility_categories}
            columns={[
              { label: 'Category', render: (c) => c.name },
              { label: 'Status', render: (c) => <Badge>{c.status}</Badge> },
              {
                label: '',
                render: (c) => (
                  <button className="text-button" onClick={() => setCategory(c)}>
                    Edit
                  </button>
                ),
              },
            ]}
            filters={
              <Button secondary onClick={() => setCategory(null)}>
                <Plus size={16} /> Add category
              </Button>
            }
          />
        </>
      )}
      {editProfile &&
        (own ? (
          <AggregatorEditor row={own} onClose={() => setEditProfile(false)} />
        ) : (
          <Editor
            title="Edit profile"
            fields={[input('full_name', 'Full name', true), input('phone', 'Phone')]}
            initial={profile}
            onClose={() => setEditProfile(false)}
            onSave={async (v) => {
              await rpc('save_profile', { p_id: profile.id, p_data: v });
              await refresh();
              notify('Profile updated');
            }}
          />
        ))}
      {category !== undefined && (
        <Editor
          title="Facility category"
          fields={[
            input('name', 'Category name', true),
            { name: 'status', label: 'Status', options: activeOptions, required: true },
          ]}
          initial={category || { status: 'active' }}
          onClose={() => setCategory(undefined)}
          onSave={async (v) => {
            await rpc('save_configuration', {
              p_table: 'facility_categories',
              p_id: category?.id || null,
              p_data: v,
            });
            await refresh();
            notify('Category saved');
          }}
        />
      )}
      {settings && (
        <Editor
          title="Organization settings"
          fields={[
            input('organization_name', 'Organization name', true),
            input('support_email', 'Support email', false, 'email'),
          ]}
          initial={db.app_settings[0]}
          onClose={() => setSettings(false)}
          onSave={async (v) => {
            await rpc('save_settings', { p_name: v.organization_name, p_email: v.support_email });
            await refresh();
            notify('Settings saved');
          }}
        />
      )}
    </>
  );
}
