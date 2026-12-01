# Verification record — 23 October 2026

## Passed locally

- `npm test`: **19/19** passing. Tests execute the application migrations and PostgreSQL functions in PGlite, plus domain/CSV assertions.
- `npm run test:browser`: **6/6** passing in Microsoft Edge, using isolated test-only API responses.
- `npm run build`: TypeScript compilation and optimized Vite build pass. Vite reports a non-blocking main-chunk size warning (approximately 604 kB uncompressed / 174 kB gzip); charts are split into a separate lazy-loaded chunk.
- Reviewed desktop overview and 390px mobile facility-form screenshots. Browser assertions check mobile document/form overflow and modal dismissal.
- Scanned `src/` for service-role keys, test fixture imports and character-encoding corruption; no matches.
- Original reference project was read only; all implementation files are in the separate `health-id-partner-hub` directory.

## Database cases

Initial categories/services, absent commission defaults, facility/service persistence, normalized duplicates, restricted writes, field isolation, master team creation, onboarding updates, rate limits, NGN 100,000 → 10,000 direct + 5,000 override, idempotent transaction entry, fixed-vs-percentage precedence, preserved historical earnings, partial payments, overpayments, selected-entry ownership, protected paid amounts, signed adjustments, private team payment isolation, inactive accounts, multiple-entry FIFO allocation, stale preview rejection, NaN rejection, hierarchy constraints and anonymous access denial.

## Browser cases

1. Password visibility and reset controls; no public signup.
2. All admin routes, data-driven empty states, dialogs and Escape handling; no page errors observed.
3. Mobile master drawer navigation, facility form sizing, assigned-agent default and profile editing.
4. Field-agent navigation and direct-route protection.
5. Facility form sends contact data, selected services and attribution; refresh displays the saved test response.
6. Transaction confirmation sends the exact previewed beneficiaries and an idempotency UUID.

Browser screenshots in `qa/` are **test-session previews**, not evidence of a deployed Supabase project. The database suite uses real PostgreSQL execution with an emulated Auth identity function; it does not run hosted Supabase Auth, PostgREST or email infrastructure.

## Not verified without project access

Hosted login/recovery, invitation email delivery and acceptance, hosted Edge Function execution, production RLS through PostgREST, deployed SPA route refresh, live concurrent multi-session traffic and Vercel deployment. Follow `ACCEPTANCE.md` once credentials and the intended project are configured.

No privileged production credentials were supplied, no operational data was seeded, and no hosted backend/deployment success is claimed.

## Subsequent public connection check

The user supplied the project's public anon key and database host metadata. The frontend is configured locally for `vkrvnwaaxvgxkheuhztw`. A read-only Auth settings request returned HTTP 200, with email enabled and public signup enabled. A request for `public.profiles` returned HTTP 404 / PGRST205 (table absent from the API schema cache). The application schema therefore still needs setup. No authenticated user or privileged database operation was exercised. `scripts/check-connection.mjs` can repeat these checks without printing the key or account records.
