import { PGlite } from '@electric-sql/pglite';
import { readFile, readdir } from 'node:fs/promises';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
const db = new PGlite();
const auth = {
  admin: randomUUID(),
  master: randomUUID(),
  field: randomUUID(),
  other: randomUUID(),
  inactive: randomUUID(),
};
let master: string,
  field: string,
  other: string,
  service: string,
  category: string,
  facility: string,
  transaction: string,
  direct: string,
  override: string;
async function q(sql: string, args: unknown[] = []) {
  return (await db.query<any>(sql, args)).rows;
}
async function call(name: string, args: unknown[] = []) {
  return (
    await q(`select public.${name}(${args.map((_, i) => '$' + (i + 1)).join(',')}) result`, args)
  )[0].result;
}
async function as(role: keyof typeof auth) {
  await db.exec('reset role');
  await q("select set_config('request.jwt.claim.sub',$1,false)", [auth[role]]);
  await db.exec('set role authenticated');
}
before(async () => {
  await db.exec(
    `create schema auth;create table auth.users(id uuid primary key,email text);create role anon;create role authenticated;create role service_role bypassrls;grant usage on schema public,auth to authenticated,service_role;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`,
  );
  const files = (await readdir('supabase/migrations')).sort();
  for (const file of files) await db.exec(await readFile('supabase/migrations/' + file, 'utf8'));
  for (const [role, id] of Object.entries(auth))
    await q('insert into auth.users values($1,$2)', [id, role + '@test.local']);
  await q(
    "insert into public.profiles(auth_user_id,full_name,email,role) values($1,'Admin','admin@test.local','admin')",
    [auth.admin],
  );
  await as('admin');
  master = await call('save_aggregator', [
    null,
    { full_name: 'Master One', email: 'master@test.local', aggregator_type: 'master' },
  ]);
  field = await call('save_aggregator', [
    null,
    {
      full_name: 'Agent One',
      email: 'field@test.local',
      aggregator_type: 'field',
      parent_aggregator_id: master,
    },
  ]);
  other = await call('save_aggregator', [
    null,
    { full_name: 'Independent', email: 'other@test.local', aggregator_type: 'field' },
  ]);
  await db.exec('reset role');
  for (const role of ['master', 'field', 'other'] as const)
    await q('update public.profiles set auth_user_id=$1 where email=$2', [
      auth[role],
      role + '@test.local',
    ]);
  await as('admin');
  service = (await q('select id from public.services order by name limit 1'))[0].id;
  category = (await q('select id from public.facility_categories limit 1'))[0].id;
});
after(() => db.close());
test('migrations seed categories and services without invented rates', async () => {
  assert.equal((await q('select * from public.services')).length, 8);
  assert.equal((await q('select * from public.facility_categories')).length, 8);
  await assert.rejects(
    call('preview_commissions', [field, service, 100000, '2025-10-01']),
    /No commission configured/,
  );
});
test('facility registration persists services and prevents normalized duplicates', async () => {
  await as('field');
  facility = await call('save_facility', [
    null,
    {
      name: 'Hope Clinic',
      category_id: category,
      aggregator_id: field,
      phone: '0801 234',
      email: 'hope@example.com',
      registered_at: '2025-10-01',
    },
    [service],
    null,
  ]);
  assert.equal((await q('select * from public.facility_services')).length, 1);
  await assert.rejects(
    call('save_facility', [
      null,
      { name: 'HOPE clinic', category_id: category, aggregator_id: field, phone: '0801234' },
      [service],
      null,
    ]),
    /POTENTIAL_DUPLICATE/,
  );
});
test('field cannot read unrelated agents, reassign facilities, invite, or change rates', async () => {
  await as('field');
  assert.equal((await q('select * from public.aggregators')).length, 1);
  await assert.rejects(
    call('save_aggregator', [
      null,
      { full_name: 'Bad', email: 'bad@test.local', aggregator_type: 'master' },
    ]),
    /Only administrators/,
  );
  await assert.rejects(
    call('save_configuration', ['services', service, { name: 'Tampered', status: 'active' }]),
    /Administrator/,
  );
  await assert.rejects(
    call('save_facility', [
      null,
      { name: 'Other', category_id: category, aggregator_id: other, phone: '999' },
      [],
      null,
    ]),
    /authorized/,
  );
  await assert.rejects(q("update public.profiles set role='admin'"), /permission denied/);
});
test('masters create only own field agents and can update team onboarding', async () => {
  await as('master');
  const child = await call('save_aggregator', [
    null,
    {
      full_name: 'New Agent',
      email: 'new@test.local',
      aggregator_type: 'master',
      parent_aggregator_id: other,
    },
  ]);
  const a = (await q('select * from public.aggregators where id=$1', [child]))[0];
  assert.equal(a.aggregator_type, 'field');
  assert.equal(a.parent_aggregator_id, master);
  await call('save_facility', [
    facility,
    {
      name: 'Hope Clinic',
      category_id: category,
      aggregator_id: other,
      phone: '0801234',
      onboarding_status: 'Onboarded',
      registered_at: '2025-10-01',
    },
    [service],
    null,
  ]);
  const f = (await q('select * from public.facilities'))[0];
  assert.equal(f.aggregator_id, field);
  assert.equal(f.onboarding_status, 'Onboarded');
});
test('admin configures direct and override; total above 100% is rejected', async () => {
  await as('admin');
  await call('save_configuration', [
    'services',
    service,
    {
      name: 'Test service',
      commission_type: 'percentage',
      default_commission_value: 10,
      status: 'active',
    },
  ]);
  await call('save_configuration', [
    'commission_rules',
    null,
    {
      aggregator_id: master,
      service_id: service,
      commission_type: 'percentage',
      commission_value: 5,
      rule_scope: 'override',
      effective_from: '2025-01-01',
      status: 'active',
    },
  ]);
  await assert.rejects(
    call('save_configuration', [
      'commission_rules',
      null,
      {
        aggregator_id: field,
        service_id: service,
        commission_type: 'percentage',
        commission_value: 96,
        rule_scope: 'direct',
        effective_from: '2025-01-01',
        status: 'active',
      },
    ]),
    /100/,
  );
});
test('100,000 NGN creates 10,000 direct + 5,000 override, idempotently', async () => {
  const request = randomUUID();
  const data = {
    facility_id: facility,
    aggregator_id: field,
    service_id: service,
    description: 'Eligible service purchase',
    amount: 100000,
    transaction_date: '2025-10-01',
    reference: 'TX-001',
  };
  transaction = await call('record_transaction', [data, request]);
  assert.equal(await call('record_transaction', [data, request]), transaction);
  const rows = await q(
    'select * from public.commissions where transaction_id=$1 order by earning_kind',
    [transaction],
  );
  assert.equal(rows.length, 2);
  assert.equal(Number(rows[0].commission_amount), 10000);
  assert.equal(Number(rows[1].commission_amount), 5000);
  direct = rows[0].id;
  override = rows[1].id;
});
test('rate changes preserve historical snapshots; explicit rate precedes default', async () => {
  await call('save_configuration', [
    'services',
    service,
    {
      name: 'Test service',
      commission_type: 'percentage',
      default_commission_value: 20,
      status: 'active',
    },
  ]);
  assert.equal(
    Number(
      (await q('select commission_amount from public.commissions where id=$1', [direct]))[0]
        .commission_amount,
    ),
    10000,
  );
  await call('save_configuration', [
    'commission_rules',
    null,
    {
      aggregator_id: field,
      service_id: service,
      commission_type: 'fixed',
      commission_value: 12000,
      rule_scope: 'direct',
      effective_from: '2025-10-02',
      status: 'active',
    },
  ]);
  const p = await q("select * from public.preview_commissions($1,$2,100000,'2025-10-03')", [
    field,
    service,
  ]);
  assert.equal(Number(p[0].commission_amount), 12000);
  await assert.rejects(
    call('preview_commissions', [field, service, 10000, '2025-10-03']),
    /exceed/,
  );
});
test('partial payments allocate exactly, reject overpayment and duplicate submission', async () => {
  const request = randomUUID();
  const data = {
    aggregator_id: field,
    amount: 4000,
    payment_date: '2025-10-02',
    payment_method: 'Bank transfer',
    reference: 'PAY-001',
  };
  const pid = await call('record_payment', [data, request, null]);
  assert.equal(await call('record_payment', [data, request, null]), pid);
  assert.equal(
    Number(
      (
        await q('select sum(amount) value from public.payment_allocations where commission_id=$1', [
          direct,
        ])
      )[0].value,
    ),
    4000,
  );
  await assert.rejects(
    call('record_payment', [{ ...data, amount: 6001, reference: '' }, randomUUID(), null]),
    /exceeds/,
  );
  await assert.rejects(
    call('record_payment', [{ ...data, reference: '' }, randomUUID(), [override]]),
    /belong/,
  );
});
test('controlled adjustment cannot erase paid amounts; outstanding derives from ledger', async () => {
  await assert.rejects(
    call('adjust_commission', [direct, -7000, 'Correction', randomUUID()]),
    /below payments/,
  );
  await call('adjust_commission', [direct, -1000, 'Correct transaction entitlement', randomUUID()]);
  const row = (
    await q('select * from public.team_performance() where aggregator_id=$1', [field])
  )[0];
  assert.equal(Number(row.total_earned) - Number(row.total_paid), 5000);
});
test('master sees own override and team summary, not agent payment details', async () => {
  await as('master');
  const cs = await q('select * from public.commissions');
  assert.equal(cs.length, 1);
  assert.equal(cs[0].id, override);
  assert.equal((await q('select * from public.payments')).length, 0);
  const p = (await q('select * from public.team_performance() where aggregator_id=$1', [field]))[0];
  assert.equal(Number(p.total_earned), 9000);
  assert.equal(p.total_paid, null);
  await assert.rejects(
    call('record_payment', [
      {
        aggregator_id: master,
        amount: 100,
        payment_date: '2025-10-02',
        payment_method: 'Transfer',
      },
      randomUUID(),
      null,
    ]),
    /Administrator/,
  );
});
test('unrelated aggregator cannot read facilities, commissions or team summaries', async () => {
  await as('other');
  assert.equal((await q('select * from public.facilities')).length, 0);
  assert.equal((await q('select * from public.commissions')).length, 0);
  assert.equal((await q('select * from public.team_performance()')).length, 1);
  await assert.rejects(
    call('save_facility', [facility, { name: 'Attack', category_id: category }, [], null]),
    /Access denied/,
  );
});
test('inactive account loses RLS access and cannot update profiles', async () => {
  await db.exec('reset role');
  await q("update public.aggregators set status='inactive' where id=$1", [other]);
  await as('other');
  assert.equal((await q('select * from public.profiles')).length, 0);
  await assert.rejects(
    call('save_profile', [
      await (async () => {
        await db.exec('reset role');
        const id = (await q("select id from public.profiles where role='admin'"))[0].id;
        await as('other');
        return id;
      })(),
      { full_name: 'Attacker' },
    ]),
    /Access denied/,
  );
});
test('oldest-unpaid-first splits a payment across entries and selected allocation stays scoped', async () => {
  await as('admin');
  const tx = await call('record_transaction', [
    {
      facility_id: facility,
      aggregator_id: field,
      service_id: service,
      description: 'Second eligible purchase',
      amount: 100000,
      transaction_date: '2025-10-03',
    },
    randomUUID(),
  ]);
  const next = (
    await q("select id from public.commissions where transaction_id=$1 and earning_kind='direct'", [
      tx,
    ])
  )[0].id;
  const payment = await call('record_payment', [
    { aggregator_id: field, amount: 6000, payment_date: '2025-10-04', payment_method: 'Transfer' },
    randomUUID(),
    null,
  ]);
  const allocations = await q(
    'select commission_id,amount from public.payment_allocations where payment_id=$1',
    [payment],
  );
  assert.equal(Number(allocations.find((a) => a.commission_id === direct).amount), 5000);
  assert.equal(Number(allocations.find((a) => a.commission_id === next).amount), 1000);
  const selected = await call('record_payment', [
    { aggregator_id: field, amount: 100, payment_date: '2025-10-04', payment_method: 'Transfer' },
    randomUUID(),
    [next],
  ]);
  assert.equal(
    (
      await q('select commission_id from public.payment_allocations where payment_id=$1', [
        selected,
      ])
    )[0].commission_id,
    next,
  );
});
test('stale commission preview rejects transaction atomically', async () => {
  const before = (await q('select count(*) n from public.transactions'))[0].n;
  await assert.rejects(
    call('record_transaction', [
      {
        facility_id: facility,
        aggregator_id: field,
        service_id: service,
        description: 'Stale preview attempt',
        amount: 100000,
        transaction_date: '2025-10-03',
      },
      randomUUID(),
      [],
    ]),
    /changed since preview/,
  );
  assert.equal((await q('select count(*) n from public.transactions'))[0].n, before);
  const preview = await q("select * from public.preview_commissions($1,$2,100000,'2025-10-03')", [
    field,
    service,
  ]);
  // PostgREST emits numeric values as JSON numbers; mirror that representation.
  const expected = preview.map((c) => ({
    ...c,
    commission_rate: Number(c.commission_rate),
    commission_amount: Number(c.commission_amount),
  }));
  await call('record_transaction', [
    {
      facility_id: facility,
      aggregator_id: field,
      service_id: service,
      description: 'Confirmed preview',
      amount: 100000,
      transaction_date: '2025-10-03',
    },
    randomUUID(),
    JSON.stringify(expected),
  ]);
});
test('NaN cannot enter the adjustment ledger', async () => {
  await assert.rejects(
    call('adjust_commission', [direct, 'NaN', 'Invalid numerical input', randomUUID()]),
    /adjustment_finite/,
  );
});
test('hierarchy cannot assign a field agent as manager', async () => {
  await assert.rejects(
    call('save_aggregator', [
      master,
      { full_name: 'Master One', parent_aggregator_id: field, status: 'active' },
    ]),
    /Manager must|check constraint/,
  );
});
test('anonymous callers cannot read operational tables or call scoped writes', async () => {
  await db.exec('reset role;set role anon');
  await assert.rejects(q('select * from public.facilities'), /permission denied/);
  await assert.rejects(
    call('save_profile', [profileIdForTest(), { full_name: 'Attacker' }]),
    /permission denied/,
  );
});
function profileIdForTest() {
  return '00000000-0000-4000-8000-000000000000';
}
