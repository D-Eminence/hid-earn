create function public.save_profile(p_id uuid,p_data jsonb) returns void language plpgsql security definer set search_path='' as $$
 begin
 if not coalesce(public.is_admin() or p_id=public.current_profile() or exists(select 1 from public.aggregators where profile_id=p_id and parent_aggregator_id=public.own_aggregator()),false) then raise exception 'Access denied'; end if;
 update public.profiles set full_name=trim(p_data->>'full_name'),phone=coalesce(p_data->>'phone',''),updated_at=now() where id=p_id;
 end $$;

create function public.save_aggregator(p_id uuid,p_data jsonb) returns uuid language plpgsql security definer set search_path='' as $$
 declare a public.aggregators; pid uuid; typ text; parent uuid; begin
 perform pg_advisory_xact_lock(42001);
 if p_id is null then
 typ:=p_data->>'aggregator_type'; parent:=nullif(p_data->>'parent_aggregator_id','')::uuid;
 if not public.is_admin() then
 if not exists(select 1 from public.aggregators where id=public.own_aggregator() and aggregator_type='master') then raise exception 'Only administrators and masters may invite agents'; end if;
 typ:='field'; parent:=public.own_aggregator();
 end if;
 if typ not in ('master','field') then raise exception 'Invalid aggregator type'; end if;
 insert into public.profiles(full_name,email,phone,role) values(trim(p_data->>'full_name'),lower(trim(p_data->>'email')),coalesce(p_data->>'phone',''),typ) returning id into pid;
 insert into public.aggregators(profile_id,aggregator_type,parent_aggregator_id,state,city,address,notes)
 values(pid,typ,parent,coalesce(p_data->>'state',''),coalesce(p_data->>'city',''),coalesce(p_data->>'address',''),coalesce(p_data->>'notes','')) returning id into p_id;
 else
 select * into a from public.aggregators where id=p_id;
 if not found or not public.can_access_aggregator(p_id) then raise exception 'Access denied'; end if;
 perform public.save_profile(a.profile_id,p_data);
 update public.aggregators set state=coalesce(p_data->>'state',''),city=coalesce(p_data->>'city',''),address=coalesce(p_data->>'address',''),
 notes=case when public.is_admin() then coalesce(p_data->>'notes','') else notes end,
 parent_aggregator_id=case when public.is_admin() then nullif(p_data->>'parent_aggregator_id','')::uuid else parent_aggregator_id end,
 status=case when public.is_admin() then coalesce(p_data->>'status',status) else status end,updated_at=now() where id=p_id;
 end if; perform public.validate_rates(); return p_id; end $$;

-- Duplicate checks run with database visibility across networks, but do not disclose the other network.
create function public.save_facility(p_id uuid,p_data jsonb,p_services uuid[],p_duplicate_reason text default null) returns uuid language plpgsql security definer set search_path='' as $$
 declare aid uuid; old public.facilities; duplicate_found boolean; begin
 perform pg_advisory_xact_lock(42002);
 aid:=nullif(p_data->>'aggregator_id','')::uuid;
 if (p_data->>'registered_at')::date>current_date then raise exception 'Registration date cannot be in the future'; end if;
 if p_id is not null then
 select * into old from public.facilities where id=p_id;
 if not found or not public.can_access_aggregator(old.aggregator_id) then raise exception 'Access denied'; end if;
 if not public.is_admin() then aid:=old.aggregator_id; end if;
 end if;
 if aid is null then aid:=public.own_aggregator(); end if;
 if not public.can_access_aggregator(aid) or not exists(select 1 from public.aggregators where id=aid and status='active') then raise exception 'Choose an authorized active aggregator'; end if;
 if not exists(select 1 from public.facility_categories where id=(p_data->>'category_id')::uuid and (status='active' or id=old.category_id)) then raise exception 'Choose an active category'; end if;
 if exists(select 1 from unnest(p_services) s where not exists(select 1 from public.services where id=s and status='active')) then raise exception 'Choose active services'; end if;
 select exists(select 1 from public.facilities f where f.id<>coalesce(p_id,'00000000-0000-0000-0000-000000000000'::uuid)
 and lower(regexp_replace(f.name,'[^[:alnum:]]','','g'))=lower(regexp_replace(p_data->>'name','[^[:alnum:]]','','g'))
 and ((length(regexp_replace(coalesce(p_data->>'phone',''),'[^0-9]','','g'))>0 and regexp_replace(f.phone,'[^0-9]','','g')=regexp_replace(p_data->>'phone','[^0-9]','','g'))
 or (length(trim(coalesce(p_data->>'email','')))>0 and lower(trim(f.email))=lower(trim(p_data->>'email'))))) into duplicate_found;
 if duplicate_found and not (public.is_admin() and length(trim(coalesce(p_duplicate_reason,'')))>=10) then raise exception 'POTENTIAL_DUPLICATE: A matching facility exists. Ask an administrator to review it before saving.'; end if;
 if p_id is null then
 insert into public.facilities(name,category_id,aggregator_id) values(trim(p_data->>'name'),(p_data->>'category_id')::uuid,aid) returning id into p_id;
 end if;
 update public.facilities set name=trim(p_data->>'name'),category_id=(p_data->>'category_id')::uuid,aggregator_id=aid,
 contact_person=coalesce(p_data->>'contact_person',''),email=lower(trim(coalesce(p_data->>'email',''))),phone=coalesce(p_data->>'phone',''),
 state=coalesce(p_data->>'state',''),city=coalesce(p_data->>'city',''),address=coalesce(p_data->>'address',''),
 onboarding_status=coalesce(p_data->>'onboarding_status','New'),registered_at=coalesce((p_data->>'registered_at')::date,current_date),notes=coalesce(p_data->>'notes',''),updated_at=now() where id=p_id;
 delete from public.facility_services where facility_id=p_id;
 insert into public.facility_services(facility_id,service_id) select p_id,unnest(p_services) on conflict do nothing;
 if duplicate_found then insert into public.activity_logs(actor_id,action,entity_type,entity_id,aggregator_id,description) values(public.current_profile(),'duplicate_review','facilities',p_id,aid,p_duplicate_reason); end if;
 return p_id; end $$;

