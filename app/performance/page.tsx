"use client";

import { useEffect, useMemo, useState } from "react";
import { Activity, CircleDollarSign, Percent, TrendingUp } from "lucide-react";
import { VerifiedTrendChart } from "@/components/charts/verified-trend-chart";
import { ApiError, ApiLoading } from "@/components/ui/api-state";
import { PageIntro, Panel, ReportStatus, SourceCitation } from "@/components/ui/financial-data";
import { useFinancialYear } from "@/components/layout/year-context";
import { useFinancialData } from "@/components/layout/financial-data-provider";
import { calculateGrowth, calculateRatio, hasVerifiedSource, toDisplayValue } from "@/data/financial-calculations";
import { apiMetricCode, fetchIndicators, fetchMetricBatch, type ApiIndicator } from "@/services/financial-api";
import { financialRepository } from "@/services/financial-repository";
import type { FinancialMetric, FinancialYear } from "@/types";

const primaryCodes = ["total-assets", "customer-deposits", "loans-and-advances", "profit-after-tax"];
const growthInputs: Record<string, string> = {
  "asset-growth": "total-assets",
  "deposit-growth": "customer-deposits",
  "loan-growth": "loans-and-advances",
  "operating-income-growth": "operating-income",
  "profit-growth": "profit-after-tax",
};
const indicatorCodes: Record<string, string> = {
  roa: "return_on_assets",
  roe: "return_on_equity",
  "net-interest-margin": "net_interest_margin",
  "capital-adequacy-ratio": "capital_adequacy_ratio",
  "non-performing-loan-ratio": "non_performing_loan_ratio",
};

