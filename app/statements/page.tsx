"use client";

import { useMemo, useState } from "react";
import { FileText, Info } from "lucide-react";
import { EmptyEvidence, PageIntro, Panel, SourceCitation } from "@/components/ui/financial-data";
import { useFinancialYear } from "@/components/layout/year-context";
import { hasVerifiedSource } from "@/data/financial-calculations";
import { financialRepository } from "@/services/financial-repository";
import type { StatementType } from "@/types";

const statementSections: { type: StatementType; label: string; alternate: string }[] = [
  { type: "statement-of-financial-position", label: "Statement of Financial Position", alternate: "Balance sheet terminology will follow each report." },
  { type: "statement-of-profit-or-loss", label: "Statement of Profit or Loss", alternate: "Income statement terminology will follow each report." },
  { type: "statement-of-cash-flows", label: "Statement of Cash Flows", alternate: "Cash flow statement as presented in the report." },
  { type: "statement-of-changes-in-equity", label: "Statement of Changes in Equity", alternate: "Equity statement as presented in the report." },
  { type: "notes", label: "Notes to the Financial Statements", alternate: "Individual note names and references will be captured from the report." },
];

export default function StatementsPage() {
  const { year, setYear } = useFinancialYear();
  const banks = financialRepository.listBanks();
  const [bankId, setBankId] = useState("awash");
  const [activeType, setActiveType] = useState<StatementType>("statement-of-financial-position");
  const reportIds = financialRepository.listReports({ bankId, filenameYear: year }).map((item) => item.id);
  const availableStatements = useMemo(() => financialRepository.listStatements({ bankId, statementType: activeType })
    .filter((statement) => reportIds.includes(statement.reportId)), [activeType, bankId, year]);
  const bank = banks.find((item) => item.id === bankId);
  const report = financialRepository.listReports({ bankId, filenameYear: year })[0];
  const reportMetrics = financialRepository.listMetrics({ bankId })
    .filter((metric) => reportIds.includes(metric.reportId)
      && metric.statementType === activeType
      && hasVerifiedSource(metric, financialRepository.listReports(), financialRepository.listSourceReferences()));

  return (
    <div className="page-stack">
      <PageIntro eyebrow={`STATEMENTS · ${year}`} title="Financial statements" description="Browse report-backed statements and note disclosures without imposing a common structure across banks." />
      <section className="filter-toolbar dashboard-filters">
        <div className="filter-label">REPORT</div>
        <label>Bank<select value={bankId} onChange={(event) => setBankId(event.target.value)} aria-label="Select bank">{banks.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
        <label>Filename year<select value={year} onChange={(event) => setYear(Number(event.target.value) as typeof year)}>{[2025, 2024, 2023].map((item) => <option value={item} key={item}>{item}</option>)}</select></label>
      </section>
      <div className="statement-tabs" role="tablist" aria-label="Statement type">
        {statementSections.map((section) => <button key={section.type} type="button" role="tab" aria-selected={activeType === section.type} className={`statement-tab ${activeType === section.type ? "active-tab" : ""}`} onClick={() => setActiveType(section.type)}>{section.label}</button>)}
      </div>
      <Panel title={statementSections.find((section) => section.type === activeType)?.label ?? "Statement"} subtitle={`${bank?.name} · filename year ${year}`}>
        {availableStatements.length > 0 && reportMetrics.length > 0
          ? <div className="table-scroll"><table className="data-table"><thead><tr><th>Statement line</th><th>Value</th><th>Original unit</th><th>Scope</th><th>Source</th></tr></thead><tbody>{reportMetrics.map((metric) => <tr key={metric.id}><td>{metric.metricName}</td><td>{metric.originalValue ?? "Not available"}</td><td>{metric.originalUnit ?? "Not available"}</td><td>{metric.statementScope}</td><td><SourceCitation metric={metric} /></td></tr>)}</tbody></table></div>
          : <EmptyEvidence title="Statement not yet available" description={`The ${report?.filename ?? `${bank?.name} ${year}`} source PDF is not present in the workspace. Its statement contents and page references have not been assumed.`} />}
      </Panel>
      <div className="method-note"><Info size={17} /><span>Statement names and line items will be captured as reported. Balance sheets, income statements, cash flows, changes in equity, and notes will not be reshaped to imply unsupported equivalence.</span></div>
      <Panel title="Statement coverage" subtitle="Expected statement categories; actual presence is unverified">
        <div className="statement-coverage">{statementSections.map((section) => <button type="button" key={section.type} className={`statement-coverage-card ${activeType === section.type ? "statement-coverage-active" : ""}`} onClick={() => setActiveType(section.type)}><span><FileText size={16} /></span><b>{section.label}</b><small>{section.alternate}</small><em>Awaiting report evidence</em></button>)}</div>
      </Panel>
    </div>
  );
}