-- Internal rate resolver. Overrides have no service-default fallback.
create function public.resolve_rate(p_aggregator uuid,p_service uuid,p_date date,p_scope text)
 returns table(commission_type text,commission_value numeric) language sql stable security definer set search_path='' as $$
 with rule as (select r.commission_type,r.commission_value from public.commission_rules r where r.aggregator_id=p_aggregator and r.service_id=p_service and r.rule_scope=p_scope and r.status='active' and r.effective_from<=p_date order by r.effective_from desc limit 1)
 select * from rule union all select s.commission_type,s.default_commission_value from public.services s where s.id=p_service and p_scope='direct' and s.commission_type is not null and not exists(select 1 from rule)
$$;
create function public.validate_rates() returns void language plpgsql security definer set search_path='' as $$
 begin
 if exists(select 1 from public.aggregators a cross join public.services s
 cross join (select current_date d union select effective_from from public.commission_rules) dates
 cross join lateral public.resolve_rate(a.id,s.id,dates.d,'direct') dr
 cross join lateral public.resolve_rate(a.parent_aggregator_id,s.id,dates.d,'override') ov
 where dr.commission_type='percentage' and ov.commission_type='percentage' and dr.commission_value+ov.commission_value>100)
 then raise exception 'Direct and master percentage rates cannot total more than 100%%'; end if;
 end $$;

create function public.save_configuration(p_table text,p_id uuid,p_data jsonb) returns uuid language plpgsql security definer set search_path='' as $$
 begin
 perform public.require_admin(); perform pg_advisory_xact_lock(42001);
 if p_table='services' then
 if p_id is null then insert into public.services(name) values(trim(p_data->>'name')) returning id into p_id; end if;
 update public.services set name=trim(p_data->>'name'),description=coalesce(p_data->>'description',''),
 commission_type=nullif(p_data->>'commission_type',''),default_commission_value=nullif(p_data->>'default_commission_value','')::numeric,
 status=p_data->>'status',updated_at=now() where id=p_id;
 elsif p_table='facility_categories' then
 if p_id is null then insert into public.facility_categories(name) values(trim(p_data->>'name')) returning id into p_id; end if;
 update public.facility_categories set name=trim(p_data->>'name'),status=p_data->>'status' where id=p_id;
 elsif p_table='commission_rules' then
 if p_data->>'rule_scope'='override' and not exists(select 1 from public.aggregators where id=(p_data->>'aggregator_id')::uuid and aggregator_type='master') then raise exception 'Overrides require a master aggregator'; end if;
 if p_id is null then
 insert into public.commission_rules(aggregator_id,service_id,commission_type,commission_value,rule_scope,effective_from,status)
 values((p_data->>'aggregator_id')::uuid,(p_data->>'service_id')::uuid,p_data->>'commission_type',(p_data->>'commission_value')::numeric,p_data->>'rule_scope',(p_data->>'effective_from')::date,p_data->>'status') returning id into p_id;
 else update public.commission_rules set commission_type=p_data->>'commission_type',commission_value=(p_data->>'commission_value')::numeric,
 effective_from=(p_data->>'effective_from')::date,status=p_data->>'status' where id=p_id; end if;
 else raise exception 'Unsupported configuration'; end if;
 perform public.validate_rates(); return p_id; end $$;

