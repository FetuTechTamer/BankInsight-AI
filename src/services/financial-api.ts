import type {
  AnnualReport,
  Bank,
  FinancialMetric,
  FinancialPeriod,
  FinancialStatement,
  FinancialYear,
  SourceReference,
  StatementScope,
  StatementType,
  VerificationStatus,
} from "@/types";

const apiBaseUrl = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:8000/api/v1")
  .replace(/\/+$/, "");

interface ApiEnvelope<T> {
  data: T;
  meta?: {
    current_page?: number;
    last_page?: number;
    total?: number;
    counts?: Record<string, number>;
  };
}

interface ApiBank {
  id: number;
  name: string;
  initials: string;
  slug: string;
  color: string | null;
}

interface ApiReport {
  id: number;
  filename: string;
  filename_year: number;
  financial_year: number | null;
  financial_year_label: string | null;
  reporting_date: string | null;
  page_count: number | null;
  file_path: string | null;
  status: string;
  verification_status: string;
  statements_count?: number;
  metrics_count?: number;
  bank?: ApiBank;
}

interface ApiSourceReference {
  id: number;
  report_id: number;
  statement_id: number | null;
  metric_id?: number | null;
  pdf_page: number | null;
  printed_page: string | null;
  locator: string | null;
  excerpt?: string | null;
}

interface ApiPeriod {
  id: number;
  filename_year: number;
  financial_year: number | null;
  financial_year_label: string | null;
  period_start: string | null;
  period_end: string | null;
  reporting_date: string | null;
  verification_status: string;
}

interface ApiMetric {
  id: number;
  bank_id: number;
  bank_slug?: string;
  report_id: number;
  period_id: number;
  statement_id: number | null;
  metric_name: string;
  metric_code: string;
  statement_type: string | null;
  statement_scope: string;
  period_year: number | null;
  filename_year: number;
  period?: ApiPeriod | null;
  original_value: string | number | null;
  original_value_text: string | null;
  original_unit: string | null;
  normalized_value: string | number | null;
  normalized_unit: string | null;
  currency: string | null;
  value_kind: string;
  is_comparative: boolean;
  comparative_for_year: number | null;
  pdf_page: number | null;
  printed_page: string | null;
  verification_status: string;
  source_references?: ApiSourceReference[];
}

interface ApiStatement {
  id: number;
  report_id: number;
  period_id: number;
  statement_type: string;
  statement_name: string;
  scope: string;
  pdf_page: number | null;
  printed_page: string | null;
  verification_status: string;
  metrics?: ApiMetric[];
}

export interface DashboardSummary {
  banks: number;
  annual_reports: number;
  financial_statements: number;
  financial_metrics: number;
  verification_status: Record<string, number>;
  data_integrity?: {
    orphan_metrics: number;
    metrics_without_source_references: number;
    reports_missing_source_metadata: number;
    duplicate_source_cells: number;
  };
}

export interface FinancialMetricFilters {
  code?: string;
  statementType?: string;
  verificationStatus?: VerificationStatus;
}

export interface FinancialMetricBatchFilters {
  bankSlugs?: string[];
  filenameYears?: FinancialYear[];
  codes: string[];
}

export interface ApiIndicator {
  code: string;
  name: string;
  value: number | null;
  unit: string;
  year: number;
  verification_status: string;
  reason: string | null;
}

export class FinancialApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "FinancialApiError";
  }
}

