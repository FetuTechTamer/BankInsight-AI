import type {
  AnnualReport,
  DisplayUnit,
  FinancialMetric,
  FinancialPeriod,
  NormalizedUnit,
  SourceReference,
} from "@/types";

const displayDivisors: Partial<Record<DisplayUnit, number>> = {
  ETB: 1,
  "ETB thousand": 1_000,
  "ETB million": 1_000_000,
  "ETB billion": 1_000_000_000,
};

const unitFactors: Record<string, number> = {
  ETB: 1,
  "ETB'000": 1_000,
  "ETB '000": 1_000,
  "ETB thousand": 1_000,
  "ETB'000,000": 1_000_000,
  "ETB million": 1_000_000,
  "ETB'000,000,000": 1_000_000_000,
  "ETB billion": 1_000_000_000,
};

export function normalizeFinancialValue(
  value: number | null,
  originalUnit: string | null,
  currency: string | null,
): number | null {
  if (value === null || !Number.isFinite(value) || currency !== "ETB" || !originalUnit) return null;
  const factor = unitFactors[originalUnit.trim()];
  return factor === undefined ? null : value * factor;
}

export function toDisplayValue(metric: FinancialMetric, targetUnit: DisplayUnit): number | null {
  if (metric.normalizedValue === null || !Number.isFinite(metric.normalizedValue)) return null;
  if (metric.normalizedUnit === "percent") return targetUnit === "percent" ? metric.normalizedValue : null;
  if (metric.normalizedUnit !== "ETB" || metric.currency !== "ETB") return null;
  const divisor = displayDivisors[targetUnit];
  return divisor === undefined ? null : metric.normalizedValue / divisor;
}

export function hasVerifiedSource(
  metric: FinancialMetric,
  reports: readonly AnnualReport[],
  references: readonly SourceReference[],
): boolean {
  const primaryReportIsVerified = reports.some((report) => report.id === metric.reportId
      && report.bankId === metric.bankId
      && report.status === "processed"
      && report.verificationStatus === "verified");
  return metric.verificationStatus === "verified"
    && metric.normalizedValue !== null
    && metric.sourceReferenceIds.length > 0
    && primaryReportIsVerified
    && metric.sourceReferenceIds.every((id) => {
      const reference = references.find((item) => item.id === id);
      return reference !== undefined && reports.some((report) => report.id === reference.reportId
        && report.bankId === metric.bankId
        && report.status === "processed"
        && report.verificationStatus === "verified");
    });
}

export type CompatibilityResult = { compatible: true } | { compatible: false; reason: string };

export function compareCompatibility(
  left: FinancialMetric,
  right: FinancialMetric,
  periods: readonly FinancialPeriod[],
  reports: readonly AnnualReport[],
  references: readonly SourceReference[],
): CompatibilityResult {
  if (!hasVerifiedSource(left, reports, references) || !hasVerifiedSource(right, reports, references)) {
    return { compatible: false, reason: "Both values need verified report sources before comparison." };
  }
  const leftPeriod = periods.find((period) => period.id === left.periodId);
  const rightPeriod = periods.find((period) => period.id === right.periodId);
  const leftReport = reports.find((report) => report.id === left.reportId);
  const rightReport = reports.find((report) => report.id === right.reportId);
  if (!leftPeriod || !rightPeriod || leftPeriod.verificationStatus !== "verified"
    || rightPeriod.verificationStatus !== "verified" || leftPeriod.filenameYear !== rightPeriod.filenameYear
    || leftPeriod.reportId !== left.reportId || rightPeriod.reportId !== right.reportId
    || leftPeriod.bankId !== left.bankId || rightPeriod.bankId !== right.bankId
    || !leftReport || !rightReport
    || leftReport.filenameYear !== leftPeriod.filenameYear || rightReport.filenameYear !== rightPeriod.filenameYear
    || leftReport.financialYearLabel !== leftPeriod.financialYearLabel
    || rightReport.financialYearLabel !== rightPeriod.financialYearLabel
    || !leftPeriod.financialYearLabel || leftPeriod.financialYearLabel !== rightPeriod.financialYearLabel
    || !leftPeriod.periodStart || !rightPeriod.periodStart || leftPeriod.periodStart !== rightPeriod.periodStart
    || !leftPeriod.periodEnd || !rightPeriod.periodEnd || leftPeriod.periodEnd !== rightPeriod.periodEnd
    || (leftPeriod.financialYear !== null && rightPeriod.financialYear !== null && leftPeriod.financialYear !== rightPeriod.financialYear)) {
    return { compatible: false, reason: "The reporting periods or verified financial-year labels do not match." };
  }
  if (left.metricCode !== right.metricCode) {
    return { compatible: false, reason: "The metric definitions do not match." };
  }
  if (left.currency !== right.currency || !left.currency) {
    return { compatible: false, reason: "The currencies do not match or are unavailable." };
  }
  if (left.normalizedUnit !== right.normalizedUnit || !left.normalizedUnit) {
    return { compatible: false, reason: "The values cannot be normalized to the same unit." };
  }
  if (left.statementType !== right.statementType || left.statementScope !== right.statementScope || left.statementScope === "unknown") {
    return { compatible: false, reason: "Statement type or consolidated/separate scope differs." };
  }
  if (left.isComparative || right.isComparative) {
    return { compatible: false, reason: "Comparative figures are not treated as separately reported annual values." };
  }
  return { compatible: true };
}

