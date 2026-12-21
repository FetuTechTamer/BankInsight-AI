import { hasVerifiedSource } from "@/data/financial-calculations";
import { financialRepository } from "@/services/financial-repository";
import type { AnnualReport, Bank, FinancialMetric, FinancialYear } from "@/types";

export interface AssistantCitation {
  reportName: string;
  filenameYear: number;
  financialYear: number | null;
  financialYearLabel: string;
  statementName: string;
  pdfPage: number | null;
  printedPage: string | null;
}

export interface AssistantAnswer {
  text: string;
  citations: AssistantCitation[];
}

export interface AssistantQuery {
  bank: Bank;
  metricCode: string;
  years: FinancialYear[];
}

const insufficient = "There is insufficient verified information in the connected report data to answer that. No report figures or page citations are available yet.";

export function parseAssistantQuery(
  question: string,
  banks: readonly Bank[],
  defaultYear: FinancialYear,
): AssistantQuery | null {
  const query = question.trim().toLowerCase();
  if (!query) return null;

  const bank = banks.find((candidate) =>
    query.includes(candidate.name.toLowerCase()) || query.includes(candidate.id));
  const definition = financialRepository.listMetricDefinitions().find((item) =>
    query.includes(item.label.toLowerCase()) || query.includes(item.code.replaceAll("-", " ")));
  if (!bank || !definition) return null;

  const years = [...new Set(
    query.match(/\b20(?:22|23|24|25)\b/g)?.map(Number) ?? [defaultYear],
  )] as FinancialYear[];

  return { bank, metricCode: definition.code, years };
}

export function answerFromMetrics(
  query: AssistantQuery,
  reports: readonly AnnualReport[],
  metrics: readonly FinancialMetric[],
): AssistantAnswer {
  const references = metrics.flatMap((metric) => metric.sourceReferences);
  const answers: string[] = [];
  const citations: AssistantCitation[] = [];

  for (const year of query.years) {
    const candidates = metrics.filter((metric) => metric.bankId === query.bank.id
      && metric.periodYear === year
      && metric.filenameYear === year
      && !metric.isComparative
      && hasVerifiedSource(metric, reports, references));
    if (candidates.length !== 1) continue;

    const metric = candidates[0];
    const report = reports.find((candidate) => candidate.id === metric.reportId);
    if (!report) continue;
    const value = metric.originalValueText && metric.originalUnit
      ? `${metric.originalValueText} ${metric.originalUnit}`
      : metric.normalizedUnit === "percent" && metric.normalizedValue !== null
        ? `${metric.normalizedValue.toFixed(2)}%`
        : null;
    if (!value) continue;

    answers.push(`${metric.metricName}: ${value} (${metric.period?.financialYearLabel ?? `filename year ${year}; financial-year label unavailable`})`);
    for (const reference of metric.sourceReferences) {
      citations.push({
        reportName: report.filename,
        filenameYear: report.filenameYear,
        financialYear: metric.periodYear,
        financialYearLabel: metric.period?.financialYearLabel ?? `filename year ${year}; financial-year label unavailable`,
        statementName: metric.statementType,
        pdfPage: reference.pdfPage,
        printedPage: reference.printedPage,
      });
    }
  }

  if (!answers.length || !citations.length) return { text: insufficient, citations: [] };
  return { text: answers.join("\n"), citations };
}
