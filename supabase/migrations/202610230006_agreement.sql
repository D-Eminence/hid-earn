-- Versioned aggregator participation agreement and per-user acceptance.
-- UI gate in DataShell blocks aggregator access until acceptance; admin is exempt via is_admin() bypass.

create table public.agreement_versions (
  version text primary key check(length(trim(version))>0),
  title text not null check(length(trim(title))>0),
  effective_date date not null default current_date,
  body_markdown text not null check(length(trim(body_markdown))>0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.agreement_versions(version, title, effective_date, body_markdown) values
('1.0', 'Aggregator Participation Agreement', current_date, $AGREEMENT$# HEALTH ID AGGREGATOR PARTICIPATION AGREEMENT

**Version:** 1.0 — Draft for Legal Review
**Effective Date:** Date of electronic acceptance
**Platform:** Health ID Partner Hub

This Aggregator Participation Agreement ("Agreement") is entered into between **[Full Registered Legal Name of Health ID Operating Entity]**, referred to as "Health ID," and the individual or organization accepting this Agreement, referred to as the "Aggregator."

By accepting this Agreement, the Aggregator agrees to participate in the Health ID partner network subject to the terms below.

### 1. Purpose of the Agreement

Health ID operates a digital healthcare technology ecosystem providing services to healthcare institutions, professionals, organizations, and individuals.

The Aggregator is authorized to introduce prospective customers, support onboarding, promote approved Health ID services, and maintain accurate records of assigned activities through the Health ID Partner Hub.

The Aggregator's specific responsibilities and permissions depend on their assigned role.

### 2. Aggregator Categories

Health ID recognizes the following categories:

**Master Aggregator:** An approved partner authorized to recruit and manage field aggregators, register customers, monitor team performance, and receive applicable commissions.

**Field Aggregator:** A partner authorized to introduce and onboard customers, manage assigned leads, and earn applicable commissions.

**Independent Aggregator:** A partner operating directly under Health ID without a master aggregator.

Every aggregator, regardless of who invited them, must individually accept this Agreement before gaining operational access.

### 3. Appointment and Relationship

3.1. Aggregators participate as independent business partners and not as employees of Health ID, unless a separate written agreement expressly establishes another relationship.

3.2. This Agreement does not create a partnership, joint venture, employment relationship, or general agency relationship.

3.3. Aggregators cannot sign contracts, make binding commitments, guarantee product capabilities, or collect payments on behalf of Health ID unless expressly authorized in writing.

3.4. An invitation from a master aggregator establishes a reporting relationship but does not transfer ownership of the invited aggregator's account or records.

3.5. Health ID retains final authority over participation, account status, customer attribution, commission configuration, and network assignments, subject to this Agreement and applicable law.

### 4. Responsibilities of Aggregators

Aggregators agree to:

- Represent Health ID and its services accurately and professionally.
- Introduce genuine prospective customers.
- Register customers using accurate information.
- Obtain appropriate permission before submitting another person's contact details.
- Follow approved onboarding procedures.
- Maintain accurate and up-to-date records.
- Communicate professionally with customers and other aggregators.
- Respect assigned roles and reporting relationships.
- Report incorrect records, disputes, or suspicious activity promptly.
- Use Health ID branding and promotional materials only as authorized.

Aggregators must not submit fictitious customers, knowingly duplicate registrations, falsify transactions, misrepresent service capabilities, or engage in misleading marketing practices.

### 5. Master Aggregator Responsibilities

An approved master aggregator may invite and manage field aggregators within the permissions granted by Health ID.

The master aggregator agrees to:

- Provide accurate information when inviting agents.
- Explain the nature of the Health ID opportunity.
- Ensure invited agents complete their own onboarding and agreement acceptance.
- Support agents in understanding the products they promote.
- Monitor team performance and customer registration quality.
- Avoid unauthorized promises regarding commission rates or payment dates.
- Refer unresolved disputes to Health ID administration.

A master aggregator may not unilaterally modify another aggregator's official commission entitlement or remove an agent's accrued earnings.

Any reassignment, suspension, or termination of an agent's participation remains subject to Health ID's administrative procedures.

### 6. Customer Registration and Attribution

6.1. Customers registered through the platform must be genuine prospective or existing users of eligible Health ID services.

6.2. Each customer registration will be associated with an authorized aggregator for tracking and commission purposes.

6.3. Registering a customer does not automatically guarantee commission entitlement.

6.4. Where two or more aggregators claim the same customer, Health ID will review the registration history, supporting evidence, and applicable attribution rules.

6.5. Health ID may correct duplicate or inaccurate customer assignments after review and will communicate material changes to affected aggregators.

6.6. Customer relationships, platform records, and service agreements remain governed by Health ID's agreements with those customers. Aggregators do not acquire ownership of customer accounts through referral or onboarding.

### 7. Commissions and Earnings

7.1. Aggregators may earn commissions from eligible activities according to their assigned commission schedule.

7.2. Commission arrangements may include percentage-based commissions, fixed commissions, and approved master aggregator overrides.

7.3. The applicable commission rate and calculation basis will be displayed in the Partner Hub or communicated in a separate commission schedule.

7.4. A commission becomes earned when the eligibility conditions specified in the applicable commission schedule have been satisfied and the qualifying activity has been verified.

7.5. A customer's registration alone does not create an entitlement to payment unless the applicable commission schedule expressly provides otherwise.

7.6. Master aggregator override commissions are separate from field aggregator commissions unless the applicable commission schedule expressly provides for a shared commission allocation.

7.7. Health ID may change commission rates prospectively by providing notice of the updated terms. Such changes will not reduce commissions already earned under the previous terms.

7.8. Commission records will be maintained in the Partner Hub, including earned amounts, recorded payments, and outstanding balances.

7.9. Where a commission is disputed, Health ID will review the relevant records and provide a decision with reasons.

### 8. Commission Payments

8.1. Health ID will maintain records of commission payments made to aggregators.

8.2. Payment timing, methods, applicable thresholds, and any required documentation will be governed by the commission schedule provided to the aggregator.

8.3. The Partner Hub is initially a commission recordkeeping system and does not provide automatic withdrawals or bank transfers.

8.4. A displayed outstanding balance represents recorded unpaid commission entitlements and does not, by itself, establish that every amount is immediately due for payment.

8.5. Aggregators may report discrepancies between their earnings records and payments received.

8.6. Health ID will investigate reported discrepancies and correct confirmed errors.

### 9. Confidentiality and Data Protection

9.1. Aggregators must protect confidential business information and personal information accessed through the platform.

9.2. Aggregators may use customer contact information only for authorized Health ID activities.

9.3. Aggregators must not sell, disclose, export, or reuse customer information for unrelated purposes.

9.4. Aggregators must not request or access patient medical records, clinical histories, or other sensitive health information unless separately authorized under an appropriate lawful arrangement.

9.5. Suspected unauthorized disclosure or misuse of personal information must be reported promptly to Health ID.

9.6. The parties will comply with applicable Nigerian data protection requirements, including the Nigeria Data Protection Act 2023.

9.7. Where an aggregator processes personal information on Health ID's behalf in a manner requiring a separate data processing agreement, the parties will execute the necessary additional terms before that processing begins.

### 10. Account Access and Platform Usage

Each aggregator is responsible for maintaining the confidentiality of their login credentials.

Accounts must not be shared with unauthorized individuals.

Aggregators may access only the records and features made available to their assigned roles.

Health ID may temporarily restrict access where reasonably necessary to investigate suspected misuse or protect customers and platform records.

### 11. Professional Conduct

Aggregators must conduct themselves professionally and avoid:

- Misleading representations about Health ID.
- Fraudulent customer registrations.
- Unauthorized collection of customer payments.
- Harassment or intimidation.
- Misuse of customer information.
- Falsification of commissions or onboarding records.
- Misrepresentation of their authority.
- Unauthorized use of Health ID branding.

Material violations may result in suspension or termination, subject to applicable law and the circumstances of the violation.

### 12. Suspension and Termination

12.1. Either party may terminate participation by providing written notice of **[notice period to be approved]**, unless immediate termination is justified by a material breach or applicable law.

12.2. Health ID may suspend participation while investigating suspected fraud, serious misconduct, or unauthorized data access.

12.3. Upon termination, the aggregator's operational access may be withdrawn.

12.4. Termination does not automatically cancel valid commissions earned before the effective termination date.

12.5. Any continuing entitlement to commissions arising from later customer payments or renewals will be governed by the applicable commission schedule.

12.6. Outstanding payment obligations and disputes will be reviewed and resolved under the agreed terms.

12.7. Aggregators must cease unauthorized use of Health ID branding and confidential information following termination.

### 13. Agreement Updates

Health ID may update this Agreement to reflect operational, commercial, legal, or regulatory changes.

Material changes will be communicated to affected aggregators.

Where renewed acceptance is required, aggregators must review and accept the updated version before continuing affected activities.

Updates will not retroactively eliminate valid accrued commission entitlements.

### 14. Dispute Resolution

The parties agree to first attempt to resolve disputes through good-faith discussions.

An aggregator may submit a written complaint regarding commission calculations, customer attribution, team assignments, payments, or account restrictions.

Health ID will acknowledge and review complaints within reasonable periods specified in its published dispute procedure.

If a dispute cannot be resolved internally, the parties may pursue mediation or other remedies available under applicable Nigerian law.

### 15. Governing Law

This Agreement shall be governed by the laws of the Federal Republic of Nigeria.

The parties' rights to pursue lawful remedies are preserved.

### 16. Electronic Acceptance

By selecting **"I Agree and Continue,"** the Aggregator confirms that they:

- Have been provided with the complete Agreement.
- Have had an opportunity to read and understand its terms.
- Accept the responsibilities applicable to their assigned role.
- Understand that commission eligibility is governed by the applicable commission schedule.
- Agree to participate in the Health ID aggregator network under these terms.

The platform will record the agreement version, accepting user, date, and time of acceptance.

**Aggregator Name:** [Automatically populated]

**Aggregator Role:** [Automatically populated]

**Invited By:** [Health ID or Master Aggregator]

**Agreement Version:** [Version]

**Acceptance Date:** [Automatically recorded]

**Acceptance Status:** Accepted / Not Accepted
$AGREEMENT$);

create table public.agreement_acceptances (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  aggregator_id uuid references public.aggregators(id) on delete set null,
  agreement_version text not null references public.agreement_versions(version),
  accepted_at timestamptz not null default now(),
  role_at_acceptance text not null check(role_at_acceptance in ('admin','master','field')),
  invited_by uuid references public.profiles(id) on delete set null,
  unique(profile_id, agreement_version)
);
create index agreement_acceptances_profile_idx on public.agreement_acceptances(profile_id);
create index agreement_acceptances_version_idx on public.agreement_acceptances(agreement_version);

alter table public.agreement_versions enable row level security;
alter table public.agreement_acceptances enable row level security;
revoke all on public.agreement_versions from anon, authenticated;
revoke all on public.agreement_acceptances from anon, authenticated;
grant select on public.agreement_versions to authenticated;
grant select on public.agreement_acceptances to authenticated;
grant select, insert on public.agreement_versions to service_role;
grant select, insert, update, delete on public.agreement_acceptances to service_role;

create policy agreement_versions_read on public.agreement_versions for select to authenticated using(true);
create policy agreement_acceptances_read on public.agreement_acceptances for select to authenticated using(
  profile_id = public.current_profile()
  or public.is_admin()
  or exists(select 1 from public.aggregators a where a.profile_id = agreement_acceptances.profile_id and public.can_access_aggregator(a.id))
);

create function public.has_accepted_current_agreement() returns boolean language sql stable security definer set search_path='' as $$
  select public.is_admin() or exists(
    select 1 from public.agreement_acceptances a
    where a.profile_id = public.current_profile()
    and a.agreement_version = (select version from public.agreement_versions where is_active order by version desc limit 1)
  )
$$;

create function public.accept_agreement(p_version text) returns uuid language plpgsql security definer set search_path='' as $$
declare
  v_profile uuid := public.current_profile();
  v_agg uuid := public.own_aggregator();
  v_role text;
  v_invited_by uuid;
  nid uuid;
begin
  if v_profile is null then
    raise exception 'Not authenticated' using errcode='42501';
  end if;
  p_version := trim(coalesce(p_version, ''));
  if p_version = '' then
    raise exception 'Agreement version required';
  end if;
  if not exists(select 1 from public.agreement_versions where version = p_version and is_active) then
    raise exception 'Unknown or inactive agreement version';
  end if;
  if exists(select 1 from public.agreement_acceptances where profile_id = v_profile and agreement_version = p_version) then
    raise exception 'Agreement already accepted';
  end if;
  select role into v_role from public.profiles where id = v_profile;
  if v_agg is not null then
    select a2.profile_id into v_invited_by
    from public.aggregators a1
    left join public.aggregators a2 on a2.id = a1.parent_aggregator_id
    where a1.id = v_agg;
  else
    v_invited_by := null;
  end if;
  insert into public.agreement_acceptances(profile_id, aggregator_id, agreement_version, accepted_by, role_at_acceptance, invited_by)
  values (v_profile, v_agg, p_version, v_profile, v_role, v_invited_by)
  returning id into nid;
  return nid;
end $$;

-- Keep internal helpers and RPC grants consistent with 0002_operations pattern:
-- revoke then grant only the public API.
do $$ declare fn record; begin
  for fn in select p.oid::regprocedure signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname in ('has_accepted_current_agreement','accept_agreement') loop
    execute format('revoke execute on function %s from public, anon, authenticated', fn.signature);
  end loop;
end $$;
grant execute on function public.has_accepted_current_agreement() to authenticated;
grant execute on function public.accept_agreement(text) to authenticated;

-- Close default privileges on new tables' future sequences/functions if needed: no-op, explicit grants above are sufficient.
