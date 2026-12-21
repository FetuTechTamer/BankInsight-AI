export type FinancialYear = 2022 | 2023 | 2024 | 2025;

export type CurrencyCode = "ETB" | (string & {});
export type DisplayUnit = "ETB" | "ETB thousand" | "ETB million" | "ETB billion" | "percent";
export type NormalizedUnit = "ETB" | "percent";
export type StatementScope = "consolidated" | "separate" | "unknown";
export type VerificationStatus = "verified" | "pending" | "needs-review" | "unavailable" | "rejected";
export type ReportStatus = "awaiting-file" | "uploaded" | "processing" | "processed" | "needs-review" | "failed";
export type StatementType =
  | "statement-of-financial-position"
  | "statement-of-profit-or-loss"
  | "statement-of-comprehensive-income"
  | "statement-of-cash-flows"
  | "statement-of-changes-in-equity"
  | "notes"
  | "other";

export interface Bank {
  id: string;
  name: string;
  initials: string;
  color: string;
}

export interface AnnualReport {
  id: string;
  bankId: string;
  filename: string;
  filenameYear: FinancialYear;
  financialYear: FinancialYear | null;
  financialYearLabel: string | null;
  reportingDate: string | null;
  pageCount: number | null;
  filePath: string | null;
  statementsCount: number;
  metricsCount: number;
  status: ReportStatus;
  verificationStatus: VerificationStatus;
}

export interface FinancialPeriod {
  id: string;
  reportId: string;
  bankId: string;
  filenameYear: FinancialYear;
  financialYear: FinancialYear | null;
  financialYearLabel: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  reportingDate: string | null;
  verificationStatus: VerificationStatus;
}

export interface FinancialStatement {
  id: string;
  reportId: string;
  periodId: string;
  bankId: string;
  statementType: StatementType;
  statementName: string;
  scope: StatementScope;
  pdfPage: number | null;
  printedPage: string | null;
  verificationStatus: VerificationStatus;
  metrics?: FinancialMetric[];
}

export interface FinancialMetric {
  id: string;
  bankId: string;
  reportId: string;
  periodId: string;
  metricName: string;
  metricCode: string;
  statementType: StatementType | "calculated";
  statementScope: StatementScope;
  originalValue: number | null;
  originalUnit: string | null;
  normalizedValue: number | null;
  normalizedUnit: NormalizedUnit | null;
  displayUnit: DisplayUnit | null;
  currency: CurrencyCode | null;
  pdfPage: number | null;
  printedPage: string | null;
  isComparative: boolean;
  comparativeForYear: FinancialYear | null;
  verificationStatus: VerificationStatus;
  valueKind: "reported" | "calculated";
  sourceReferenceIds: string[];
  sourceReferences: SourceReference[];
  sourceMetricCode: string;
  originalValueText: string | null;
  periodYear: FinancialYear | null;
  filenameYear: FinancialYear;
  period: FinancialPeriod | null;
}

export interface SourceReference {
  id: string;
  reportId: string;
  statementId: string | null;
  pdfPage: number | null;
  printedPage: string | null;
  locator: string | null;
  excerpt?: string | null;
}

export interface MetricDefinition {
  code: string;
  label: string;
  category: "balance-sheet" | "income" | "cash-flow" | "ratio" | "growth";
  unit: DisplayUnit;
}

export interface FinanceFilters {
  bankId?: string;
  filenameYear?: FinancialYear;
  metricCode?: string;
  statementType?: StatementType;
}
