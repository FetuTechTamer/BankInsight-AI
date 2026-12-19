import {
  ANNUAL_REPORTS,
  BANKS,
  FINANCIAL_METRICS,
  FINANCIAL_PERIODS,
  FINANCIAL_STATEMENTS,
  METRIC_DEFINITIONS,
  SOURCE_REFERENCES,
} from "@/data/catalog";
import type { FinanceFilters } from "@/types";
import { calculateGrowth, calculateRatio, hasVerifiedSource } from "@/data/financial-calculations";
import type { FinancialMetric } from "@/types";

export interface FinancialRepository {
  listBanks(): typeof BANKS;
  listReports(filters?: FinanceFilters): typeof ANNUAL_REPORTS;
  listPeriods(filters?: FinanceFilters): typeof FINANCIAL_PERIODS;
  listStatements(filters?: FinanceFilters): typeof FINANCIAL_STATEMENTS;
  listMetrics(filters?: FinanceFilters): typeof FINANCIAL_METRICS;
  listCalculatedMetrics(): FinancialMetric[];
  listMetricDefinitions(): typeof METRIC_DEFINITIONS;
  listSourceReferences(): typeof SOURCE_REFERENCES;
}

function calculatedMetrics(): FinancialMetric[] {
  const reports = ANNUAL_REPORTS;
  const references = SOURCE_REFERENCES;
  const output: FinancialMetric[] = [];
  const growthDefinitions: Record<string, { sourceCode: string; label: string }> = {
    "asset-growth": { sourceCode: "total-assets", label: "Total assets growth" },
    "deposit-growth": { sourceCode: "customer-deposits", label: "Customer deposits growth" },
    "loan-growth": { sourceCode: "loans-and-advances", label: "Loans and advances growth" },
    "operating-income-growth": { sourceCode: "operating-income", label: "Operating income growth" },
    "profit-growth": { sourceCode: "profit-after-tax", label: "Profit after tax growth" },
  };
  for (const bank of BANKS) {
    for (const period of FINANCIAL_PERIODS) {
      if (period.bankId !== bank.id || period.filenameYear === 2023) continue;
      const previousPeriod = FINANCIAL_PERIODS.find((item) => item.bankId === bank.id && item.filenameYear === period.filenameYear - 1);
      if (!previousPeriod) continue;
      for (const [growthCode, definition] of Object.entries(growthDefinitions)) {
        const current = FINANCIAL_METRICS.find((item) => item.bankId === bank.id && item.periodId === period.id && item.metricCode === definition.sourceCode);
        const previous = FINANCIAL_METRICS.find((item) => item.bankId === bank.id && item.periodId === previousPeriod.id && item.metricCode === definition.sourceCode);
        if (!current || !previous
          || !hasVerifiedSource(current, reports, references)
          || !hasVerifiedSource(previous, reports, references)) continue;
        const growth = calculateGrowth(current, previous, period, previousPeriod, reports, references);
        if (growth) output.push({ ...growth, metricCode: growthCode, metricName: definition.label });
      }

      const loans = FINANCIAL_METRICS.find((item) => item.bankId === bank.id && item.periodId === period.id && item.metricCode === "loans-and-advances");
      const deposits = FINANCIAL_METRICS.find((item) => item.bankId === bank.id && item.periodId === period.id && item.metricCode === "customer-deposits");
      if (loans && deposits
        && hasVerifiedSource(loans, reports, references)
        && hasVerifiedSource(deposits, reports, references)) {
        const ratio = calculateRatio(loans, deposits, "Loans and advances / customer deposits", "loan-to-deposit", FINANCIAL_PERIODS, reports, references);
        if (ratio) output.push(ratio);
      }
    }
  }
  return output;
}

export const financialRepository: FinancialRepository = {
  listBanks: () => BANKS,
  listReports: (filters = {}) => ANNUAL_REPORTS.filter((report) =>
    (!filters.bankId || report.bankId === filters.bankId)
    && (!filters.filenameYear || report.filenameYear === filters.filenameYear)),
  listPeriods: (filters = {}) => FINANCIAL_PERIODS.filter((period) =>
    (!filters.bankId || period.bankId === filters.bankId)
    && (!filters.filenameYear || period.filenameYear === filters.filenameYear)),
  listStatements: (filters = {}) => FINANCIAL_STATEMENTS.filter((statement) =>
    (!filters.bankId || statement.bankId === filters.bankId)
    && (!filters.statementType || statement.statementType === filters.statementType)),
  listMetrics: (filters = {}) => FINANCIAL_METRICS.filter((metric) =>
    (!filters.bankId || metric.bankId === filters.bankId)
    && (!filters.metricCode || metric.metricCode === filters.metricCode)
    && (!filters.statementType || metric.statementType === filters.statementType)),
  listCalculatedMetrics: calculatedMetrics,
  listMetricDefinitions: () => METRIC_DEFINITIONS,
  listSourceReferences: () => SOURCE_REFERENCES,
};