export default function PerformancePage() {
  const { year, setYear } = useFinancialYear();
  const { banks, reports, loading: registryLoading } = useFinancialData();
  const [bankId, setBankId] = useState("awash");
  const [trendCode, setTrendCode] = useState("total-assets");
  const [metrics, setMetrics] = useState<FinancialMetric[]>([]);
  const [indicators, setIndicators] = useState<ApiIndicator[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const definitions = useMemo(() => financialRepository.listMetricDefinitions(), []);
  const selectedBank = banks.find((bank) => bank.id === bankId);
  const selectedReport = reports.find((report) => report.bankId === bankId && report.filenameYear === year);
  const references = metrics.flatMap((metric) => metric.sourceReferences);
  const periods = [...new Map(metrics.flatMap((metric) => metric.period ? [[metric.period.id, metric.period] as const] : []).map(([id, period]) => [id, period])).values()];

  useEffect(() => {
    if (!selectedBank) return;
    let active = true;
    setLoading(true);
    setError(null);
    const currentYear = year as FinancialYear;
    const codes = [...new Set(definitions.map((definition) => apiMetricCode(definition.code)))];
    Promise.all([
      fetchMetricBatch({
        bankSlugs: [selectedBank.id],
        filenameYears: [2023, 2024, 2025],
        codes: [...new Set([...codes, apiMetricCode(trendCode)])],
      }),
      fetchIndicators(selectedBank.id, currentYear),
    ])
      .then(([nextMetrics, nextIndicators]) => {
        if (!active) return;
        setMetrics(nextMetrics);
        setIndicators(nextIndicators);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Could not load financial performance data.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [definitions, selectedBank, year, trendCode, reloadToken]);

  const currentReportMetrics = metrics.filter((metric) =>
    metric.filenameYear === year && !metric.isComparative);
  const trendMetrics = metrics.filter((metric) => metric.metricCode === trendCode);

  function getReportedMetric(code: string, reportYear: FinancialYear = year) {
    const sourceCode = apiMetricCode(code);
    const metric = metrics.find((item) => item.filenameYear === reportYear
      && !item.isComparative
      && item.sourceMetricCode === sourceCode
      && hasVerifiedSource(item, reports, references));
    return metric;
  }

  function getMetricForDefinition(code: string): FinancialMetric | undefined {
    const definition = definitions.find((item) => item.code === code);
    if (!definition) return undefined;
    if (definition.category === "growth") {
      const baseCode = growthInputs[code];
      if (!baseCode || year === 2023) return undefined;
      const current = getReportedMetric(baseCode, year);
      const previous = getReportedMetric(baseCode, (year - 1) as FinancialYear);
      const currentPeriod = periods.find((period) => period.id === current?.periodId);
      const previousPeriod = periods.find((period) => period.id === previous?.periodId);
      if (!current || !previous || !currentPeriod || !previousPeriod) return undefined;
      return calculateGrowth(current, previous, currentPeriod, previousPeriod, reports, references) ?? undefined;
    }
    if (code === "loan-to-deposit") {
      const loans = getReportedMetric("loans-and-advances");
      const deposits = getReportedMetric("customer-deposits");
      if (!loans || !deposits) return undefined;
      return calculateRatio(loans, deposits, "Loans and advances / customer deposits", "loan-to-deposit", periods, reports, references) ?? undefined;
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

  function displayValue(metric: FinancialMetric | undefined, unit: "ETB million" | "percent") {
    if (!metric || !hasVerifiedSource(metric, reports, references)) return null;
    return toDisplayValue(metric, unit);
  }

  function verificationLabel(code: string): string {
    const metric = currentReportMetrics.find((item) => item.sourceMetricCode === apiMetricCode(code));
    if (!metric) return "No source record";
    return metric.verificationStatus === "verified" ? "Verified"
      : metric.verificationStatus === "needs-review" ? "Needs review"
        : metric.verificationStatus === "pending" ? "Pending verification"
          : "Unavailable";
  }

  const trendDefinition = definitions.find((item) => item.code === trendCode);

  if (registryLoading && !banks.length) return <ApiLoading label="Loading the bank registry…" />;

  return (
    <div className="page-stack">
      <PageIntro eyebrow={`FILENAME YEAR · ${year}`} title="Financial performance" description="Live report metrics and indicators; raw amounts stay withheld until report evidence is verified." />
      {loading && <ApiLoading label="Loading report metrics and indicators…" />}
      {error && <ApiError message={error} onRetry={() => setReloadToken((token) => token + 1)} />}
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
        <Panel title={trendDefinition?.label ?? "Financial trend"} subtitle={`${selectedBank?.name ?? "Selected bank"} · Verified reported values only`} action={<span className="panel-unit">ETB million</span>}>
          <VerifiedTrendChart metrics={trendMetrics} metricCode={trendCode} unit="ETB million" banks={banks} reports={reports} />
        </Panel>
        <Panel title="Report verification" subtitle={`Filename year ${year}`}>
          {selectedReport
            ? <div className="source-list-row"><span className="source-file-icon"><Activity size={17} /></span><div><b>{selectedReport.filename}</b><small>{selectedReport.pageCount ?? "Page count unavailable"} PDF pages · financial-year label {selectedReport.financialYearLabel ?? "not verified"}</small></div><ReportStatus status={selectedReport.status} verificationStatus={selectedReport.verificationStatus} /></div>
            : <div className="empty-evidence"><Activity size={18} /><b>No report record for this selection</b></div>}
          <div className="method-note"><TrendingUp size={16} /><span>Growth is calculated only with verified, consecutive periods using matching definitions, currency, scope, and reporting-window boundaries.</span></div>
        </Panel>
      </div>
      <Panel title="Financial metrics by report" subtitle={`${selectedBank?.name ?? "Selected bank"} · Filename year ${year} · Unverified amounts are not displayed`}>
        <div className="table-scroll"><table className="data-table performance-table">
          <thead><tr><th>Metric / reported line item</th><th>Category</th><th>Value</th><th>Original unit</th><th>Verification</th><th>Source</th></tr></thead>
          <tbody>{definitions.map((definition) => {
            const metric = currentReportMetrics.find((item) => item.sourceMetricCode === apiMetricCode(definition.code));
            const value = displayValue(metric, definition.unit === "percent" ? "percent" : "ETB million");
            return <tr key={definition.code}>
              <td>{metric?.metricName ?? definition.label}</td><td>{definition.category.replace("-", " ")}</td>
              <td>{value === null ? (metric?.verificationStatus === "needs-review" ? "Needs review" : "Not available") : `${value.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${definition.unit}`}</td>
              <td>{metric?.originalUnit ?? "Not recorded"}</td>
              <td>{verificationLabel(definition.code)}</td>
              <td>{metric ? <SourceCitation metric={metric} /> : <span className="table-muted">No source record</span>}</td>
            </tr>;
          })}</tbody>
        </table></div>
      </Panel>
      <div className="chart-grid chart-grid-two">
        <Panel title="Growth calculations" subtitle="Only available when consecutive compatible values exist">
          <div className="method-note"><TrendingUp size={17} /><span>Growth needs two verified annual observations with matching bank, metric definition, currency, statement scope, and fiscal period boundaries.</span></div>
          {year === 2023 ? <div className="empty-evidence"><Activity size={18} /><b>No earlier year in the selected range</b><p>Growth cannot be calculated for the first available reporting year.</p></div> : <div className="performance-ratio-list">{definitions.filter((item) => item.category === "growth").map((definition) => {
            const metric = getMetricForDefinition(definition.code);
            const value = displayValue(metric, "percent");
            return <div key={definition.code}><span>{definition.label}</span><b>{value === null ? "Not available" : `${value.toFixed(2)}%`}</b>{metric ? <SourceCitation metric={metric} /> : <small>Awaiting two verified periods</small>}</div>;
          })}</div>}
        </Panel>
        <Panel title="Ratios" subtitle="Backend indicators are shown only when their inputs are verified">
          <div className="method-note"><Percent size={17} /><span>Unavailable or review-required inputs do not produce displayable ratios, even if a provisional calculation exists in the API.</span></div>
          <div className="performance-ratio-list">{definitions.filter((item) => item.category === "ratio").map((definition) => {
            const metric = getMetricForDefinition(definition.code);
            const indicator = indicators.find((item) => item.code === (indicatorCodes[definition.code] ?? definition.code.replaceAll("-", "_")));
            const value = displayValue(metric, "percent");
            const label = value !== null ? `${value.toFixed(2)}%`
              : indicator?.verification_status === "needs-review" ? "Needs review"
                : "Not available";
            return <div key={definition.code}><span>{definition.label}</span><b>{label}</b>{metric ? <SourceCitation metric={metric} /> : <small>{indicator?.reason ?? "Awaiting verified source inputs"}</small>}</div>;
          })}</div>
        </Panel>
      </div>
    </div>
  );
}
