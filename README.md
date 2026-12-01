# Health ID Partner Hub

A React + TypeScript + Vite application with Supabase Auth, PostgreSQL RLS, server-side commission calculation, and manual payment recording. The original `C:\Users\USER\Documents\ecommerce for afri` project was inspected and left untouched.

## Current status

The frontend, database migrations, invitation Edge Function, and deployment configuration are implemented. The supplied public key is configured locally for project `vkrvnwaaxvgxkheuhztw`, and a read-only check confirmed the Auth API is reachable. The API reports that `public.profiles` is missing and public signup remains enabled. Database migrations, invitation deployment and administrator setup still require privileged project access. **No hosted database was changed, no invitation email was sent, and no production deployment was made.** Complete the steps below before operational use. The application does not substitute demonstration data.

## Run locally

Requires Node.js 22 or later and npm.

```powershell
cd "C:\Users\USER\Documents\health ID AGRE\health-id-partner-hub"
npm ci
Copy-Item .env.example .env.local
```

Set these values in `.env.local` using the selected Supabase project's API settings:

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_OR_PUBLISHABLE_KEY
```

Only the public key belongs in Vite. Never put a service-role key in a `VITE_` variable. Then:

```powershell
npm run dev
```

Open the URL printed by Vite (normally `http://127.0.0.1:5173`). Use the same hostname in Supabase Auth redirect configuration. For the supplied localhost configuration, open `http://localhost:5173` instead.

## Configure Supabase

1. Select the intended Supabase project. Review existing public tables before applying migrations; this application creates the table names listed in `supabase/migrations`. Do not apply to an unrelated production project.
2. Apply the five SQL migration files in filename order in Supabase's SQL editor, or use the Supabase CLI:

   ```powershell
   supabase login
   supabase link --project-ref YOUR_PROJECT_REF
   supabase db push
   ```

3. In Authentication settings, disable public sign-ups. Set Site URL to the application's origin. Allow `http://localhost:5173/auth/callback` for local development and `https://YOUR_DOMAIN/auth/callback` for deployment. `supabase/config.toml` supplies local CLI defaults; update the hosted project's settings separately.
4. Configure invitation and recovery email delivery, including sender/SMTP settings appropriate for your users. Verify delivery with an actual account before rollout.
5. Set the Edge Function's `APP_URL` secret to the exact frontend origin, without a trailing slash. Supabase supplies `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` inside hosted Edge Functions.

   ```powershell
   supabase secrets set APP_URL=https://YOUR_DOMAIN
   supabase functions deploy invite-aggregator --no-verify-jwt
   ```

   Gateway JWT checking is disabled for this function because it explicitly verifies the bearer token with `auth.getUser`, then checks the active profile and permitted hierarchy. It does not accept anonymous invitations. CORS permits the configured `APP_URL` origin.
6. Bootstrap the first administrator. Create or invite a user through the Supabase Authentication dashboard, then run `supabase/bootstrap-admin.sql` after replacing its email placeholder. This is a trusted SQL-editor operation, not a public application endpoint. Set that account's password using an Auth invitation/recovery link.
7. Sign in as the administrator. Confirm initial services and categories, configure approved rates, and invite aggregators. Default rates start **unconfigured**, not at an invented percentage.

## Operational workflows

- **Partners:** administrators create master or field aggregators; masters can create only field agents under themselves. Existing accounts can be edited; only administrators change manager or active status. Profiles have Overview, Team, Facilities, Earnings and Payments tabs as permitted. Masters receive team earnings summaries without private agent payment records.
- **Invitations:** creating an aggregator reserves its application record, then invokes the secure email invitation. If email delivery fails the record is retained and its profile exposes **Retry invitation**. No public signup or client-side privileged key is used. Email addresses and account types are fixed after creation in this MVP; correct those through a reviewed administrator maintenance operation.
- **Facilities/customers:** register contact details, category, assigned partner, services, status and notes. Authorized users update onboarding. Normalized name plus phone/email checks run across all networks; they reveal no unrelated record details. An administrator can review a genuine separate customer and record an explicit duplicate-review reason.
- **Services and categories:** edit services, descriptions, active status, defaults and customer categories. Categories are in Settings. A service may use a percentage, a fixed NGN value, or no default.
- **Commissions:** enter an eligible transaction for a service associated with the selected facility, preview its beneficiaries, then confirm. Attribution must match the facility. Rules use the transaction date, with latest active aggregator/service rule taking precedence over the service default. Overrides require explicit master rules. Transaction dates cannot be in the future. Source transactions and applied commission rates are immutable through the application.
- **Payments:** record an already completed external payment. The database rejects overpayments and atomically allocates oldest unpaid earnings first, or only selected entries. Request UUIDs and unique non-empty references guard against duplicate submission. Amounts use decimal NGN with two fractional digits. No bank transfers or payment processor are included.
- **Adjustments:** administrators can record signed commission adjustments with a reason. Original earnings remain intact and adjustments cannot reduce an entitlement below payments already allocated. This MVP does not edit or reverse official payment records; resolve erroneous payments through a reviewed database maintenance procedure.
- **Reports:** export searched/filtered facilities, conversions, aggregators, performance, earnings, payments and balances as CSV. Filters appear where meaningful for the selected report. Balance reports always use all-time ledger totals. Performance date filters select agents by joined date, with all-time performance clearly labelled. Exports respect the database's authorized scope and escape spreadsheet formulas.

