import type { Snapshot, Row } from './types';
export const money = (n: unknown) =>
  new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 2,
  }).format(Number(n || 0));
export const date = (s: string) =>
  s
    ? new Date(s.length === 10 ? s + 'T12:00:00' : s).toLocaleDateString('en-NG', {
        timeZone: 'Africa/Lagos',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '—';
export const today = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
export const sum = (rows: Row[], key: string) => rows.reduce((v, r) => v + Number(r[key] || 0), 0);
export const aggregatorName = (db: Snapshot, id: string) =>
  db.profiles.find((p) => p.id === db.aggregators.find((a) => a.id === id)?.profile_id)
    ?.full_name || 'Unavailable';
export const earned = (db: Snapshot, c: Row) =>
  Number(c.commission_amount) +
  sum(
    db.commission_adjustments.filter((a) => a.commission_id === c.id),
    'amount',
  );
export const allocated = (db: Snapshot, c: Row) =>
  sum(
    db.payment_allocations.filter((a) => a.commission_id === c.id),
    'amount',
  );
export const paymentStatus = (db: Snapshot, c: Row) =>
  allocated(db, c) >= earned(db, c) ? 'Paid' : allocated(db, c) > 0 ? 'Partially Paid' : 'Unpaid';
export function totals(db: Snapshot, id?: string) {
  const cs = db.commissions.filter((c) => !id || c.aggregator_id === id);
  const total = cs.reduce((n, c) => n + earned(db, c), 0);
  const paid = sum(
    db.payments.filter((p) => !id || p.aggregator_id === id),
    'amount',
  );
  return {
    earned: total,
    paid,
    outstanding: Math.round((total - paid) * 100) / 100,
    direct: cs.filter((c) => c.earning_kind === 'direct').reduce((n, c) => n + earned(db, c), 0),
    override: cs
      .filter((c) => c.earning_kind === 'override')
      .reduce((n, c) => n + earned(db, c), 0),
  };
}
export function csvText(rows: Record<string, unknown>[]) {
  if (!rows.length) return '';
  const keys = Object.keys(rows[0]);
  const cell = (v: unknown) =>
    '"' +
    String(v ?? '')
      .replace(/^[=+@\-\t\r]/, "'$&")
      .replaceAll('"', '""') +
    '"';
  return (
    '\ufeff' +
    [keys.map(cell).join(','), ...rows.map((r) => keys.map((k) => cell(r[k])).join(','))].join(
      '\r\n',
    )
  );
}
export function exportCsv(name: string, rows: Record<string, unknown>[]) {
  const url = URL.createObjectURL(new Blob([csvText(rows)], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name + '.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
