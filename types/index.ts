export type FinancialYear = 2022 | 2023 | 2024;

export type FinancialRecord = {
  year: FinancialYear;
  assets: number;
  liabilities: number;
  deposits: number;
  loans: number;
  revenue: number;
  expenses: number;
  cash: number;
  investments: number;
  operatingCashFlow: number;
  investingCashFlow: number;
  financingCashFlow: number;
};

export type Bank = {
  id: string;
  name: string;
  initials: string;
  color: string;
  description: string;
  records: FinancialRecord[];
};

export type MetricKey =
  | "assets"
  | "deposits"
  | "loans"
  | "revenue"
  | "netProfit"
  | "roa"
  | "roe"
  | "loanToDeposit";

export type StatementTab = "Income Statement" | "Balance Sheet" | "Cash Flow";