## Financial and permission model

Financial columns use PostgreSQL `numeric(14,2)`; NGN is the only supported currency. Display totals are derived from commissions plus signed adjustments, less payments. No editable balances are stored. Payment status derives from allocations. Both percentage totals and the calculated direct-plus-override amount are checked against the eligible transaction; fixed fees cannot cause over-allocation.

Authenticated users have read-only table grants. RLS limits reads, and scoped `SECURITY DEFINER` RPCs handle writes. Helper functions pin `search_path`; internal rate and outstanding-balance helpers are not publicly callable. Roles come from the database profile, never editable Auth user metadata. Inactive accounts cannot read or mutate operational data. One nullable parent foreign key and hierarchy validation enforce at most one master and two levels.

Financial mutations and rate changes serialize through one transaction-scoped advisory lock for correctness at MVP scale. This is intentionally simple and can be refined into per-beneficiary locks if actual transaction volume warrants it. Snapshots fetch every authorized row in 1,000-row batches, preventing silent Supabase truncation. Tables paginate locally. Move to server-side aggregate queries and pagination for large datasets.

## Validation

```powershell
npm test
npm run test:browser
npm run build
```

Database tests run the actual SQL migrations and RPCs in embedded PostgreSQL (PGlite), with an Auth schema and authenticated/anonymous roles. They cover financial arithmetic, rate precedence, preserved history, partial allocation, overpayments, duplicate requests, adjustments and access isolation. Domain tests cover display arithmetic and CSV safety.

Browser tests use **explicit test-only intercepted Supabase responses**, not a live backend. They exercise desktop pages, role navigation, mobile drawer/forms, password controls and modal keyboard behavior. Fixtures live only in `tests/`; they are never imported into production. The browser suite uses locally installed Microsoft Edge (`channel: 'msedge'`); change the Playwright configuration if you use another browser. Screenshots are saved under `qa/`.

The remaining hosted acceptance checks are documented in `docs/ACCEPTANCE.md`. Do not equate a successful local build with verified email delivery or a production deployment.

## Deploy to Vercel

1. Import this application directory as the Vercel project root.
2. Use `npm ci`, build command `npm run build`, and output directory `dist`.
3. Set the two `VITE_SUPABASE_*` variables in the appropriate Vercel environment before building.
4. Deploy the frontend, then set the resulting origin in Supabase Auth's Site URL/redirect allowlist and the Edge Function `APP_URL` secret. Use a separate backend/environment when testing changes that should not touch production records.
5. Verify invitation acceptance, recovery, each role, and the financial example against the hosted project before inviting operational users.

`vercel.json` supports direct route refreshes. Frontend environment variables are compiled into the build; rebuild after changing them. No Sites hosting, payment gateway, paid third-party integration, or storage bucket is required.

## Source map

```text
src/components/ui.tsx       Shared tables, fields, dialogs, statuses
src/lib/                   Auth, Supabase access, derived balances and CSV
src/pages/                 Operational modules, dashboards and reports
src/styles.css             Adapted reference design tokens and responsive layout
supabase/migrations/       Schema, RLS, RPCs, seed configuration and constraints
supabase/functions/        Server-side invitation operation
tests/                     PostgreSQL, domain and isolated browser checks
docs/                      Design inspection and hosted acceptance checklist
```

Implementation follows the official Supabase guidance for [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [database functions](https://supabase.com/docs/guides/database/functions), and [admin invitations](https://supabase.com/docs/reference/javascript/auth-admin-inviteuserbyemail).
