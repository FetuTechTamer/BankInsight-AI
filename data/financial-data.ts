import type { Bank, FinancialRecord, FinancialYear, MetricKey } from "@/types";

export const YEARS: FinancialYear[] = [2022, 2023, 2024];

export const BANKS: Bank[] = [
  {
    id: "abyssinia",
    name: "Abyssinia Bank",
    initials: "AB",
    color: "#4263eb",
    description: "A fictional, nationwide commercial banking group.",
    records: [
      { year: 2022, assets: 184, liabilities: 164, deposits: 139, loans: 91, revenue: 25.8, expenses: 19.6, cash: 18.4, investments: 30, operatingCashFlow: 8.6, investingCashFlow: -4.1, financingCashFlow: 2.2 },
      { year: 2023, assets: 219, liabilities: 195, deposits: 164, loans: 110, revenue: 31.4, expenses: 23.1, cash: 21.9, investments: 35, operatingCashFlow: 10.2, investingCashFlow: -5.3, financingCashFlow: 2.8 },
      { year: 2024, assets: 268, liabilities: 239, deposits: 201, loans: 139, revenue: 39.2, expenses: 28.1, cash: 26.8, investments: 42, operatingCashFlow: 12.8, investingCashFlow: -6.2, financingCashFlow: 3.4 },
    ],
  },
  {
    id: "horizon",
    name: "Horizon Bank",
    initials: "HZ",
    color: "#0f9f8f",
    description: "A fictional, digitally focused commercial bank.",
    records: [
      { year: 2022, assets: 142, liabilities: 126, deposits: 109, loans: 72, revenue: 20.1, expenses: 15.4, cash: 14.2, investments: 22, operatingCashFlow: 6.5, investingCashFlow: -3.2, financingCashFlow: 1.8 },
      { year: 2023, assets: 177, liabilities: 157, deposits: 133, loans: 91, revenue: 25.6, expenses: 19.1, cash: 17.7, investments: 28, operatingCashFlow: 8.1, investingCashFlow: -4.4, financingCashFlow: 2.3 },
      { year: 2024, assets: 226, liabilities: 201, deposits: 169, loans: 118, revenue: 33.8, expenses: 24.7, cash: 22.6, investments: 36, operatingCashFlow: 10.9, investingCashFlow: -5.1, financingCashFlow: 2.9 },
    ],
  },
  {
    id: "unity",
    name: "Unity Commercial Bank",
    initials: "UC",
    color: "#a66bdb",
    description: "A fictional, community-oriented commercial bank.",
    records: [
      { year: 2022, assets: 116, liabilities: 103, deposits: 88, loans: 58, revenue: 16.4, expenses: 12.8, cash: 11.6, investments: 18, operatingCashFlow: 5.4, investingCashFlow: -2.7, financingCashFlow: 1.5 },
      { year: 2023, assets: 147, liabilities: 130, deposits: 111, loans: 76, revenue: 21.2, expenses: 16.1, cash: 14.7, investments: 23, operatingCashFlow: 6.8, investingCashFlow: -3.5, financingCashFlow: 1.9 },
      { year: 2024, assets: 190, liabilities: 168, deposits: 143, loans: 99, revenue: 27.8, expenses: 20.5, cash: 19, investments: 30, operatingCashFlow: 8.9, investingCashFlow: -4.2, financingCashFlow: 2.4 },
    ],
  },
];

export function getRecord(bank: Bank, year: FinancialYear): FinancialRecord {
  const record = bank.records.find((item) => item.year === year);
  if (!record) throw new Error(`Missing ${year} demo record for ${bank.name}`);
  return record;
}

export function getMetric(record: FinancialRecord, key: MetricKey): number {
  const profit = record.revenue - record.expenses;
  const equity = record.assets - record.liabilities;
  switch (key) {
    case "assets": return record.assets;
    case "deposits": return record.deposits;
    case "loans": return record.loans;
    case "revenue": return record.revenue;
    case "netProfit": return profit;
    case "roa": return (profit / record.assets) * 100;
    case "roe": return (profit / equity) * 100;
    case "loanToDeposit": return (record.loans / record.deposits) * 100;
  }
}

export function percentageChange(current: number, previous: number): number {
  return ((current - previous) / previous) * 100;
}
