-- All money is NGN; numeric values are rounded to kobo at ledger entry.
create table public.profiles (
 id uuid primary key default gen_random_uuid(), auth_user_id uuid unique references auth.users(id),
 full_name text not null check(length(trim(full_name))>0), email text not null unique,
 phone text not null default '', role text not null check(role in ('admin','master','field')),
 status text not null default 'active' check(status in ('active','inactive')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.aggregators (
 id uuid primary key default gen_random_uuid(), profile_id uuid not null unique references public.profiles,
 aggregator_type text not null check(aggregator_type in ('master','field')),
 parent_aggregator_id uuid references public.aggregators, state text not null default '', city text not null default '',
 address text not null default '', status text not null default 'active' check(status in ('active','inactive')),
 joined_at date not null default current_date, notes text not null default '',
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check(parent_aggregator_id is null or (aggregator_type='field' and parent_aggregator_id<>id))
);
create index on public.aggregators(parent_aggregator_id);
create table public.facility_categories (
 id uuid primary key default gen_random_uuid(), name text not null unique check(length(trim(name))>0),
 status text not null default 'active' check(status in ('active','inactive')), created_at timestamptz not null default now()
);
create table public.services (
 id uuid primary key default gen_random_uuid(), name text not null unique check(length(trim(name))>0), description text not null default '',
 commission_type text check(commission_type in ('percentage','fixed')), default_commission_value numeric(14,2),
 status text not null default 'active' check(status in ('active','inactive')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check((commission_type is null and default_commission_value is null) or (commission_type is not null and default_commission_value is not null and default_commission_value >=0 and (commission_type <> 'percentage' or default_commission_value<=100)))
);
create table public.facilities (
 id uuid primary key default gen_random_uuid(), name text not null check(length(trim(name))>0), category_id uuid not null references public.facility_categories,
 contact_person text not null default '', email text not null default '', phone text not null default '',
 state text not null default '', city text not null default '', address text not null default '',
 aggregator_id uuid not null references public.aggregators,
 onboarding_status text not null default 'New' check(onboarding_status in ('New','Contacted','In Progress','Onboarded','Not Interested')),
 notes text not null default '', registered_at date not null default current_date,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on public.facilities(aggregator_id);
create index on public.facilities(registered_at);
create index on public.facilities(lower(regexp_replace(name,'[^[:alnum:]]','','g')));
create table public.facility_services (
 id uuid primary key default gen_random_uuid(), facility_id uuid not null references public.facilities on delete cascade,
 service_id uuid not null references public.services, created_at timestamptz not null default now(), unique(facility_id,service_id)
);
create table public.commission_rules (
 id uuid primary key default gen_random_uuid(), aggregator_id uuid not null references public.aggregators,
 service_id uuid not null references public.services, commission_type text not null check(commission_type in ('percentage','fixed')),
 commission_value numeric(14,2) not null check(commission_value>=0), rule_scope text not null check(rule_scope in ('direct','override')),
 effective_from date not null default current_date, status text not null default 'active' check(status in ('active','inactive')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check(commission_type<>'percentage' or commission_value<=100), unique(aggregator_id,service_id,rule_scope,effective_from)
);
create table public.transactions (
 id uuid primary key default gen_random_uuid(), facility_id uuid not null references public.facilities,
 service_id uuid not null references public.services, aggregator_id uuid not null references public.aggregators,
 description text not null check(length(trim(description))>0), amount numeric(14,2) not null check(amount>0),
 currency text not null default 'NGN' check(currency='NGN'), transaction_date date not null,
 reference text, notes text not null default '', created_by uuid not null references public.profiles,
 request_id uuid not null unique, created_at timestamptz not null default now()
);
create unique index transaction_reference on public.transactions(reference) where reference is not null;
create table public.commissions (
 id uuid primary key default gen_random_uuid(), transaction_id uuid not null references public.transactions,
 aggregator_id uuid not null references public.aggregators, earning_kind text not null check(earning_kind in ('direct','override')),
 commission_type text not null check(commission_type in ('percentage','fixed')),
 commission_rate numeric(14,2) not null check(commission_rate>=0), commission_amount numeric(14,2) not null check(commission_amount>=0),
 created_at timestamptz not null default now(), unique(transaction_id,aggregator_id,earning_kind)
);
create index on public.commissions(aggregator_id);
create table public.commission_adjustments (
 id uuid primary key default gen_random_uuid(), commission_id uuid not null references public.commissions,
 amount numeric(14,2) not null check(amount<>0), reason text not null check(length(trim(reason))>=5),
 recorded_by uuid not null references public.profiles, request_id uuid not null unique, created_at timestamptz not null default now()
);
create table public.payments (
 id uuid primary key default gen_random_uuid(), aggregator_id uuid not null references public.aggregators,
 amount numeric(14,2) not null check(amount>0), payment_date date not null, payment_method text not null,
 reference text, notes text not null default '', recorded_by uuid not null references public.profiles,
 request_id uuid not null unique, created_at timestamptz not null default now()
);
create unique index payment_reference on public.payments(reference) where reference is not null;
create index on public.payments(aggregator_id);
create table public.payment_allocations (
 id uuid primary key default gen_random_uuid(), payment_id uuid not null references public.payments,
 commission_id uuid not null references public.commissions, amount numeric(14,2) not null check(amount>0),
 created_at timestamptz not null default now(), unique(payment_id,commission_id)
);
create index on public.payment_allocations(commission_id);
create table public.activity_logs (
 id uuid primary key default gen_random_uuid(), actor_id uuid references public.profiles,
 action text not null, entity_type text not null, entity_id uuid not null, aggregator_id uuid references public.aggregators,
 description text not null, created_at timestamptz not null default now()
);
create table public.app_settings (id boolean primary key default true check(id), organization_name text not null default 'Health ID', support_email text not null default '', currency text not null default 'NGN' check(currency='NGN'));
insert into public.app_settings(id) values(true);

create function public.current_profile() returns uuid language sql stable security definer set search_path='' as $$
 select p.id from public.profiles p where p.auth_user_id=auth.uid() and p.status='active'
 and (p.role='admin' or exists(select 1 from public.aggregators a where a.profile_id=p.id and a.status='active'))
$$;
create function public.is_admin() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles where id=public.current_profile() and role='admin')
$$;
create function public.own_aggregator() returns uuid language sql stable security definer set search_path='' as $$
 select id from public.aggregators where profile_id=public.current_profile()
$$;
create function public.can_access_aggregator(target uuid) returns boolean language sql stable security definer set search_path='' as $$
 select public.is_admin() or exists(select 1 from public.aggregators where id=target and (id=public.own_aggregator() or parent_aggregator_id=public.own_aggregator()))
$$;
create function public.can_view_finance(target uuid) returns boolean language sql stable security definer set search_path='' as $$
 select public.is_admin() or target=public.own_aggregator()
$$;
create function public.require_admin() returns void language plpgsql security definer set search_path='' as $$
 begin if not public.is_admin() then raise exception 'Administrator access required' using errcode='42501'; end if; end $$;

-- Authenticated users have read-only table grants. Every mutation passes through a scoped RPC.
do $$ declare t text; begin
 foreach t in array array['profiles','aggregators','facility_categories','services','facilities','facility_services','commission_rules','transactions','commissions','commission_adjustments','payments','payment_allocations','activity_logs','app_settings'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from anon, authenticated',t);
 execute format('grant select on public.%I to authenticated',t);
 end loop; end $$;
create policy profiles_read on public.profiles for select to authenticated using
 (id=public.current_profile() or public.is_admin() or exists(select 1 from public.aggregators a where a.profile_id=profiles.id and public.can_access_aggregator(a.id)));
create policy aggregators_read on public.aggregators for select to authenticated using(public.can_access_aggregator(id));
create policy categories_read on public.facility_categories for select to authenticated using(public.current_profile() is not null);
create policy services_read on public.services for select to authenticated using(public.current_profile() is not null);
create policy facilities_read on public.facilities for select to authenticated using(public.can_access_aggregator(aggregator_id));
create policy facility_services_read on public.facility_services for select to authenticated using(exists(select 1 from public.facilities f where f.id=facility_id));
create policy rules_read on public.commission_rules for select to authenticated using(public.can_view_finance(aggregator_id));
create policy transactions_read on public.transactions for select to authenticated using(public.can_access_aggregator(aggregator_id) or exists(select 1 from public.commissions c where c.transaction_id=transactions.id and c.aggregator_id=public.own_aggregator()));
create policy commissions_read on public.commissions for select to authenticated using(public.can_view_finance(aggregator_id));
create policy adjustments_read on public.commission_adjustments for select to authenticated using(exists(select 1 from public.commissions c where c.id=commission_id));
create policy payments_read on public.payments for select to authenticated using(public.can_view_finance(aggregator_id));
create policy allocations_read on public.payment_allocations for select to authenticated using(exists(select 1 from public.payments p where p.id=payment_id));
create policy activity_read on public.activity_logs for select to authenticated using(public.is_admin() or public.can_access_aggregator(aggregator_id));
create policy settings_read on public.app_settings for select to authenticated using(public.is_admin());

create function public.audit_event() returns trigger language plpgsql security definer set search_path='' as $$
 declare aid uuid; begin
 if tg_table_name='aggregators' then aid:=new.id;
 elsif tg_table_name in ('facilities','transactions','commissions','payments') then aid:=new.aggregator_id; end if;
 insert into public.activity_logs(actor_id,action,entity_type,entity_id,aggregator_id,description)
 values(public.current_profile(),lower(tg_op),tg_table_name,new.id,aid,
 case when tg_table_name='facilities' then coalesce(to_jsonb(new)->>'name','Facility') || ' · ' || (to_jsonb(new)->>'onboarding_status')
 else initcap(replace(tg_table_name,'_',' ')) || ' ' || lower(tg_op) end);
 return new; end $$;
do $$ declare t text; begin foreach t in array array['aggregators','facilities','services','commission_rules','transactions','commissions','payments','commission_adjustments'] loop
 execute format('create trigger audit after insert or update on public.%I for each row execute function public.audit_event()',t);
 end loop; end $$;

create function public.check_hierarchy() returns trigger language plpgsql set search_path='' as $$
 begin
 if new.aggregator_type<>(select role from public.profiles where id=new.profile_id) then raise exception 'Profile and aggregator roles must match'; end if;
 if new.parent_aggregator_id is not null and not exists(select 1 from public.aggregators where id=new.parent_aggregator_id and aggregator_type='master' and status='active') then raise exception 'Manager must be an active master aggregator'; end if;
 return new; end $$;
create trigger hierarchy before insert or update on public.aggregators for each row execute function public.check_hierarchy();
