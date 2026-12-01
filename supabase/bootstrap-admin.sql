-- Run in the trusted Supabase SQL editor AFTER creating the Auth user.
-- Replace this placeholder with the exact administrator email.
do $$
declare target_email text := 'REPLACE_WITH_ADMIN_EMAIL'; target_id uuid;
begin
 select id into target_id from auth.users where lower(email)=lower(target_email);
 if target_id is null then raise exception 'Create the Auth user first and replace the email placeholder'; end if;
 if exists(select 1 from public.profiles where auth_user_id=target_id or lower(email)=lower(target_email)) then
  raise exception 'A profile already exists; review it manually instead of promoting an existing aggregator';
 end if;
 insert into public.profiles(auth_user_id,full_name,email,role,status)
 values(target_id,'Health ID Administrator',lower(target_email),'admin','active');
end $$;