async function request<T>(path: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}${path}`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
  } catch {
    throw new FinancialApiError(
      `Could not connect to the financial API at ${apiBaseUrl}.`,
      0,
    );
  }

  if (!response.ok) {
    const body = await response.json().catch(() => null) as
      | { message?: string; errors?: Record<string, string[]> }
      | null;
    const validationMessage = body?.errors
      ? Object.values(body.errors).flat()[0]
      : undefined;
    throw new FinancialApiError(
      validationMessage ?? body?.message ?? `Financial API request failed (${response.status}).`,
      response.status,
    );
  }

  return response.json() as Promise<T>;
}

function queryString(values: Record<string, string | number | undefined>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined) query.set(key, String(value));
  }
  const serialized = query.toString();
  return serialized ? `?${serialized}` : "";
}

function financialYear(value: number | null | undefined): FinancialYear | null {
  return value === 2022 || value === 2023 || value === 2024 || value === 2025
    ? value
    : null;
}

function requiredYear(value: number, field: string): FinancialYear {
  const parsed = financialYear(value);
  if (parsed === null) throw new Error(`The API returned an unsupported ${field}: ${value}.`);
  return parsed;
}

function verificationStatus(value: string): VerificationStatus {
  if (value === "verified" || value === "pending" || value === "needs-review"
    || value === "rejected" || value === "unavailable") return value;
  return "unavailable";
}

function reportStatus(value: string): AnnualReport["status"] {
  if (value === "awaiting-file" || value === "uploaded" || value === "processing"
    || value === "processed" || value === "failed") return value;
  return "needs-review";
}

function statementType(value: string | null | undefined): StatementType {
  switch (value) {
    case "financial_position": return "statement-of-financial-position";
    case "profit_or_loss": return "statement-of-profit-or-loss";
    case "comprehensive_income": return "statement-of-comprehensive-income";
    case "profit_or_loss_comprehensive_income": return "statement-of-profit-or-loss";
    case "cash_flows": return "statement-of-cash-flows";
    case "changes_in_equity": return "statement-of-changes-in-equity";
    case "notes": return "notes";
    default: return "other";
  }
}

function scope(value: string): StatementScope {
  return value === "consolidated" || value === "separate" ? value : "unknown";
}

function safeNumber(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && Math.abs(parsed) <= Number.MAX_SAFE_INTEGER
    ? parsed
    : null;
}

function mapReference(reference: ApiSourceReference): SourceReference {
  return {
    id: String(reference.id),
    reportId: String(reference.report_id),
    statementId: reference.statement_id === null ? null : String(reference.statement_id),
    pdfPage: reference.pdf_page,
    printedPage: reference.printed_page,
    locator: reference.locator,
    excerpt: reference.excerpt ?? null,
  };
}

function mapPeriod(
  period: ApiPeriod | null | undefined,
  reportId: string,
  bankId: string,
): FinancialPeriod | null {
  if (!period) return null;
  return {
    id: String(period.id),
    reportId,
    bankId,
    filenameYear: requiredYear(period.filename_year, "period filename year"),
    financialYear: financialYear(period.financial_year),
    financialYearLabel: period.financial_year_label,
    periodStart: period.period_start,
    periodEnd: period.period_end,
    reportingDate: period.reporting_date,
    verificationStatus: verificationStatus(period.verification_status),
  };
}

function mapMetric(metric: ApiMetric, bankId = metric.bank_slug ?? ""): FinancialMetric {
  if (!bankId) throw new Error(`The API did not include a bank slug for metric ${metric.id}.`);
  const reportId = String(metric.report_id);
  const references = (metric.source_references ?? []).map(mapReference);
  const normalizedUnit = metric.normalized_unit === "ETB" || metric.normalized_unit === "percent"
    ? metric.normalized_unit
    : null;
  const displayUnit = normalizedUnit === "ETB" || normalizedUnit === "percent"
    ? normalizedUnit
    : null;
  return {
    id: String(metric.id),
    bankId,
    reportId,
    periodId: String(metric.period_id),
    metricName: metric.metric_name,
    metricCode: mapMetricCode(metric.metric_code),
    sourceMetricCode: metric.metric_code,
    statementType: statementType(metric.statement_type),
    statementScope: scope(metric.statement_scope),
    originalValue: safeNumber(metric.original_value),
    originalValueText: metric.original_value_text,
    originalUnit: metric.original_unit,
    normalizedValue: safeNumber(metric.normalized_value),
    normalizedUnit,
    displayUnit,
    currency: metric.currency,
    pdfPage: metric.pdf_page,
    printedPage: metric.printed_page,
    isComparative: metric.is_comparative,
    comparativeForYear: financialYear(metric.comparative_for_year),
    verificationStatus: verificationStatus(metric.verification_status),
    valueKind: metric.value_kind === "calculated" ? "calculated" : "reported",
    sourceReferenceIds: references.map((reference) => reference.id),
    sourceReferences: references,
    periodYear: financialYear(metric.period_year),
    filenameYear: requiredYear(metric.filename_year, "metric filename year"),
    period: mapPeriod(metric.period, reportId, bankId),
  };
}

function mapMetricCode(code: string): string {
  const aliases: Record<string, string> = {
    total_assets: "total-assets",
    total_deposits: "customer-deposits",
    gross_loans: "loans-and-advances",
    total_liabilities: "total-liabilities",
    total_equity: "total-equity",
    interest_income: "interest-income",
    interest_expense: "interest-expense",
    net_interest_income: "net-interest-income",
    operating_income: "operating-income",
    operating_expenses: "operating-expenses",
    profit_before_tax: "profit-before-tax",
    profit_after_tax: "profit-after-tax",
  };
  return aliases[code] ?? code.replaceAll("_", "-");
}

export function apiMetricCode(code: string): string {
  const aliases: Record<string, string> = {
    "total-assets": "total_assets",
    "customer-deposits": "total_deposits",
    "loans-and-advances": "gross_loans",
  };
  return aliases[code] ?? code.replaceAll("-", "_");
}

export function apiStatementType(type: StatementType): string {
  switch (type) {
    case "statement-of-financial-position": return "financial_position";
    case "statement-of-profit-or-loss": return "profit_or_loss";
    case "statement-of-comprehensive-income": return "comprehensive_income";
    case "statement-of-cash-flows": return "cash_flows";
    case "statement-of-changes-in-equity": return "changes_in_equity";
    case "notes": return "notes";
    default: return "other";
  }
}

function mapBank(bank: ApiBank): Bank {
  return {
    id: bank.slug,
    name: bank.name,
    initials: bank.initials,
    color: bank.color ?? "#64748b",
  };
}

function mapReport(report: ApiReport): AnnualReport {
  return {
    id: String(report.id),
    bankId: report.bank?.slug ?? "",
    filename: report.filename,
    filenameYear: requiredYear(report.filename_year, "report filename year"),
    financialYear: financialYear(report.financial_year),
    financialYearLabel: report.financial_year_label,
    reportingDate: report.reporting_date,
    pageCount: report.page_count,
    filePath: report.file_path,
    statementsCount: report.statements_count ?? 0,
    metricsCount: report.metrics_count ?? 0,
    status: reportStatus(report.status),
    verificationStatus: verificationStatus(report.verification_status),
  };
}

async function paginated<TItem, T>(
  path: string,
  map: (item: TItem) => T,
  pageSize = 100,
): Promise<T[]> {
  const items: T[] = [];
  let page = 1;
  let lastPage = 1;
  do {
    const envelope = await request<ApiEnvelope<TItem[]>>(
      `${path}${path.includes("?") ? "&" : "?"}per_page=${pageSize}&page=${page}`,
    );
    items.push(...envelope.data.map(map));
    lastPage = envelope.meta?.last_page ?? 1;
    page += 1;
  } while (page <= lastPage);
  return items;
}

export async function fetchBanks(): Promise<Bank[]> {
  const envelope = await request<ApiEnvelope<ApiBank[]>>("/banks");
  return envelope.data.map(mapBank);
}

export async function fetchReports(): Promise<AnnualReport[]> {
  return paginated("/reports", mapReport);
}

export async function fetchDashboardSummary(): Promise<DashboardSummary> {
  const envelope = await request<ApiEnvelope<DashboardSummary>>("/dashboard/summary");
  return envelope.data;
}

export async function fetchMetrics(
  bankSlug: string,
  year: FinancialYear,
  filters: FinancialMetricFilters = {},
): Promise<FinancialMetric[]> {
  const path = `/banks/${encodeURIComponent(bankSlug)}/years/${year}/metrics${queryString({
    code: filters.code,
    statement_type: filters.statementType,
    verification_status: filters.verificationStatus,
  })}`;
  return paginated(path, (metric: ApiMetric) => mapMetric(metric, bankSlug));
}

export async function fetchMetricBatch(
  filters: FinancialMetricBatchFilters,
): Promise<FinancialMetric[]> {
  const query = new URLSearchParams();
  for (const slug of filters.bankSlugs ?? []) query.append("bank_slugs[]", slug);
  for (const year of filters.filenameYears ?? []) query.append("filename_years[]", String(year));
  for (const code of filters.codes) query.append("codes[]", code);
  const path = `/metrics?${query.toString()}`;
  return paginated(path, (metric: ApiMetric) => mapMetric(metric), 250);
}

export async function fetchStatements(
  bankSlug: string,
  year: FinancialYear,
  type: StatementType,
): Promise<FinancialStatement[]> {
  const types = type === "statement-of-profit-or-loss"
    ? [apiStatementType(type), "profit_or_loss_comprehensive_income"]
    : [apiStatementType(type)];
  const groups = await Promise.all(types.map(async (statementTypeValue) => {
    const envelope = await request<ApiEnvelope<ApiStatement[]>>(
      `/banks/${encodeURIComponent(bankSlug)}/years/${year}/statements/${statementTypeValue}`,
    );
    return envelope.data;
  }));
  const statements = groups.flat().map((statement) => ({
    id: String(statement.id),
    reportId: String(statement.report_id),
    periodId: String(statement.period_id),
    bankId: bankSlug,
    statementType: statementType(statement.statement_type),
    statementName: statement.statement_name,
    scope: scope(statement.scope),
    pdfPage: statement.pdf_page,
    printedPage: statement.printed_page,
    verificationStatus: verificationStatus(statement.verification_status),
    metrics: (statement.metrics ?? []).map((metric) => mapMetric(metric, bankSlug)),
  }));
  return [...new Map(statements.map((item) => [item.id, item])).values()];
}

export async function fetchReport(id: string): Promise<AnnualReport> {
  const envelope = await request<ApiEnvelope<ApiReport>>(`/reports/${encodeURIComponent(id)}`);
  return mapReport(envelope.data);
}

export async function fetchIndicators(
  bankSlug: string,
  year: FinancialYear,
): Promise<ApiIndicator[]> {
  const envelope = await request<ApiEnvelope<{ indicators: ApiIndicator[] }>>(
    `/banks/${encodeURIComponent(bankSlug)}/years/${year}/indicators`,
  );
  return envelope.data.indicators;
}
export interface AssistantChatResponse {
  answer: string;
  citations: {
    bank: string;
    report: string;
    pdf_page: number | null;
    printed_page: string | null;
  }[];
  evidence_count: number;
  review_required: boolean;
}

export async function askAssistant(
  question: string,
  bank?: string,
  year?: FinancialYear,
): Promise<AssistantChatResponse> {
  let response: Response;

  try {
    response = await fetch(`${apiBaseUrl}/assistant/chat`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ question, bank, year }),
      cache: "no-store",
    });
  } catch {
    throw new FinancialApiError("Could not connect to the AI assistant API.", 0);
  }

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new FinancialApiError(
      body?.message ?? `Assistant request failed (${response.status}).`,
      response.status,
    );
  }

  return response.json() as Promise<AssistantChatResponse>;
}