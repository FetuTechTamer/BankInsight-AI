import { financialRepository } from "@/services/financial-repository";
import { hasVerifiedSource } from "@/data/financial-calculations";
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

const insufficient = "There is insufficient verified information in the local report data to answer that. No report figures or page citations are available yet.";

export function answerFromLocalData(question: string): AssistantAnswer {
  const query = question.trim().toLowerCase();
  if (!query) return { text: "Ask a question about a bank, reporting year, or financial statement.", citations: [] };

  const banks = financialRepository.listBanks();
  const bank = banks.find((candidate) => query.includes(candidate.name.toLowerCase()) || query.includes(candidate.id));
  const matchedDefinition = financialRepository.listMetricDefinitions().find((definition) =>
    query.includes(definition.label.toLowerCase()) || query.includes(definition.code.replaceAll("-", " ")));
  if (!bank || !matchedDefinition) return { text: insufficient, citations: [] };

  const reports = financialRepository.listReports({ bankId: bank.id });
  const references = financialRepository.listSourceReferences();
  const statements = financialRepository.listStatements({ bankId: bank.id });
  const periods = financialRepository.listPeriods({ bankId: bank.id });
  const requestedYears = [...new Set(query.match(/\b20(?:23|24|25)\b/g)?.map(Number) ?? [])];
  const matchingMetrics = [...financialRepository.listMetrics({ bankId: bank.id, metricCode: matchedDefinition.code }),
    ...financialRepository.listCalculatedMetrics().filter((metric) => metric.bankId === bank.id && metric.metricCode === matchedDefinition.code)]
    .filter((metric) => hasVerifiedSource(metric, reports, references)
      && (!requestedYears.length || requestedYears.includes(periods.find((period) => period.id === metric.periodId)?.filenameYear ?? -1)));
  if (!matchingMetrics.length) return { text: insufficient, citations: [] };

  const citations: AssistantCitation[] = [];
  const answers: string[] = [];
  for (const metric of matchingMetrics) {
    const report = reports.find((candidate) => candidate.id === metric.reportId);
    if (!report) continue;
    const period = periods.find((candidate) => candidate.id === metric.periodId);
    const value = metric.originalValue !== null && metric.originalUnit
      ? `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 }).format(metric.originalValue)} ${metric.originalUnit}`
      : metric.normalizedUnit === "percent" && metric.normalizedValue !== null
        ? `${metric.normalizedValue.toFixed(2)}%`
        : null;
    if (!value) continue;
    answers.push(`${metric.metricName}: ${value} (${period?.financialYearLabel ?? `filename year ${report.filenameYear}; actual financial-year label unavailable`})`);
    for (const referenceId of metric.sourceReferenceIds) {
      const reference = references.find((candidate) => candidate.id === referenceId);
      if (!reference) continue;
      const sourceReport = reports.find((candidate) => candidate.id === reference.reportId);
      if (!sourceReport) continue;
      const sourcePeriod = periods.find((candidate) => candidate.reportId === sourceReport.id);
      const statement = statements.find((candidate) => candidate.id === reference.statementId);
      citations.push({
        reportName: sourceReport.filename,
        filenameYear: sourceReport.filenameYear,
        financialYear: sourceReport.financialYear,
        financialYearLabel: sourcePeriod?.financialYearLabel ?? `filename year ${sourceReport.filenameYear}; actual financial-year label unavailable`,
        statementName: statement?.statementName ?? "Statement name unavailable",
        pdfPage: reference.pdfPage,
        printedPage: reference.printedPage,
      });
    }
  }
  if (!citations.length || !answers.length) return { text: insufficient, citations: [] };
  return { text: answers.join("\n"), citations };
}
