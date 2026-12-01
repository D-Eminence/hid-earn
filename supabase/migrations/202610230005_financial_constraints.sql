-- PostgreSQL numeric supports NaN; reject it explicitly for every financial input.
alter table public.services add constraint service_value_finite check(default_commission_value <> 'NaN'::numeric);
alter table public.commission_rules add constraint rule_value_finite check(commission_value <> 'NaN'::numeric);
alter table public.transactions add constraint transaction_amount_finite check(amount <> 'NaN'::numeric);
alter table public.commissions add constraint commission_finite check(commission_amount <> 'NaN'::numeric and commission_rate <> 'NaN'::numeric);
alter table public.commission_adjustments add constraint adjustment_finite check(amount <> 'NaN'::numeric);
alter table public.payments add constraint payment_finite check(amount <> 'NaN'::numeric);
alter table public.payment_allocations add constraint allocation_finite check(amount <> 'NaN'::numeric);
