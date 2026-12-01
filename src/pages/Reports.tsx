import { useState } from 'react';
import { useWorkspace } from '../lib/workspace';
import { aggregatorName, allocated, earned, paymentStatus, totals } from '../lib/domain';
import { PageHeading, Table } from '../components/ui';
import { statuses, type Row } from '../lib/types';
export function Reports() {
  const { db, profile } = useWorkspace();
  const [kind, setKind] = useState('Facility registrations');
  const [filters, setFilters] = useState<Record<string, string>>({});
  const set = (key: string, value: string) => setFilters({ ...filters, [key]: value });
  const ranges = (d: string) =>
    Boolean(d) &&
    (!filters.from || d.slice(0, 10) >= filters.from) &&
    (!filters.to || d.slice(0, 10) <= filters.to);
  const matchFacility = (f: Row | undefined) =>
    f &&
    (!filters.category || f.category_id === filters.category) &&
    (!filters.onboarding || f.onboarding_status === filters.onboarding) &&
    (!filters.service ||
      db.facility_services.some(
        (fs) => fs.facility_id === f.id && fs.service_id === filters.service,
      ));
  const matchAgg = (id: string) => !filters.aggregator || id === filters.aggregator;
  const facilityRows = db.facilities.filter(
    (f) => ranges(f.registered_at) && matchAgg(f.aggregator_id) && matchFacility(f),
  );
  const earningRows = db.commissions.filter((c) => {
    const tr = db.transactions.find((t) => t.id === c.transaction_id);
    return (
      ranges(c.created_at) &&
      matchAgg(c.aggregator_id) &&
      (!filters.service || tr?.service_id === filters.service) &&
      (!filters.payment || paymentStatus(db, c) === filters.payment) &&
      ((!filters.category && !filters.onboarding) ||
        matchFacility(db.facilities.find((f) => f.id === tr?.facility_id)))
    );
  });
  let rows: Row[] = [];
  if (kind === 'Facility registrations' || kind === 'Onboarding conversions')
    rows = facilityRows.map((f) => ({
      id: f.id,
      Facility: f.name,
      Category: db.facility_categories.find((c) => c.id === f.category_id)?.name,
      Aggregator: aggregatorName(db, f.aggregator_id),
      Status: f.onboarding_status,
      Registered: f.registered_at,
      ...(kind === 'Onboarding conversions'
        ? { Converted: f.onboarding_status === 'Onboarded' ? 'Yes' : 'No' }
        : {}),
    }));
  if (kind === 'Commission earnings')
    rows = earningRows.map((c) => ({
      id: c.id,
      Aggregator: aggregatorName(db, c.aggregator_id),
      Recorded: c.created_at.slice(0, 10),
      Type: c.earning_kind,
      'Earned NGN': earned(db, c),
      'Paid NGN': allocated(db, c),
      Status: paymentStatus(db, c),
    }));
  if (kind === 'Recorded payments')
    rows = db.payments
      .filter((p) => ranges(p.payment_date) && matchAgg(p.aggregator_id))
      .map((p) => ({
        id: p.id,
        Aggregator: aggregatorName(db, p.aggregator_id),
        Date: p.payment_date,
        'Amount NGN': p.amount,
        Method: p.payment_method,
        Reference: p.reference || '',
      }));
  if (['Aggregator list', 'Aggregator performance', 'Outstanding balances'].includes(kind))
    rows = db.aggregators
      .filter((a) => matchAgg(a.id) && (kind === 'Outstanding balances' || ranges(a.joined_at)))
      .map((a) => {
        const p = db.profiles.find((p) => p.id === a.profile_id);
        const perf = db.performance.find((p) => p.aggregator_id === a.id);
        const t = totals(db, a.id);
        return kind === 'Aggregator list'
          ? {
              id: a.id,
              Name: p?.full_name,
              Email: p?.email,
              Phone: p?.phone,
              Type: a.aggregator_type,
              Manager: a.parent_aggregator_id
                ? aggregatorName(db, a.parent_aggregator_id)
                : 'Independent',
              Status: a.status,
              Joined: a.joined_at,
            }
          : kind === 'Aggregator performance'
            ? {
                id: a.id,
                Aggregator: p?.full_name,
                Facilities: perf?.facilities || 0,
                Onboarded: perf?.onboarded || 0,
                'All-time earned NGN': perf?.total_earned || 0,
              }
            : {
                id: a.id,
                Aggregator: p?.full_name,
                'Earned NGN': t.earned,
                'Paid NGN': t.paid,
                'Outstanding NGN': t.outstanding,
              };
      })
      .filter(
        (r) =>
          kind !== 'Outstanding balances' ||
          profile.role === 'admin' ||
          db.aggregators.find((a) => a.id === r.id)?.profile_id === profile.id,
      );
  const facilityKind = [
    'Facility registrations',
    'Onboarding conversions',
    'Commission earnings',
  ].includes(kind);
  const dateEnabled = kind !== 'Outstanding balances';
  const choices = [
    'Aggregator list',
    'Aggregator performance',
    'Facility registrations',
    'Onboarding conversions',
    'Commission earnings',
    'Recorded payments',
    'Outstanding balances',
  ];
  return (
    <>
      <PageHeading
        title="Reports"
        description="Explore your authorized records and export exactly what you need."
      />
      <section className="card report-filters">
        <label>
          Report
          <select
            value={kind}
            onChange={(e) => {
              setKind(e.target.value);
              setFilters({});
            }}
          >
            {choices.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        {dateEnabled && (
          <>
            <label>
              {kind === 'Aggregator performance' ? 'Joined from' : 'From date'}
              <input
                type="date"
                value={filters.from || ''}
                max={filters.to || undefined}
                onChange={(e) => set('from', e.target.value)}
              />
            </label>
            <label>
              {kind === 'Aggregator performance' ? 'Joined through' : 'To date'}
              <input
                type="date"
                value={filters.to || ''}
                min={filters.from || undefined}
                onChange={(e) => set('to', e.target.value)}
              />
            </label>
          </>
        )}
        <label>
          Aggregator
          <select
            value={filters.aggregator || ''}
            onChange={(e) => set('aggregator', e.target.value)}
          >
            <option value="">All authorized aggregators</option>
            {db.aggregators.map((a) => (
              <option key={a.id} value={a.id}>
                {aggregatorName(db, a.id)}
              </option>
            ))}
          </select>
        </label>
        {facilityKind && (
          <>
            <label>
              Facility category
              <select
                value={filters.category || ''}
                onChange={(e) => set('category', e.target.value)}
              >
                <option value="">All categories</option>
                {db.facility_categories.map((c) => (
                  <option value={c.id} key={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Health ID service
              <select
                value={filters.service || ''}
                onChange={(e) => set('service', e.target.value)}
              >
                <option value="">All services</option>
                {db.services.map((s) => (
                  <option value={s.id} key={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Onboarding status
              <select
                value={filters.onboarding || ''}
                onChange={(e) => set('onboarding', e.target.value)}
              >
                <option value="">All statuses</option>
                {statuses.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          </>
        )}
        {kind === 'Commission earnings' && (
          <label>
            Payment status
            <select value={filters.payment || ''} onChange={(e) => set('payment', e.target.value)}>
              <option value="">All statuses</option>
              {['Paid', 'Partially Paid', 'Unpaid'].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        )}
      </section>
      {kind === 'Outstanding balances' && (
        <p className="notice">
          Balances include all earnings and payments to date. Masters can export their own balance;
          agents’ private payment records remain restricted.
        </p>
      )}
      {kind === 'Aggregator performance' && (
        <p className="notice">
          Date filters select agents by their joined date. Performance totals cover their full
          history.
        </p>
      )}
      <Table
        key={kind}
        title={kind}
        rows={rows}
        columns={Object.keys(rows[0] || { Records: '' })
          .filter((k) => k !== 'id')
          .map((k) => ({ label: k, render: (r) => String(r[k] ?? '—') }))}
        exportRows={rows}
      />
    </>
  );
}
