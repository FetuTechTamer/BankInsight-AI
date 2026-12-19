"use client";

import { useState } from "react";
import { Activity, CircleDollarSign, Percent, TrendingUp } from "lucide-react";
import { VerifiedTrendChart } from "@/components/charts/verified-trend-chart";
import { PageIntro, Panel, ReportStatus, SourceCitation } from "@/components/ui/financial-data";
import { useFinancialYear } from "@/components/layout/year-context";
import { calculateGrowth, calculateRatio, hasVerifiedSource, toDisplayValue } from "@/data/financial-calculations";
import { financialRepository } from "@/services/financial-repository";

const primaryCodes = ["total-assets", "customer-deposits", "loans-and-advances", "profit-after-tax"];
const growthInputs: Record<string, string> = {
  "asset-growth": "total-assets",
  "deposit-growth": "customer-deposits",
  "loan-growth": "loans-and-advances",
  "operating-income-growth": "operating-income",
  "profit-growth": "profit-after-tax",
};

export default function PerformancePage() {
  const { year, setYear } = useFinancialYear();
  const [bankId, setBankId] = useState("awash");
  const [trendCode, setTrendCode] = useState("total-assets");
  const banks = financialRepository.listBanks();
  const definitions = financialRepository.listMetricDefinitions();
  const reports = financialRepository.listReports();
  const periods = financialRepository.listPeriods();
  const references = financialRepository.listSourceReferences();
  const metrics = financialRepository.listMetrics();
  const selectedBank = banks.find((bank) => bank.id === bankId);
  const selectedReport = reports.find((report) => report.bankId === bankId && report.filenameYear === year);

  function getReportedMetric(code: string, reportYear = year) {
    return metrics.find((metric) => metric.bankId === bankId
      && metric.metricCode === code
      && metric.periodId === periods.find((period) => period.bankId === bankId && period.filenameYear === reportYear)?.id
      && hasVerifiedSource(metric, reports, references));
  }

  function getMetricForDefinition(code: string) {
    const definition = definitions.find((item) => item.code === code);
    if (!definition) return undefined;
    if (definition.category === "growth") {
      const baseCode = growthInputs[code];
      if (!baseCode || year === 2023) return undefined;
      const current = getReportedMetric(baseCode, year);
      const previous = getReportedMetric(baseCode, (year - 1) as typeof year);
      const currentPeriod = periods.find((period) => period.id === current?.periodId);
      const previousPeriod = periods.find((period) => period.id === previous?.periodId);
      if (!current || !previous || !currentPeriod || !previousPeriod) return undefined;
      return calculateGrowth(current, previous, currentPeriod, previousPeriod, reports, references) ?? undefined;
    }
    if (code === "loan-to-deposit") {
      const loans = getReportedMetric("loans-and-advances");
      const deposits = getReportedMetric("customer-deposits");
      if (!loans || !deposits) return undefined;
      return calculateRatio(loans, deposits, "Loans and advances / customer deposits", "loan-to-deposit", periods, reports, references) ?? getReportedMetric(code);
    }
    return getReportedMetric(code);
  }

  const primaryCards = primaryCodes.map((code) => {
    const definition = definitions.find((item) => item.code === code);
    const metric = getMetricForDefinition(code);
    return {
      label: definition?.label ?? code,
      value: metric ? toDisplayValue(metric, "ETB million") : null,
      unit: "ETB million" as const,
      note: metric?.valueKind === "calculated" ? "Calculated from verified source figures" : "Verified reported value",
      icon: <CircleDollarSign size={17} />,
      metric,
    };
  });
  const trendMetrics = metrics.filter((metric) => metric.bankId === bankId);
  const definitionsForBank = definitions;

  return (
    <div className="page-stack">
      <PageIntro eyebrow={`FILENAME YEAR · ${year}`} title="Financial performance" description="Review source-backed amounts, disclosed ratios, and calculations supported by compatible report inputs." />
      <section className="filter-toolbar dashboard-filters" aria-label="Performance filters">
        <div className="filter-label">VIEW</div>
        <label>Bank<select value={bankId} onChange={(event) => setBankId(event.target.value)} aria-label="Select bank">{banks.map((bank) => <option value={bank.id} key={bank.id}>{bank.name}</option>)}</select></label>
        <label>Filename year<select value={year} onChange={(event) => setYear(Number(event.target.value) as typeof year)} aria-label="Select report filename year">{[2025, 2024, 2023].map((item) => <option value={item} key={item}>{item}</option>)}</select></label>
        <label>Trend metric<select value={trendCode} onChange={(event) => setTrendCode(event.target.value)} aria-label="Select trend metric">{definitions.filter((item) => item.category === "balance-sheet" || item.category === "income").map((item) => <option value={item.code} key={item.code}>{item.label}</option>)}</select></label>
      </section>
      <div className="metrics-grid dashboard-kpis">
        {primaryCards.map((card) => <article className="metric-card" key={card.label}>
          <div className="metric-top"><span className="metric-label">{card.label}</span><span className="metric-icon">{card.icon}</span></div>
          <div className={`metric-value ${card.value === null ? "metric-unavailable" : ""}`}>{card.value === null ? "Not available" : `${card.value.toLocaleString("en-US")} ${card.unit}`}</div>
          <div className="metric-foot">{card.value === null ? "Awaiting verified report data" : card.note}</div>
          {card.metric && <SourceCitation metric={card.metric} />}
        </article>)}
      </div>
      <div className="chart-grid chart-grid-main">
        <Panel title={definitions.find((item) => item.code === trendCode)?.label ?? "Financial trend"} subtitle={`${selectedBank?.name} · Verified reported values only`} action={<span className="panel-unit">ETB million</span>}>
          <VerifiedTrendChart metrics={trendMetrics} metricCode={trendCode} unit="ETB million" />
        </Panel>
        <Panel title="Report verification" subtitle={`Filename year ${year}`}>
          {selectedReport
            ? <div className="source-list-row"><span className="source-file-icon"><Activity size={17} /></span><div><b>{selectedReport.filename}</b><small>Actual reporting label and date remain unverified</small></div><ReportStatus status={selectedReport.status} verificationStatus={selectedReport.verificationStatus} /></div>
            : <div className="empty-evidence"><Activity size={18} /><b>No report record for this selection</b></div>}
          <div className="method-note"><TrendingUp size={16} /><span>Growth is calculated only with verified, consecutive periods using matching definitions, currency, scope, and reporting-window boundaries.</span></div>
        </Panel>
      </div>
      <Panel title="Financial metrics by report" subtitle={`${selectedBank?.name} · Filename year ${year} · Statement wording is preserved when a value is verified`}>
        <div className="table-scroll"><table className="data-table performance-table">
          <thead><tr><th>Metric / reported line item</th><th>Category</th><th>Value</th><th>Original unit</th><th>Type</th><th>Source</th></tr></thead>
          <tbody>{definitionsForBank.map((definition) => {
            const metric = getMetricForDefinition(definition.code);
            const unit = definition.unit === "percent" ? "percent" : "ETB million";
            const value = metric ? toDisplayValue(metric, unit) : null;
            return <tr key={definition.code}>
              <td>{metric?.metricName ?? definition.label}</td><td>{definition.category.replace("-", " ")}</td>
              <td>{value === null ? "Not available" : `${value.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${unit}`}</td>
              <td>{metric?.originalUnit ?? (metric?.valueKind === "calculated" ? "Calculated" : "Not available")}</td>
              <td>{metric?.valueKind ?? "Awaiting evidence"}</td>
              <td>{metric ? <SourceCitation metric={metric} /> : <span className="table-muted">No verified source</span>}</td>
            </tr>;
          })}</tbody>
        </table></div>
      </Panel>
      <div className="chart-grid chart-grid-two">
        <Panel title="Growth calculations" subtitle="Only available when consecutive compatible values exist">
          <div className="method-note"><TrendingUp size={17} /><span>Growth needs two verified annual observations with matching bank, metric definition, currency, statement scope, and fiscal period boundaries.</span></div>
          {year === 2023 ? <div className="empty-evidence"><Activity size={18} /><b>No earlier year in the selected range</b><p>Growth cannot be calculated for the first available reporting year.</p></div> : <div className="performance-ratio-list">{definitions.filter((item) => item.category === "growth").map((definition) => {
            const metric = getMetricForDefinition(definition.code);
            const value = metric ? toDisplayValue(metric, "percent") : null;
            return <div key={definition.code}><span>{definition.label}</span><b>{value === null ? "Not available" : `${value.toFixed(2)}%`}</b>{metric ? <SourceCitation metric={metric} /> : <small>Awaiting two verified periods</small>}</div>;
          })}</div>}
        </Panel>
        <Panel title="Ratios" subtitle="Reported ratios or transparently calculated compatible inputs">
          <div className="method-note"><Percent size={17} /><span>Loan-to-deposit is calculated from verified loans and customer deposits in the same report. ROA and ROE are shown when disclosed or when the source-supported calculation basis is available.</span></div>
          <div className="performance-ratio-list">{definitions.filter((item) => item.category === "ratio").map((definition) => {
            const metric = getMetricForDefinition(definition.code);
            const value = metric ? toDisplayValue(metric, "percent") : null;
            return <div key={definition.code}><span>{definition.label}</span><b>{value === null ? "Not available" : `${value.toFixed(2)}%`}</b>{metric ? <SourceCitation metric={metric} /> : <small>Awaiting verified source inputs</small>}</div>;
          })}</div>
        </Panel>
      </div>
    </div>
  );
}