create function public.preview_commissions(p_aggregator uuid,p_service uuid,p_amount numeric,p_date date)
 returns table(aggregator_id uuid,earning_kind text,commission_type text,commission_rate numeric,commission_amount numeric)
 language plpgsql stable security definer set search_path='' as $$
 declare dr record; ov record; parent uuid; total numeric:=0; begin
 perform public.require_admin();
 if p_amount is null or p_amount<=0 or p_amount<>round(p_amount,2) or p_date is null or p_date>current_date then raise exception 'Enter a positive amount with at most two decimals and a non-future date'; end if;
 select parent_aggregator_id into parent from public.aggregators where id=p_aggregator and status='active';
 if not found then raise exception 'Aggregator must be active'; end if;
 select * into dr from public.resolve_rate(p_aggregator,p_service,p_date,'direct');
 if not found then raise exception 'No commission configured for this service and aggregator'; end if;
 select * into ov from public.resolve_rate(parent,p_service,p_date,'override');
 aggregator_id:=p_aggregator;earning_kind:='direct';commission_type:=dr.commission_type;commission_rate:=dr.commission_value;
 commission_amount:=round(case when dr.commission_type='percentage' then p_amount*dr.commission_value/100 else dr.commission_value end,2);total:=commission_amount; return next;
 if ov.commission_type is not null then
 if not exists(select 1 from public.aggregators where id=parent and status='active') then raise exception 'Master is inactive; review commission configuration'; end if;
 aggregator_id:=parent;earning_kind:='override';commission_type:=ov.commission_type;commission_rate:=ov.commission_value;
 commission_amount:=round(case when ov.commission_type='percentage' then p_amount*ov.commission_value/100 else ov.commission_value end,2);total:=total+commission_amount;return next;
 end if;
 if total>p_amount then raise exception 'Total commissions cannot exceed the transaction amount'; end if;
 end $$;

create function public.record_transaction(p_data jsonb,p_request_id uuid,p_expected jsonb default null) returns uuid language plpgsql security definer set search_path='' as $$
 declare tid uuid; f public.facilities; r record; begin
 perform public.require_admin(); perform pg_advisory_xact_lock(42001);
 select id into tid from public.transactions where request_id=p_request_id; if found then return tid; end if;
 select * into f from public.facilities where id=(p_data->>'facility_id')::uuid;
 if not found or f.aggregator_id<>(p_data->>'aggregator_id')::uuid then raise exception 'Transaction attribution must match the facility'; end if;
 if not exists(select 1 from public.facility_services fs join public.services s on s.id=fs.service_id where fs.facility_id=f.id and fs.service_id=(p_data->>'service_id')::uuid and s.status='active') then raise exception 'Select an active service associated with this facility'; end if;
 if p_expected is not null and p_expected is distinct from (select jsonb_agg(to_jsonb(x) order by x.earning_kind) from public.preview_commissions(f.aggregator_id,(p_data->>'service_id')::uuid,(p_data->>'amount')::numeric,(p_data->>'transaction_date')::date) x) then raise exception 'Commission rates changed since preview. Review a fresh preview before confirming.'; end if;
 insert into public.transactions(facility_id,service_id,aggregator_id,description,amount,transaction_date,reference,notes,created_by,request_id)
 values(f.id,(p_data->>'service_id')::uuid,f.aggregator_id,p_data->>'description',(p_data->>'amount')::numeric,(p_data->>'transaction_date')::date,nullif(trim(p_data->>'reference'),''),coalesce(p_data->>'notes',''),public.current_profile(),p_request_id) returning id into tid;
 for r in select * from public.preview_commissions(f.aggregator_id,(p_data->>'service_id')::uuid,(p_data->>'amount')::numeric,(p_data->>'transaction_date')::date) loop
 insert into public.commissions(transaction_id,aggregator_id,earning_kind,commission_type,commission_rate,commission_amount) values(tid,r.aggregator_id,r.earning_kind,r.commission_type,r.commission_rate,r.commission_amount);
 end loop; return tid; end $$;

create function public.commission_outstanding(cid uuid) returns numeric language sql stable security definer set search_path='' as $$
 select c.commission_amount+coalesce((select sum(amount) from public.commission_adjustments where commission_id=cid),0)-coalesce((select sum(amount) from public.payment_allocations where commission_id=cid),0) from public.commissions c where id=cid
