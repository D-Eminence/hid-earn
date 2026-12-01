import { test, expect, type Page } from '@playwright/test';
const userId = '11111111-1111-4111-8111-111111111111';
const profileId = '22222222-2222-4222-8222-222222222222';
const aggregatorId = '33333333-3333-4333-8333-333333333333';
async function signInFixture(page: Page, role: 'admin' | 'master' | 'field') {
  const profile = {
    id: profileId,
    auth_user_id: userId,
    full_name: 'Test Partner',
    email: 'test@example.com',
    phone: '08012345678',
    role,
    status: 'active',
  };
  const aggregator = {
    id: aggregatorId,
    profile_id: profileId,
    aggregator_type: role === 'master' ? 'master' : 'field',
    parent_aggregator_id: null,
    status: 'active',
    joined_at: '2025-01-01',
    city: 'Lagos',
    state: 'Lagos',
  };
  const snapshot: Record<string, unknown[]> = {
    profiles: [profile],
    aggregators: role === 'admin' ? [] : [aggregator],
    facilities: [],
    facility_categories: [{ id: 'cat-1', name: 'Clinic', status: 'active' }],
    services: [
      {
        id: 'svc-1',
        name: 'Hospital EMR',
        description: 'Connected records',
        status: 'active',
        commission_type: null,
      },
    ],
    facility_services: [],
    commission_rules: [],
    transactions: [],
    commissions: [],
    commission_adjustments: [],
    payments: [],
    payment_allocations: [],
    activity_logs: [],
    app_settings:
      role === 'admin' ? [{ id: true, organization_name: 'Health ID', support_email: '' }] : [],
  };
  await page.route('https://health-id-test.supabase.co/**', async (route) => {
    const url = new URL(route.request().url());
    const table = url.pathname.split('/').pop()!;
    const data = url.pathname.includes('/rpc/')
      ? table === 'team_performance'
        ? []
        : null
      : table === 'profiles' && url.searchParams.has('auth_user_id')
        ? profile
        : snapshot[table] || [];
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(data),
    });
  });
  await page.addInitScript(
    ({ userId }) => {
      localStorage.setItem(
        'sb-health-id-test-auth-token',
        JSON.stringify({
          access_token: 'fixture-token',
          refresh_token: 'fixture-refresh',
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          expires_in: 3600,
          token_type: 'bearer',
          user: {
            id: userId,
            aud: 'authenticated',
            role: 'authenticated',
            email: 'test@example.com',
            app_metadata: {},
            user_metadata: {},
            created_at: '2025-01-01T00:00:00Z',
          },
        }),
      );
    },
    { userId },
  );
  return snapshot;
}
test('login supports password visibility and reset without public registration', async ({
  page,
}) => {
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Welcome back', exact: true })).toBeVisible();
  await page.getByLabel('Password', { exact: true }).fill('password1234');
  await page.getByRole('button', { name: 'Show password' }).click();
  await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Forgot password?' }).click();
  await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible();
  await expect(page.getByRole('link', { name: /sign up/i })).toHaveCount(0);
});
test('admin pages render real-data empty states and modal keyboard behavior', async ({ page }) => {
  await signInFixture(page, 'admin');
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Welcome back, Test' })).toBeVisible();
  await expect(page.getByText('Your network starts here')).toBeVisible();
  await page.screenshot({ path: 'qa/admin-desktop.png', fullPage: true });
  for (const [url, title] of [
    ['/aggregators', 'Aggregators'],
    ['/facilities', 'Facilities & customers'],
    ['/services', 'Health ID services'],
    ['/commissions', 'Commissions'],
    ['/payments', 'Payments'],
    ['/reports', 'Reports'],
    ['/settings', 'Settings'],
  ]) {
    await page.goto(url);
    await expect(page.getByRole('heading', { name: title, exact: true, level: 1 })).toBeVisible();
  }
  await page.goto('/facilities');
  await page.getByRole('button', { name: 'Add facility' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(errors).toEqual([]);
});
test('mobile master navigation, facilities form and profile are usable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signInFixture(page, 'master');
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Welcome back, Test' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('link', { name: 'My team', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'My team', exact: true })).toBeVisible();
  await page.goto('/facilities?add=1');
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByLabel('Assigned aggregator')).toHaveValue(aggregatorId);
  expect(await page.getByRole('dialog').evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  await page.screenshot({ path: 'qa/facility-mobile.png', fullPage: true });
  await page.keyboard.press('Escape');
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Edit profile', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByLabel('Full name')).toHaveValue('Test Partner');
});
test('field route guards hide administration and direct requests redirect', async ({ page }) => {
  await signInFixture(page, 'field');
  await page.goto('/services');
  await expect(page).toHaveURL('/');
  await expect(
    page.locator('.sidebar').getByRole('link', { name: 'Aggregators', exact: true }),
  ).toHaveCount(0);
  await page.goto('/commissions');
  await expect(page.getByRole('heading', { name: 'My earnings' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Record transaction' })).toHaveCount(0);
  await page.goto('/payments');
  await expect(page.getByRole('button', { name: 'Record payment' })).toHaveCount(0);
});
test('facility submission sends contact, services and attribution and refreshes the list', async ({
  page,
}) => {
  const snapshot = await signInFixture(page, 'field');
  let payload: any;
  await page.route('**/rest/v1/rpc/save_facility', async (route) => {
    payload = route.request().postDataJSON();
    snapshot.facilities.push({ ...payload.p_data, id: 'facility-new' });
    snapshot.facility_services.push({
      id: 'fs-new',
      facility_id: 'facility-new',
      service_id: 'svc-1',
    });
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify('facility-new'),
    });
  });
  await page.goto('/facilities?add=1');
  await page.getByLabel('Facility / customer name').fill('Hope Clinic');
  await page.getByRole('dialog').getByRole('combobox', { name: 'Category', exact: true }).selectOption('cat-1');
  await page.getByLabel('Contact person').fill('Grace');
  await page.getByRole('dialog').getByRole('textbox', { name: 'Phone', exact: true }).fill('08012345678');
  await page.getByRole('dialog').getByRole('textbox', { name: 'State', exact: true }).fill('Lagos');
  await page.getByRole('dialog').getByRole('textbox', { name: 'City', exact: true }).fill('Ikeja');
  await page.getByLabel('Hospital EMR').check();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Hope Clinic Clinic' })).toBeVisible();
  expect(payload.p_data.aggregator_id).toBe(aggregatorId);
  expect(payload.p_services).toEqual(['svc-1']);
  expect(payload.p_data.onboarding_status).toBe('New');
  await page.reload();
  await expect(page.getByText('Hope Clinic', { exact: true })).toBeVisible();
});
test('transaction preview is confirmed with the exact displayed beneficiaries', async ({
  page,
}) => {
  const snapshot = await signInFixture(page, 'admin');
  snapshot.aggregators.push({
    id: aggregatorId,
    profile_id: profileId,
    aggregator_type: 'field',
    status: 'active',
  });
  snapshot.facilities.push({ id: 'facility-1', name: 'Hope Clinic', aggregator_id: aggregatorId });
  snapshot.facility_services.push({ id: 'fs-1', facility_id: 'facility-1', service_id: 'svc-1' });
  const preview = [
    {
      aggregator_id: aggregatorId,
      earning_kind: 'direct',
      commission_type: 'percentage',
      commission_rate: 10,
      commission_amount: 10000,
    },
  ];
  let payload: any;
  await page.route('**/rest/v1/rpc/preview_commissions', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(preview) }),
  );
  await page.route('**/rest/v1/rpc/record_transaction', async (r) => {
    payload = r.request().postDataJSON();
    await r.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify('tx-new'),
    });
  });
  await page.goto('/commissions?add=1');
  await page.getByLabel('Facility / customer').selectOption('facility-1');
  await page.getByRole('dialog').getByRole('combobox', { name: 'Health ID service', exact: true }).selectOption('svc-1');
  await page.getByLabel('Eligible amount (NGN)').fill('100000');
  await page.getByRole('dialog').getByRole('textbox', { name: 'Description', exact: true }).fill('Hospital EMR purchase');
  await page.getByRole('button', { name: 'Preview commissions' }).click();
  await expect(page.getByRole('heading', { name: 'Commission preview' })).toBeVisible();
  await page.getByRole('button', { name: 'Confirm transaction' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(payload.p_expected).toEqual(preview);
  expect(payload.p_request_id).toMatch(/^[a-f0-9-]{36}$/);
});
