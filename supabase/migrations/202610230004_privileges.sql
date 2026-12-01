-- Explicit service-role access for the invitation function; never ship this key to the browser.
grant select,update on public.profiles to service_role;
grant select on public.aggregators to service_role;
