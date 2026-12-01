export type Role = 'admin' | 'master' | 'field';
export type Row = { id: string; [key: string]: any };
export interface Profile extends Row {
  auth_user_id: string | null;
  full_name: string;
  email: string;
  phone: string;
  role: Role;
  status: string;
}
export interface Snapshot {
  profiles: Profile[];
  aggregators: Row[];
  facilities: Row[];
  facility_categories: Row[];
  services: Row[];
  facility_services: Row[];
  commission_rules: Row[];
  transactions: Row[];
  commissions: Row[];
  commission_adjustments: Row[];
  payments: Row[];
  payment_allocations: Row[];
  activity_logs: Row[];
  app_settings: Row[];
  agreement_versions: Row[];
  agreement_acceptances: Row[];
  performance: Row[];
}
export const statuses = ['New', 'Contacted', 'In Progress', 'Onboarded', 'Not Interested'];
