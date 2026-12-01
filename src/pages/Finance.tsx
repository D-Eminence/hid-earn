import { useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, ReceiptText } from 'lucide-react';
import { useWorkspace } from '../lib/workspace';
import { rpc } from '../lib/api';
import {
  aggregatorName,
  allocated,
  date,
  earned,
  money,
  paymentStatus,
  today,
  totals,
} from '../lib/domain';
import type { Row } from '../lib/types';
import {
  Alert,
  Badge,
  Button,
  Editor,
  Fields,
  Modal,
  PageHeading,
  Stats,
  Table,
  type Field,
} from '../components/ui';
import { options } from './Operations';
function useFinancialFilters() {
  const [aggregator, setAggregator] = useState(''),
    [status, setStatus] = useState('');
  return { aggregator, setAggregator, status, setStatus };
}
export function EarningsTable({
  aggregator,
  facility,
  rows: provided,
}: {
  aggregator?: string;
  facility?: string;
  rows?: Row[];
}) {
  const { db, profile, refresh, notify } = useWorkspace();
  const [adjust, setAdjust] = useState<Row | null>(null);
  const [requestId, setRequestId] = useState('');
  const rows = (provided || db.commissions)
    .filter(
      (c) =>
        (!aggregator || c.aggregator_id === aggregator) &&
        (!facility ||
          db.transactions.find((t) => t.id === c.transaction_id)?.facility_id === facility),
    )
    .map((c) => {
      const t = db.transactions.find((t) => t.id === c.transaction_id);
      return {
        ...c,
        partner: aggregatorName(db, c.aggregator_id),
        facility: db.facilities.find((f) => f.id === t?.facility_id)?.name || 'Historical facility',
        service: db.services.find((s) => s.id === t?.service_id)?.name || '—',
        payment_status: paymentStatus(db, c),
      };
    });
  return (
    <>
      <Table
        title="Commission earnings"
        rows={rows}
        columns={[
          { label: 'Recorded', render: (c) => date(c.created_at) },
          {
            label: 'Facility / service',
            render: (c) => (
              <>
                <strong>{c.facility}</strong>
                <small>{c.service}</small>
              </>
            ),
          },
          { label: 'Beneficiary', render: (c) => c.partner },
          { label: 'Type', render: (c) => <Badge>{c.earning_kind}</Badge> },
          {
            label: 'Applied rate',
            render: (c) =>
              c.commission_type === 'percentage'
                ? c.commission_rate + '%'
                : money(c.commission_rate),
          },
          {
            label: 'Earned',
            render: (c) => (
              <>
                {money(earned(db, c))}
                {earned(db, c) !== Number(c.commission_amount) && (
                  <small>Adjusted · original {money(c.commission_amount)}</small>
                )}
              </>
            ),
          },
          { label: 'Allocated', render: (c) => money(allocated(db, c)) },
          { label: 'Payment status', render: (c) => <Badge>{c.payment_status}</Badge> },
          ...(profile.role === 'admin'
            ? [
                {
                  label: '',
                  render: (c: Row) => (
                    <button
                      className="text-button"
                      onClick={() => {
                        setAdjust(c);
                        setRequestId(crypto.randomUUID());
                      }}
                    >
                      Adjust
                    </button>
                  ),
                },
              ]
            : []),
        ]}
        exportRows={rows.map((c: Row) => ({
          id: c.id,
          date: c.created_at,
          facility: c.facility,
          service: c.service,
          aggregator: c.partner,
          kind: c.earning_kind,
          type: c.commission_type,
          applied_value: c.commission_rate,
          original_amount: c.commission_amount,
          earned: earned(db, c),
          paid: allocated(db, c),
          status: c.payment_status,
        }))}
      />
      {adjust && (
        <Editor
          title="Record a commission adjustment"
          fields={[
            {
              name: 'amount',
              label: 'Adjustment (NGN)',
              type: 'number',
              step: '0.01',
              required: true,
              hint: 'Use a negative amount to reduce unpaid earnings.',
            },
            { name: 'reason', label: 'Reason', type: 'textarea', required: true, wide: true },
          ]}
          onClose={() => setAdjust(null)}
          onSave={async (v) => {
            if (
              !window.confirm(
                `Record an adjustment of ${money(v.amount)}? The original earning and payment history will be preserved.`,
              )
            )
              throw new Error('Adjustment was not confirmed.');
            await rpc('adjust_commission', {
              p_id: adjust.id,
              p_amount: Number(v.amount),
              p_reason: v.reason,
              p_request_id: requestId,
            });
            await refresh();
            notify('Adjustment recorded');
          }}
        >
          <p className="notice">
            Current outstanding: {money(earned(db, adjust) - allocated(db, adjust))}. Adjustments
            cannot reduce earnings below payments already recorded.
          </p>
        </Editor>
      )}
    </>
  );
}
export function PaymentsTable({
  aggregator,
  rows: provided,
}: {
  aggregator?: string;
  rows?: Row[];
}) {
  const { db } = useWorkspace();
  const [details, setDetails] = useState<Row | null>(null);
  const rows = (provided || db.payments)
    .filter((p) => !aggregator || p.aggregator_id === aggregator)
    .map((p) => ({ ...p, partner: aggregatorName(db, p.aggregator_id) }));
  return (
    <>
      <Table
        title="Recorded payments"
        rows={rows}
        columns={[
          { label: 'Date', render: (p) => date(p.payment_date) },
          { label: 'Aggregator', render: (p) => p.partner },
          { label: 'Amount', render: (p) => money(p.amount) },
          {
            label: 'Method / description',
            render: (p) => (
              <>
                {p.payment_method}
                <small>{p.notes}</small>
              </>
            ),
          },
          { label: 'Reference', render: (p) => p.reference || '—' },
          {
            label: '',
            render: (p) => (
              <button className="text-button" onClick={() => setDetails(p)}>
                Allocation details
              </button>
            ),
          },
        ]}
        exportRows={rows.map((p: Row) => ({
          id: p.id,
          date: p.payment_date,
          aggregator: p.partner,
          amount: p.amount,
          method: p.payment_method,
          reference: p.reference,
          notes: p.notes,
        }))}
      />
      {details && (
        <Modal title="Payment allocation" onClose={() => setDetails(null)}>
          <div className="modal-body">
            <p>
              {money(details.amount)} recorded on {date(details.payment_date)}
            </p>
            <p>
              Recorded by:{' '}
              {db.profiles.find((p) => p.id === details.recorded_by)?.full_name ||
                'Health ID administrator'}
            </p>
            <p>Reference: {details.reference || '—'}</p>
            <Table
              rows={db.payment_allocations.filter((a) => a.payment_id === details.id)}
              columns={[
                { label: 'Commission', render: (a) => a.commission_id },
                { label: 'Allocated', render: (a) => money(a.amount) },
              ]}
            />
          </div>
        </Modal>
      )}
    </>
  );
}

