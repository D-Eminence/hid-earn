# Hosted acceptance checklist

These checks require the selected Supabase project's configuration and real test accounts. They were not run against a hosted project during implementation.

1. Apply migrations, bootstrap administrator, configure Auth redirect URLs, disable public signup and deploy invitation function with `APP_URL`.
2. Sign in as administrator; refresh a nested route and confirm session persistence. Verify invalid credentials, expired links, recovery email and password setup.
3. Invite a master, a team agent and an independent field agent. Accept each email and set passwords. Simulate an email failure and retry from the aggregator profile without creating a second application profile.
4. Sign in as the master. Create an agent while attempting a forged manager/type payload: the database must force a field agent under the current master. Confirm unrelated networks are invisible.
5. Register a facility, select services, update onboarding and refresh. Confirm persistence, dashboard counts, detail pages and logs. Check a normalized duplicate and administrator review with a recorded reason.
6. Set a service default to 10% and a master override to 5%. Record an eligible NGN 100,000 transaction: direct earnings must be NGN 10,000 and master earnings NGN 5,000. Confirm preview and recorded values agree.
7. Change rules and verify old earnings remain unchanged. Verify explicit service-specific rates, fixed fees, effective dates, missing configuration, inactive services and combined rates above 100%.
8. Record NGN 4,000 against the direct earning: status becomes Partially Paid and outstanding NGN 6,000. Complete payment and verify Paid. Test selected allocations, multiple entries, duplicated clicks, repeated request UUIDs and payments larger than outstanding.
9. Apply a correction with a reason. Verify original rate/amount remain intact and a reduction below already-paid money fails. Confirm payment details cannot be edited by aggregators.
10. Query the API as an unrelated field agent, inactive user, master and anonymous caller. Confirm table writes and privileged RPCs are denied and summaries do not expose private agent payments.
11. Export each filtered report and confirm dates, service, category, statuses, partner scope and CSV values. Search, page through more than 12 records, and confirm records beyond the first 1,000 are included.
12. Check desktop, tablet and phone layouts, keyboard focus in dialogs, navigation drawer, long names, large balances and form validation. Confirm no browser errors.

Use disposable test records in a staging project. Only then authorize the intended production rollout.
