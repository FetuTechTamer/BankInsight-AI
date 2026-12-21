import type {
  AnnualReport,
  Bank,
  FinancialMetric,
  FinancialPeriod,
  FinancialStatement,
  MetricDefinition,
  SourceReference,
} from "@/types";

export const BANKS: Bank[] = [
  { id: "awash", name: "Awash Bank", initials: "AW", color: "#3459d4" },
  { id: "cbe", name: "Commercial Bank of Ethiopia", initials: "CBE", color: "#12816d" },
  { id: "dashen", name: "Dashen Bank", initials: "DB", color: "#8952bd" },
];

const reportRows = [
  ["awash", 2023, "Awash_2023"],
  ["awash", 2024, "Awash_2024"],
  ["awash", 2025, "Awash_2025"],
  ["cbe", 2023, "CBE_2023"],
  ["cbe", 2024, "CBE_2024"],
  ["cbe", 2025, "CBE_2025"],
  ["dashen", 2023, "Dashen_2023"],
  ["dashen", 2024, "Dashen_2024"],
  ["dashen", 2025, "Dashen_2025"],
] as const;

export const ANNUAL_REPORTS: AnnualReport[] = reportRows.map(([bankId, financialYear, filename]) => ({
  id: `${bankId}-${financialYear}`,
  bankId,
  filename,
  filenameYear: financialYear,
  financialYear: null,
  financialYearLabel: null,
  reportingDate: null,
  pageCount: null,
  filePath: null,
  statementsCount: 0,
  metricsCount: 0,
  status: "awaiting-file",
  verificationStatus: "unavailable",
}));

export const FINANCIAL_PERIODS: FinancialPeriod[] = ANNUAL_REPORTS.map((report) => ({
  id: `${report.id}-period`,
  reportId: report.id,
  bankId: report.bankId,
  filenameYear: report.filenameYear,
  financialYear: report.financialYear,
  financialYearLabel: report.financialYearLabel,
  periodStart: null,
  periodEnd: null,
  reportingDate: report.reportingDate,
  verificationStatus: report.verificationStatus,
}));

export const FINANCIAL_STATEMENTS: FinancialStatement[] = [];
export const FINANCIAL_METRICS: FinancialMetric[] = [];
export const SOURCE_REFERENCES: SourceReference[] = [];

export const METRIC_DEFINITIONS: MetricDefinition[] = [
  { code: "total-assets", label: "Total assets", category: "balance-sheet", unit: "ETB million" },
  { code: "customer-deposits", label: "Customer deposits", category: "balance-sheet", unit: "ETB million" },
  { code: "loans-and-advances", label: "Loans and advances", category: "balance-sheet", unit: "ETB million" },
  { code: "total-liabilities", label: "Total liabilities", category: "balance-sheet", unit: "ETB million" },
  { code: "total-equity", label: "Total equity", category: "balance-sheet", unit: "ETB million" },
  { code: "interest-income", label: "Interest income", category: "income", unit: "ETB million" },
  { code: "interest-expense", label: "Interest expense", category: "income", unit: "ETB million" },
  { code: "net-interest-income", label: "Net interest income", category: "income", unit: "ETB million" },
  { code: "operating-income", label: "Operating income", category: "income", unit: "ETB million" },
  { code: "operating-expenses", label: "Operating expenses", category: "income", unit: "ETB million" },
  { code: "profit-before-tax", label: "Profit before tax", category: "income", unit: "ETB million" },
  { code: "profit-after-tax", label: "Profit after tax", category: "income", unit: "ETB million" },
  { code: "cash-flow-operating", label: "Net cash from operating activities", category: "cash-flow", unit: "ETB million" },
  { code: "cash-flow-investing", label: "Net cash from investing activities", category: "cash-flow", unit: "ETB million" },
  { code: "cash-flow-financing", label: "Net cash from financing activities", category: "cash-flow", unit: "ETB million" },
  { code: "roa", label: "Return on assets", category: "ratio", unit: "percent" },
  { code: "roe", label: "Return on equity", category: "ratio", unit: "percent" },
  { code: "loan-to-deposit", label: "Loan-to-deposit ratio", category: "ratio", unit: "percent" },
  { code: "asset-growth", label: "Asset growth", category: "growth", unit: "percent" },
  { code: "deposit-growth", label: "Deposit growth", category: "growth", unit: "percent" },
  { code: "loan-growth", label: "Loan growth", category: "growth", unit: "percent" },
  { code: "operating-income-growth", label: "Operating income growth", category: "growth", unit: "percent" },
  { code: "profit-growth", label: "Profit growth", category: "growth", unit: "percent" },
];