export function TransactionEditor({ onClose }: { onClose: () => void }) {
  const { db, refresh, notify } = useWorkspace();
  const [v, setV] = useState<Record<string, string>>({ transaction_date: today() }),
    [preview, setPreview] = useState<Row[] | null>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const requestId = useRef(crypto.randomUUID()),
    lock = useRef(false);
  const f = db.facilities.find((f) => f.id === v.facility_id);
  const services = db.services.filter(
    (s) =>
      s.status === 'active' &&
      db.facility_services.some((fs) => fs.facility_id === f?.id && fs.service_id === s.id),
  );
  const fields: Field[] = [
    {
      name: 'facility_id',
      label: 'Facility / customer',
      required: true,
      options: options(db.facilities),
    },
    { name: 'service_id', label: 'Health ID service', required: true, options: options(services) },
    {
      name: 'amount',
      label: 'Eligible amount (NGN)',
      type: 'number',
      min: '0.01',
      step: '0.01',
      required: true,
    },
    {
      name: 'transaction_date',
      label: 'Transaction date',
      type: 'date',
      max: today(),
      required: true,
    },
    { name: 'description', label: 'Description', required: true, wide: true },
    { name: 'reference', label: 'Reference (optional)' },
    { name: 'notes', label: 'Notes', type: 'textarea', wide: true },
  ];
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      if (!f) throw new Error('Select a facility');
      if (!preview) {
        setPreview(
          await rpc('preview_commissions', {
            p_aggregator: f.aggregator_id,
            p_service: v.service_id,
            p_amount: Number(v.amount),
            p_date: v.transaction_date,
          }),
        );
      } else {
        await rpc('record_transaction', {
          p_data: { ...v, aggregator_id: f.aggregator_id },
          p_request_id: requestId.current,
          p_expected: preview,
        });
        await refresh();
        notify('Transaction and commissions recorded');
        onClose();
      }
    } catch (e) {
      setError((e as Error).message);
      setPreview(null);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Modal
      title="Record a qualifying transaction"
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <form onSubmit={submit}>
        <div className="modal-body">
          <Fields
            fields={fields}
            disabled={busy}
            values={v}
            setValues={(next) => {
              if (next.facility_id !== v.facility_id) next.service_id = '';
              setV(next);
              setPreview(null);
            }}
          />
          {f && (
            <p className="notice">
              Attributed to {aggregatorName(db, f.aggregator_id)}. Rates are resolved for the
              transaction date.
            </p>
          )}
          {preview && (
            <section className="preview-box">
              <h3>Commission preview</h3>
              {preview.map((c) => (
                <div key={c.earning_kind}>
                  <span>
                    {aggregatorName(db, c.aggregator_id)}
                    <small>
                      {c.earning_kind} ·{' '}
                      {c.commission_type === 'percentage'
                        ? c.commission_rate + '%'
                        : money(c.commission_rate)}
                    </small>
                  </span>
                  <strong>{money(c.commission_amount)}</strong>
                </div>
              ))}
              <p>Confirm to record this transaction and preserve the applied rates.</p>
            </section>
          )}
          {error && <Alert>{error}</Alert>}
        </div>
        <div className="modal-footer">
          <Button type="button" secondary disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={busy}>
            {busy ? 'Please wait…' : preview ? 'Confirm transaction' : 'Preview commissions'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
export function PaymentEditor({
  onClose,
  aggregator,
}: {
  onClose: () => void;
  aggregator?: string;
}) {
  const { db, refresh, notify } = useWorkspace();
  const [v, setV] = useState<Record<string, string>>({
      aggregator_id: aggregator || '',
      payment_date: today(),
      payment_method: 'Bank transfer',
    }),
    [entries, setEntries] = useState<string[]>([]),
    [manual, setManual] = useState(false),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const requestId = useRef(crypto.randomUUID()),
    lock = useRef(false);
  const unpaid = db.commissions.filter(
    (c) => c.aggregator_id === v.aggregator_id && earned(db, c) > allocated(db, c),
  );
  const available = manual
    ? unpaid
        .filter((c) => entries.includes(c.id))
        .reduce((s, c) => s + earned(db, c) - allocated(db, c), 0)
    : v.aggregator_id
      ? totals(db, v.aggregator_id).outstanding
      : 0;
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      if (
        !window.confirm(
          `Record ${money(v.amount)} paid to ${aggregatorName(db, v.aggregator_id)}? Confirm that payment has already been made.`,
        )
      )
        return;
      await rpc('record_payment', {
        p_data: v,
        p_request_id: requestId.current,
        p_entries: manual ? entries : null,
      });
      await refresh();
      notify('Payment recorded and allocated');
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Modal
      title="Record a commission payment"
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <form onSubmit={submit}>
        <div className="modal-body">
          <p className="notice">
            Record a payment already made outside Health ID. This does not send money.
          </p>
          <Fields
            disabled={busy}
            fields={[
              {
                name: 'aggregator_id',
                label: 'Aggregator',
                required: true,
                options: options(
                  db.aggregators.map((a) => ({ ...a, name: aggregatorName(db, a.id) })),
                ),
              },
              {
                name: 'amount',
                label: 'Amount (NGN)',
                type: 'number',
                min: '0.01',
                max: String(available),
                step: '0.01',
                required: true,
              },
              {
                name: 'payment_date',
                label: 'Payment date',
                type: 'date',
                max: today(),
                required: true,
              },
              { name: 'payment_method', label: 'Payment method description', required: true },
              { name: 'reference', label: 'Payment reference' },
              { name: 'notes', label: 'Notes', type: 'textarea', wide: true },
            ]}
            values={v}
            setValues={(next) => {
              if (next.aggregator_id !== v.aggregator_id) setEntries([]);
              setV(next);
            }}
          />
          <p className="balance-line">
            Available outstanding <strong>{money(available)}</strong>
          </p>
          <label className="checkbox-label">
            <input type="checkbox" checked={manual} onChange={(e) => setManual(e.target.checked)} />{' '}
            Select particular commission entries
          </label>
          {manual ? (
            <div className="checkbox-grid">
              {unpaid.map((c) => (
                <label key={c.id}>
                  <input
                    type="checkbox"
                    checked={entries.includes(c.id)}
                    onChange={(e) =>
                      setEntries(
                        e.target.checked ? [...entries, c.id] : entries.filter((x) => x !== c.id),
                      )
                    }
                  />
                  {date(c.created_at)} · {c.earning_kind} ·{' '}
                  {money(earned(db, c) - allocated(db, c))}
                </label>
              ))}
            </div>
          ) : (
            <small>Payments are allocated to the oldest unpaid earnings first.</small>
          )}
          {error && <Alert>{error}</Alert>}
        </div>
        <div className="modal-footer">
          <Button type="button" secondary disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={busy || available <= 0}>
            {busy ? 'Recording…' : 'Confirm payment'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
export function Commissions() {
  const { db, profile, refresh, notify } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const [transaction, setTransaction] = useState(params.has('add')),
    [rule, setRule] = useState<Row | null | undefined>();
  const [tab, setTab] = useState('Earnings');
  const filters = useFinancialFilters();
  const aid = filters.aggregator || params.get('aggregator') || '';
  const t = totals(db);
  const fields: Field[] = [
    {
      name: 'aggregator_id',
      label: 'Aggregator',
      required: true,
      disabled: Boolean(rule),
      options: options(db.aggregators.map((a) => ({ ...a, name: aggregatorName(db, a.id) }))),
    },
    {
      name: 'service_id',
      label: 'Service',
      required: true,
      disabled: Boolean(rule),
      options: options(db.services),
    },
    {
      name: 'rule_scope',
      label: 'Commission scope',
      required: true,
      disabled: Boolean(rule),
      options: [
        { value: 'direct', label: 'Direct earning' },
        { value: 'override', label: 'Master team override' },
      ],
    },
    {
      name: 'commission_type',
      label: 'Type',
      required: true,
      options: [
        { value: 'percentage', label: 'Percentage' },
        { value: 'fixed', label: 'Fixed amount (NGN)' },
      ],
    },
    {
      name: 'commission_value',
      label: 'Value',
      required: true,
      type: 'number',
      min: '0',
      step: '0.01',
    },
    { name: 'effective_from', label: 'Effective from', required: true, type: 'date' },
    {
      name: 'status',
      label: 'Status',
      required: true,
      options: [
        { value: 'active', label: 'Active' },
        { value: 'inactive', label: 'Inactive' },
      ],
    },
  ];
  return (
    <>
      <PageHeading
        title={profile.role === 'admin' ? 'Commissions' : 'My earnings'}
        description="A clear record of every earning, allocation and outstanding balance."
        actions={
          profile.role === 'admin' ? (
            <>
              <Button secondary onClick={() => setRule(null)}>
                <Plus size={16} /> Add rule
              </Button>
              <Button onClick={() => setTransaction(true)}>
                <ReceiptText size={16} /> Record transaction
              </Button>
            </>
          ) : undefined
        }
      />
      <Stats
        items={[
          { label: 'Total earned', value: money(t.earned) },
          { label: 'Total paid', value: money(t.paid) },
          { label: 'Outstanding balance', value: money(t.outstanding) },
          ...(profile.role !== 'admin'
            ? [
                { label: 'Direct earnings', value: money(t.direct) },
                { label: 'Team override earnings', value: money(t.override) },
              ]
            : []),
        ]}
      />
      {profile.role === 'admin' && (
        <div className="tabs">
          {['Earnings', 'Commission rules', 'Transactions'].map((s) => (
            <button key={s} className={tab === s ? 'active' : ''} onClick={() => setTab(s)}>
              {s}
            </button>
          ))}
        </div>
      )}
      <div className="filters">
        {profile.role === 'admin' && (
          <label>
            Aggregator
            <select
              value={aid}
              onChange={(e) => {
                filters.setAggregator(e.target.value);
                setParams({});
              }}
            >
              <option value="">All aggregators</option>
              {db.aggregators.map((a) => (
                <option key={a.id} value={a.id}>
                  {aggregatorName(db, a.id)}
                </option>
              ))}
            </select>
          </label>
        )}
        {tab === 'Earnings' && (
          <label>
            Payment status
            <select value={filters.status} onChange={(e) => filters.setStatus(e.target.value)}>
              <option value="">All statuses</option>
              {['Unpaid', 'Partially Paid', 'Paid'].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      {tab === 'Earnings' && (
        <EarningsTable
          rows={db.commissions.filter(
            (c) =>
              (!aid || c.aggregator_id === aid) &&
              (!filters.status || paymentStatus(db, c) === filters.status),
          )}
        />
      )}{' '}
      {tab === 'Commission rules' && (
        <>
          <p className="notice">
            Aggregator-specific service rate → service default → no commission. Overrides are
            additive. Latest active rule effective on the transaction date wins. Historical earnings
            never change.
          </p>
          <Table
            title="Commission configuration"
            rows={db.commission_rules
              .filter((r) => !aid || r.aggregator_id === aid)
              .map((r) => ({
                ...r,
                partner: aggregatorName(db, r.aggregator_id),
                service: db.services.find((s) => s.id === r.service_id)?.name,
              }))}
            columns={[
              { label: 'Aggregator', render: (r) => r.partner },
              { label: 'Service', render: (r) => r.service },
              { label: 'Scope', render: (r) => <Badge>{r.rule_scope}</Badge> },
              {
                label: 'Rate',
                render: (r) =>
                  r.commission_type === 'percentage'
                    ? r.commission_value + '%'
                    : money(r.commission_value),
              },
              { label: 'Effective', render: (r) => date(r.effective_from) },
              { label: 'Status', render: (r) => <Badge>{r.status}</Badge> },
              {
                label: '',
                render: (r) => (
                  <button className="text-button" onClick={() => setRule(r)}>
                    Edit
                  </button>
                ),
              },
            ]}
          />
        </>
      )}
      {tab === 'Transactions' && (
        <Table
          title="Qualifying transactions"
          rows={db.transactions.filter((t) => !aid || t.aggregator_id === aid)}
          columns={[
            { label: 'Date', render: (t) => date(t.transaction_date) },
            {
              label: 'Facility',
              render: (t) => db.facilities.find((f) => f.id === t.facility_id)?.name,
            },
            { label: 'Description', render: (t) => t.description },
            { label: 'Amount', render: (t) => money(t.amount) },
            { label: 'Reference', render: (t) => t.reference || '—' },
          ]}
        />
      )}
      {transaction && (
        <TransactionEditor
          onClose={() => {
            setTransaction(false);
            setParams({});
          }}
        />
      )}
      {rule !== undefined && (
        <Editor
          title={rule ? 'Edit commission rule' : 'Add commission rule'}
          fields={fields}
          initial={
            rule || {
              aggregator_id: aid,
              effective_from: today(),
              commission_type: 'percentage',
              rule_scope: 'direct',
              status: 'active',
            }
          }
          onClose={() => setRule(undefined)}
          onSave={async (v) => {
            await rpc('save_configuration', {
              p_table: 'commission_rules',
              p_id: rule?.id || null,
              p_data: v,
            });
            await refresh();
            notify('Commission rule saved');
          }}
        />
      )}
    </>
  );
}
export function Payments() {
  const { db, profile } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState(params.has('add'));
  const t = totals(db);
  return (
    <>
      <PageHeading
        title={profile.role === 'admin' ? 'Payments' : 'Payment history'}
        description="Recorded payments and the earnings they settle."
        actions={
          profile.role === 'admin' ? (
            <Button onClick={() => setOpen(true)}>
              <Plus size={17} /> Record payment
            </Button>
          ) : undefined
        }
      />
      <Stats
        items={[
          { label: 'Total commissions', value: money(t.earned) },
          { label: 'Recorded payments', value: money(t.paid) },
          { label: 'Outstanding', value: money(t.outstanding) },
        ]}
      />
      <PaymentsTable />
      {open && profile.role === 'admin' && (
        <PaymentEditor
          aggregator={params.get('aggregator') || undefined}
          onClose={() => {
            setOpen(false);
            setParams({});
          }}
        />
      )}
    </>
  );
}
