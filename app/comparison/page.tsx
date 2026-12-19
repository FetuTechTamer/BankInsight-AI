"use client";

import { useState } from "react";
import { ArrowLeftRight, ShieldAlert } from "lucide-react";
import { PageIntro, Panel, SourceCitation } from "@/components/ui/financial-data";
import { useFinancialYear } from "@/components/layout/year-context";
import { compareCompatibility, hasVerifiedSource, toDisplayValue } from "@/data/financial-calculations";
import { financialRepository } from "@/services/financial-repository";

export default function ComparisonPage() {
  const { year, setYear } = useFinancialYear();
  const banks = financialRepository.listBanks();
  const definitions = financialRepository.listMetricDefinitions();
  const reports = financialRepository.listReports();
  const periods = financialRepository.listPeriods();
  const references = financialRepository.listSourceReferences();
  const metrics = financialRepository.listMetrics();
  const [metricCode, setMetricCode] = useState("total-assets");
  const [leftBankId, setLeftBankId] = useState("awash");
  const [rightBankId, setRightBankId] = useState("cbe");
  const definition = definitions.find((item) => item.code === metricCode);
  const findMetric = (bankId: string) => metrics.find((metric) => metric.bankId === bankId
    && metric.metricCode === metricCode
    && periods.find((period) => period.id === metric.periodId)?.filenameYear === year
    && hasVerifiedSource(metric, reports, references));
  const left = findMetric(leftBankId);
  const right = findMetric(rightBankId);
  const compatibility = left && right
    ? compareCompatibility(left, right, periods, reports, references)
    : { compatible: false as const, reason: "Both banks need verified values for the selected year and metric." };

  return (
    <div className="page-stack">
      <PageIntro eyebrow="LIKE-FOR-LIKE ANALYSIS" title="Bank comparison" description="Compare only values with compatible periods, definitions, currencies, units, and statement scopes." />
      <section className="filter-toolbar dashboard-filters" aria-label="Comparison filters">
        <div className="filter-label">COMPARE</div>
        <label>Filename year<select value={year} onChange={(event) => setYear(Number(event.target.value) as typeof year)} aria-label="Comparison filename year">{[2025, 2024, 2023].map((item) => <option value={item} key={item}>{item}</option>)}</select></label>
        <label>Metric<select value={metricCode} onChange={(event) => setMetricCode(event.target.value)} aria-label="Comparison metric">{definitions.map((item) => <option value={item.code} key={item.code}>{item.label}</option>)}</select></label>
        <label>Bank A<select value={leftBankId} onChange={(event) => setLeftBankId(event.target.value)} aria-label="First bank">{banks.map((bank) => <option value={bank.id} key={bank.id}>{bank.name}</option>)}</select></label>
        <label>Bank B<select value={rightBankId} onChange={(event) => setRightBankId(event.target.value)} aria-label="Second bank">{banks.map((bank) => <option value={bank.id} key={bank.id}>{bank.name}</option>)}</select></label>
      </section>
      <div className={`compatibility-banner ${compatibility.compatible ? "compatibility-ok" : ""}`}>
        {compatibility.compatible ? <ArrowLeftRight size={17} /> : <ShieldAlert size={17} />}
        <span><b>{compatibility.compatible ? "Comparable values" : "Comparison unavailable"}</b><small>{compatibility.compatible ? "Metric definitions, periods, units, currency, and scope match." : compatibility.reason}</small></span>
      </div>
      <Panel title={`${definition?.label ?? "Financial metric"} · ${year}`} subtitle="Unavailable values are not plotted or substituted with zero">
        <div className="comparison-value-grid">
          {[leftBankId, rightBankId].map((bankId) => {
            const bank = banks.find((item) => item.id === bankId);
            const metric = findMetric(bankId);
            const displayUnit = definition?.unit === "percent" ? "percent" : "ETB million";
            const value = compatibility.compatible && metric ? toDisplayValue(metric, displayUnit) : null;
            return <article className="comparison-value" key={bankId}><span style={{ color: bank?.color }}>{bank?.initials}</span><small>{bank?.name}</small><strong>{value === null ? "Not available" : `${value.toLocaleString("en-US")} ${displayUnit}`}</strong><em>{metric?.statementScope ?? "Statement scope unavailable"}</em>{compatibility.compatible && metric && <SourceCitation metric={metric} />}</article>;
          })}
        </div>
        {!compatibility.compatible && <p className="comparison-note">No comparison is made until both figures are verified against their source reports.</p>}
      </Panel>
      <Panel title="Compatibility checks" subtitle="Every check must pass before values are compared">
        <ul className="compatibility-list">
          <li><span>Reporting period and actual financial-year label</span><b>Required</b></li>
          <li><span>Same metric definition and statement line item</span><b>Required</b></li>
          <li><span>Matching currency and normalized unit</span><b>Required</b></li>
          <li><span>Matching consolidated or separate scope</span><b>Required</b></li>
          <li><span>Verified source references for both values</span><b>Required</b></li>
        </ul>
      </Panel>
    </div>
  );
}