$$;
create function public.record_payment(p_data jsonb,p_request_id uuid,p_entries uuid[] default null) returns uuid language plpgsql security definer set search_path='' as $$
 declare pid uuid; aid uuid:=(p_data->>'aggregator_id')::uuid; amount numeric:=(p_data->>'amount')::numeric; remain numeric; outstanding numeric; c record; part numeric; begin
 perform public.require_admin(); perform pg_advisory_xact_lock(42001);
 select id into pid from public.payments where request_id=p_request_id; if found then return pid; end if;
 if amount is null or amount<=0 or amount<>round(amount,2) then raise exception 'Payment must be positive with at most two decimals'; end if;
 if (p_data->>'payment_date')::date>current_date then raise exception 'Payment date cannot be in the future'; end if;
 if p_entries is not null and exists(select 1 from unnest(p_entries) e where not exists(select 1 from public.commissions where id=e and aggregator_id=aid)) then raise exception 'Selected commissions must belong to this aggregator'; end if;
 select coalesce(sum(public.commission_outstanding(id)),0) into outstanding from public.commissions where aggregator_id=aid and (p_entries is null or id=any(p_entries));
 if amount>outstanding then raise exception 'Payment exceeds the outstanding balance of eligible commissions'; end if;
 insert into public.payments(aggregator_id,amount,payment_date,payment_method,reference,notes,recorded_by,request_id)
 values(aid,amount,(p_data->>'payment_date')::date,p_data->>'payment_method',nullif(trim(p_data->>'reference'),''),coalesce(p_data->>'notes',''),public.current_profile(),p_request_id) returning id into pid;
 remain:=amount;
 for c in select id from public.commissions where aggregator_id=aid and (p_entries is null or id=any(p_entries)) order by created_at,id loop
 part:=least(remain,public.commission_outstanding(c.id));
 if part>0 then insert into public.payment_allocations(payment_id,commission_id,amount) values(pid,c.id,part); remain:=remain-part; end if;
 exit when remain=0;
 end loop;
 if remain<>0 then raise exception 'Payment allocation failed'; end if; return pid; end $$;

create function public.adjust_commission(p_id uuid,p_amount numeric,p_reason text,p_request_id uuid) returns void language plpgsql security definer set search_path='' as $$
 begin
 perform public.require_admin(); perform pg_advisory_xact_lock(42001);
 if exists(select 1 from public.commission_adjustments where request_id=p_request_id) then return; end if;
 if p_amount is null or p_amount<>round(p_amount,2) then raise exception 'Use at most two decimal places'; end if;
 if public.commission_outstanding(p_id)+p_amount<0 then raise exception 'Adjustment cannot reduce earnings below payments already allocated'; end if;
 insert into public.commission_adjustments(commission_id,amount,reason,recorded_by,request_id) values(p_id,p_amount,p_reason,public.current_profile(),p_request_id);
 end $$;

-- Masters receive team totals, never their agents' private payment details.
create function public.team_performance() returns table(aggregator_id uuid,facilities bigint,onboarded bigint,total_earned numeric,total_paid numeric) language sql stable security definer set search_path='' as $$
 select a.id,(select count(*) from public.facilities where aggregator_id=a.id),(select count(*) from public.facilities where aggregator_id=a.id and onboarding_status='Onboarded'),
 coalesce((select sum(c.commission_amount+coalesce((select sum(amount) from public.commission_adjustments where commission_id=c.id),0)) from public.commissions c where c.aggregator_id=a.id),0),
 case when public.can_view_finance(a.id) then coalesce((select sum(amount) from public.payments where aggregator_id=a.id),0) else null end
 from public.aggregators a where public.can_access_aggregator(a.id)
$$;
create function public.save_settings(p_name text,p_email text) returns void language plpgsql security definer set search_path='' as $$
 begin perform public.require_admin(); update public.app_settings set organization_name=p_name,support_email=p_email where id=true; end $$;

-- Close default function execution privileges, then expose only public API functions.
do $$ declare fn record; begin
 for fn in select p.oid::regprocedure signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and p.proname=any(array['current_profile','is_admin','own_aggregator','can_access_aggregator','can_view_finance','require_admin','audit_event','check_hierarchy','save_profile','save_aggregator','save_facility','resolve_rate','validate_rates','save_configuration','preview_commissions','record_transaction','commission_outstanding','record_payment','adjust_commission','team_performance','save_settings']) loop
 execute format('revoke execute on function %s from public,anon,authenticated',fn.signature);
 end loop; end $$;
grant execute on function public.current_profile(),public.is_admin(),public.own_aggregator(),public.can_access_aggregator(uuid),public.can_view_finance(uuid),public.save_profile(uuid,jsonb),public.save_aggregator(uuid,jsonb),public.save_facility(uuid,jsonb,uuid[],text),public.save_configuration(text,uuid,jsonb),public.preview_commissions(uuid,uuid,numeric,date),public.record_transaction(jsonb,uuid,jsonb),public.record_payment(jsonb,uuid,uuid[]),public.adjust_commission(uuid,numeric,text,uuid),public.team_performance(),public.save_settings(text,text) to authenticated;
