import { test } from 'node:test';
import assert from 'node:assert/strict';
import { csvText, totals, paymentStatus } from '../src/lib/domain';
import type { Snapshot } from '../src/lib/types';
test('CSV quotes commas, newlines and formulas safely', () => {
  const csv = csvText([{ name: '=CMD()', notes: 'hello,"world"\nnext' }]);
  assert.ok(csv.includes("'=CMD()"));
  assert.ok(csv.includes('"hello,""world""\nnext"'));
});
test('display balances and statuses include adjustments and partial allocations', () => {
  const db = {
    commissions: [
      { id: 'c', aggregator_id: 'a', commission_amount: '10000', earning_kind: 'direct' },
    ],
    commission_adjustments: [{ id: 'adj', commission_id: 'c', amount: '-1000' }],
    payments: [{ id: 'p', aggregator_id: 'a', amount: '4000' }],
    payment_allocations: [{ id: 'pa', commission_id: 'c', amount: '4000' }],
  } as Snapshot;
  assert.deepEqual(totals(db, 'a'), {
    earned: 9000,
    paid: 4000,
    outstanding: 5000,
    direct: 9000,
    override: 0,
  });
  assert.equal(paymentStatus(db, db.commissions[0]), 'Partially Paid');
});
