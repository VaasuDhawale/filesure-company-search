export const ALLOWED_STATUSES = [
  'Active',
  'Amalgamated',
  'Strike Off',
  'Under Liquidation',
] as const;

export type CompanyStatus = (typeof ALLOWED_STATUSES)[number];

export interface Company {
  company_number: string;
  name: string;
  old_name: string | null;
  state: string;
  incorporated: string;
  status: CompanyStatus;
  paid_up_capital_inr: number;
}
