import { createClient } from '@supabase/supabase-js';
import { useQuery } from '@tanstack/react-query';
import type { Snapshot, Row } from './types';
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const configured = Boolean(url && key);
export const supabase = configured
  ? createClient(url, key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  : null;
export function client() {
  if (!supabase) throw new Error('Supabase connection is not configured.');
  return supabase;
}
export async function rpc(name: string, args: Record<string, unknown> = {}) {
  const { data, error } = await client().rpc(name, args);
  if (error) throw new Error(error.message);
  return data;
}
async function all(table: string) {
  const rows: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await client()
      .from(table)
      .select('*')
      .order('id')
      .range(from, from + 999);
    if (error) throw new Error(`${table}: ${error.message}`);
    rows.push(...data);
    if (data.length < 1000) break;
  }
  return rows;
}
export function useSnapshot(userId: string) {
  return useQuery({
    queryKey: ['workspace', userId],
    queryFn: async () => {
      const tables = [
        'profiles',
        'aggregators',
        'facilities',
        'facility_categories',
        'services',
        'facility_services',
        'commission_rules',
        'transactions',
        'commissions',
        'commission_adjustments',
        'payments',
        'payment_allocations',
        'activity_logs',
        'app_settings',
      ];
      const agreementTables = ['agreement_versions', 'agreement_acceptances'];
      const result = await Promise.all(tables.map(all));
      const agreementResult = await Promise.all(
        agreementTables.map(async (t) => {
          try {
            return await all(t);
          } catch {
            return [];
          }
        }),
      );
      return {
        ...Object.fromEntries(tables.map((t, i) => [t, result[i]])),
        ...Object.fromEntries(agreementTables.map((t, i) => [t, agreementResult[i]])),
        performance: await rpc('team_performance'),
      } as Snapshot;
    },
    staleTime: 15000,
    refetchOnWindowFocus: true,
  });
}
export async function invite(id: string) {
  const { data, error } = await client().functions.invoke('invite-aggregator', {
    body: { aggregator_id: id },
  });
  if (error) {
    let message = error.message;
    try {
      const body = (await error.context?.json?.()) as { error?: string; message?: string } | undefined;
      message = body?.error || body?.message || message;
    } catch {}
    const raw = `${error.message} ${message}`.toLowerCase();
    const isNotDeployed =
      raw.includes('not_found') ||
      raw.includes('not found') ||
      raw.includes('failed to send a request to the edge function') ||
      (error as { status?: number })?.status === 404;
    if (isNotDeployed) {
      throw new Error(
        'Invitation service not deployed yet — account saved. ' +
          'Edge Functions (invite-aggregator, send-otp, notify-agreement, send-password-reset) are in the repo but not live on Supabase (hosted returns 404). ' +
          'Deploy them with a Supabase Personal Access Token (sbp_…): `SUPABASE_ACCESS_TOKEN=sbp_… npx supabase link --project-ref vkrvnwaaxvgxkheuhztw && npx supabase functions deploy invite-aggregator --no-verify-jwt` (+ the other 3) and `npx supabase secrets set BREVO_API_KEY=…`. ' +
          'Until then the direct generateLink+Brevo path works (your last 2 masters were already invited at 201) and you can retry from the aggregator profile once live.',
      );
    }
    throw new Error(message);
  }
  if ((data as { error?: string })?.error) throw new Error((data as { error: string }).error);
  return data;
}
