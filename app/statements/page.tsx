"use client";

import { useEffect, useMemo, useState } from "react";
import { FileText, Info } from "lucide-react";
import { ApiError, ApiLoading } from "@/components/ui/api-state";
import { EmptyEvidence, PageIntro, Panel, SourceCitation } from "@/components/ui/financial-data";
import { useFinancialYear } from "@/components/layout/year-context";
import { useFinancialData } from "@/components/layout/financial-data-provider";
import { hasVerifiedSource } from "@/data/financial-calculations";
import { fetchStatements } from "@/services/financial-api";
import type { FinancialMetric, FinancialStatement, StatementType } from "@/types";

const statementSections: { type: StatementType; label: string; alternate: string }[] = [
  { type: "statement-of-financial-position", label: "Statement of Financial Position", alternate: "Balance sheet terminology follows each source report." },
  { type: "statement-of-profit-or-loss", label: "Statement of Profit or Loss", alternate: "Income statement terminology follows each source report." },
  { type: "statement-of-comprehensive-income", label: "Statement of Comprehensive Income", alternate: "Comprehensive income line items retain source wording." },
  { type: "statement-of-cash-flows", label: "Statement of Cash Flows", alternate: "Cash flow statement as presented in the report." },
  { type: "statement-of-changes-in-equity", label: "Statement of Changes in Equity", alternate: "Equity statement as presented in the report." },
  { type: "notes", label: "Notes to the Financial Statements", alternate: "Note records are shown only when registered." },
];

export default function StatementsPage() {
  const { year, setYear } = useFinancialYear();
  const { banks, reports, loading: registryLoading } = useFinancialData();
  const [bankId, setBankId] = useState("awash");
  const [activeType, setActiveType] = useState<StatementType>("statement-of-financial-position");
  const [statements, setStatements] = useState<FinancialStatement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const bank = banks.find((item) => item.id === bankId);
  const report = reports.find((item) => item.bankId === bankId && item.filenameYear === year);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetchStatements(bankId, year, activeType)
      .then((result) => {
        if (active) setStatements(result);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Could not load statement records.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [activeType, bankId, reloadToken, year]);

  const availableStatements = useMemo(() => statements.filter((statement) =>
    !report || statement.reportId === report.id), [report, statements]);
  const references = availableStatements.flatMap((statement) => statement.metrics ?? [])
    .flatMap((metric) => metric.sourceReferences);
  const reportMetrics = [...new Map(availableStatements.flatMap((statement) => statement.metrics ?? [])
    .filter((metric) => !report || metric.reportId === report.id)
    .map((metric) => [metric.id, metric] as const)).values()];

  if (registryLoading && !banks.length) return <ApiLoading label="Loading the bank and report registry…" />;

  function displayValue(metric: FinancialMetric): string {
    return hasVerifiedSource(metric, reports, references)
      ? metric.originalValueText ?? (metric.originalValue === null ? "Not available" : String(metric.originalValue))
      : metric.verificationStatus === "needs-review" ? "Needs review" : "Not verified";
  }

  return (
    <div className="page-stack">
      <PageIntro eyebrow={`STATEMENTS · ${year}`} title="Financial statements" description="Browse statement and line-item records from PostgreSQL; unverified amounts remain withheld." />
      {loading && <ApiLoading label="Loading statement records…" />}
      {error && <ApiError message={error} onRetry={() => setReloadToken((token) => token + 1)} />}
      <section className="filter-toolbar dashboard-filters">
        <div className="filter-label">REPORT</div>
        <label>Bank<select value={bankId} onChange={(event) => setBankId(event.target.value)} aria-label="Select bank">{banks.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
        <label>Filename year<select value={year} onChange={(event) => setYear(Number(event.target.value) as typeof year)} aria-label="Select filename year">{[2025, 2024, 2023].map((item) => <option value={item} key={item}>{item}</option>)}</select></label>
      </section>
      <div className="statement-tabs" role="tablist" aria-label="Statement type">
        {statementSections.map((section) => <button key={section.type} type="button" role="tab" aria-selected={activeType === section.type} className={`statement-tab ${activeType === section.type ? "active-tab" : ""}`} onClick={() => setActiveType(section.type)}>{section.label}</button>)}
      </div>
      <Panel title={statementSections.find((section) => section.type === activeType)?.label ?? "Statement"} subtitle={`${bank?.name ?? "Selected bank"} · filename year ${year}`}>
        {reportMetrics.length
          ? <div className="table-scroll"><table className="data-table"><thead><tr><th>Statement line</th><th>Value</th><th>Original unit</th><th>Scope</th><th>Verification</th><th>Source</th></tr></thead><tbody>{reportMetrics.map((metric) => <tr key={metric.id}><td>{metric.metricName}</td><td>{displayValue(metric)}</td><td>{metric.originalUnit ?? "Not recorded"}</td><td>{metric.statementScope}</td><td>{metric.verificationStatus}</td><td><SourceCitation metric={metric} /></td></tr>)}</tbody></table></div>
          : <EmptyEvidence title="No statement records for this selection" description={report ? `No ${statementSections.find((section) => section.type === activeType)?.label ?? "statement"} rows are registered for ${report.filename}.` : `No report record is registered for ${bank?.name ?? "this bank"} in filename year ${year}.`} />}
      </Panel>
      <div className="method-note"><Info size={17} /><span>Statement names and line items are preserved as reported. Comparative data is not treated as a separately reported annual value, and unverified figures are never shown as facts.</span></div>
      <Panel title="Statement coverage" subtitle={report ? `${report.statementsCount} statement records registered in this report` : "No report record for the selected bank and year"}>
        <div className="statement-coverage">{statementSections.map((section) => <button type="button" key={section.type} className={`statement-coverage-card ${activeType === section.type ? "statement-coverage-active" : ""}`} onClick={() => setActiveType(section.type)}><span><FileText size={16} /></span><b>{section.label}</b><small>{section.alternate}</small><em>{activeType === section.type ? `${availableStatements.length} records loaded` : "Select to load records"}</em></button>)}</div>
      </Panel>
    </div>
  );
}