function isCompatibleInput(
  metric: FinancialMetric,
  reportId: string,
  reports: readonly AnnualReport[],
  references: readonly SourceReference[],
): boolean {
  return metric.reportId === reportId && !metric.isComparative && hasVerifiedSource(metric, reports, references);
}

export function calculateGrowth(
  current: FinancialMetric,
  previous: FinancialMetric,
  currentPeriod: FinancialPeriod,
  previousPeriod: FinancialPeriod,
  reports: readonly AnnualReport[],
  references: readonly SourceReference[],
): FinancialMetric | null {
  if (!isCompatibleInput(current, current.reportId, reports, references)
    || !isCompatibleInput(previous, previous.reportId, reports, references)
    || current.bankId !== previous.bankId
    || current.metricCode !== previous.metricCode
    || current.currency !== previous.currency
    || current.normalizedUnit !== previous.normalizedUnit
    || current.statementScope !== previous.statementScope
    || current.statementScope === "unknown"
    || current.statementType !== previous.statementType
    || currentPeriod.filenameYear !== previousPeriod.filenameYear + 1
    || currentPeriod.id !== current.periodId
    || previousPeriod.id !== previous.periodId
    || currentPeriod.reportId !== current.reportId
    || previousPeriod.reportId !== previous.reportId
    || currentPeriod.verificationStatus !== "verified"
    || previousPeriod.verificationStatus !== "verified"
    || !currentPeriod.financialYearLabel
    || !previousPeriod.financialYearLabel
    || !currentPeriod.periodStart || !previousPeriod.periodStart
    || !currentPeriod.periodEnd || !previousPeriod.periodEnd
    || new Date(currentPeriod.periodStart).getUTCMonth() !== new Date(previousPeriod.periodStart).getUTCMonth()
    || new Date(currentPeriod.periodStart).getUTCDate() !== new Date(previousPeriod.periodStart).getUTCDate()
    || new Date(currentPeriod.periodEnd).getUTCMonth() !== new Date(previousPeriod.periodEnd).getUTCMonth()
    || new Date(currentPeriod.periodEnd).getUTCDate() !== new Date(previousPeriod.periodEnd).getUTCDate()
    || current.normalizedValue === null
    || previous.normalizedValue === null
    || previous.normalizedValue <= 0) return null;

  return {
    ...current,
    id: `${current.id}-growth`,
    metricName: `${current.metricName} growth`,
    metricCode: `${current.metricCode}-growth`,
    statementType: "calculated",
    originalValue: null,
    originalUnit: null,
    normalizedValue: ((current.normalizedValue - previous.normalizedValue) / previous.normalizedValue) * 100,
    normalizedUnit: "percent",
    displayUnit: "percent",
    currency: null,
    pdfPage: null,
    printedPage: null,
    valueKind: "calculated",
    sourceReferenceIds: [...new Set([...current.sourceReferenceIds, ...previous.sourceReferenceIds])],
  };
}

export function calculateRatio(
  numerator: FinancialMetric,
  denominator: FinancialMetric,
  metricName: string,
  metricCode: string,
  periods: readonly FinancialPeriod[],
  reports: readonly AnnualReport[],
  references: readonly SourceReference[],
): FinancialMetric | null {
  const period = periods.find((item) => item.id === numerator.periodId);
  if (!hasVerifiedSource(numerator, reports, references)
    || !hasVerifiedSource(denominator, reports, references)
    || !period
    || period.verificationStatus !== "verified"
    || !period.financialYearLabel
    || period.reportId !== numerator.reportId
    || period.bankId !== numerator.bankId
    || numerator.bankId !== denominator.bankId
    || numerator.reportId !== denominator.reportId
    || numerator.periodId !== denominator.periodId
    || numerator.currency !== denominator.currency
    || numerator.normalizedUnit !== "ETB"
    || denominator.normalizedUnit !== "ETB"
    || numerator.statementScope !== denominator.statementScope
    || numerator.statementScope === "unknown"
    || numerator.isComparative
    || denominator.isComparative
    || numerator.normalizedValue === null
    || denominator.normalizedValue === null
    || denominator.normalizedValue === 0) return null;

  return {
    ...numerator,
    id: `${numerator.id}-${metricCode}`,
    metricName,
    metricCode,
    statementType: "calculated",
    originalValue: null,
    originalUnit: null,
    normalizedValue: (numerator.normalizedValue / denominator.normalizedValue) * 100,
    normalizedUnit: "percent",
    displayUnit: "percent",
    currency: null,
    pdfPage: null,
    printedPage: null,
    valueKind: "calculated",
    sourceReferenceIds: [...new Set([...numerator.sourceReferenceIds, ...denominator.sourceReferenceIds])],
  };
}
