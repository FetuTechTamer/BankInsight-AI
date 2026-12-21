"use client";

import { useEffect, useMemo, useState } from "react";
import { Activity, CircleDollarSign, FileCheck2, Landmark, PiggyBank, Wallet } from "lucide-react";
import { VerifiedTrendChart } from "@/components/charts/verified-trend-chart";
import { EmptyEvidence, MetricCard, PageIntro, Panel, ReportStatus } from "@/components/ui/financial-data";
import { useFinancialYear } from "@/components/layout/year-context";
import { useFinancialData } from "@/components/layout/financial-data-provider";
import { hasVerifiedSource, toDisplayValue } from "@/data/financial-calculations";
import { financialRepository } from "@/services/financial-repository";
import { apiMetricCode, fetchMetricBatch } from "@/services/financial-api";
import { ApiError, ApiLoading } from "@/components/ui/api-state";
import type { DisplayUnit, FinancialMetric } from "@/types";

const primaryMetrics = [
  { code: "total-assets", icon: <Landmark size={17} /> },
  { code: "customer-deposits", icon: <PiggyBank size={17} /> },
  { code: "loans-and-advances", icon: <Wallet size={17} /> },
  { code: "profit-after-tax", icon: <CircleDollarSign size={17} /> },
];

export default function DashboardPage() {
  const { year, setYear } = useFinancialYear();
  const [bankId, setBankId] = useState("all");
  const [metricCode, setMetricCode] = useState("total-assets");
  const [displayUnit, setDisplayUnit] = useState<DisplayUnit>("ETB million");
  const { banks, reports: allReports, summary, loading: registryLoading } = useFinancialData();
  const definitions = useMemo(() => financialRepository.listMetricDefinitions(), []);
  const reports = allReports.filter((report) =>
    (bankId === "all" || report.bankId === bankId) && report.filenameYear === year);
  const [allMetrics, setAllMetrics] = useState<FinancialMetric[]>([]);
  const [metricsLoading, setMetricsLoading] = useState(true);
  const [metricsError, setMetricsError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const selectedMetric = definitions.find((definition) => definition.code === metricCode) ?? definitions[0];
  const references = allMetrics.flatMap((metric) => metric.sourceReferences);
  const verifiedMetrics = allMetrics.filter((metric) =>
    metric.filenameYear === year && !metric.isComparative
    && hasVerifiedSource(metric, allReports, references));
  const chartMetrics = allMetrics.filter((metric) => metric.metricCode === metricCode);
  const reportCount = reports.length;

  useEffect(() => {
    let active = true;
    const selectedBanks = banks.filter((bank) => bankId === "all" || bank.id === bankId);
    if (!selectedBanks.length) {
      setMetricsLoading(false);
      return () => { active = false; };
    }
    setMetricsLoading(true);
    setMetricsError(null);
    const codes = [...new Set([...primaryMetrics.map((item) => item.code), metricCode].map(apiMetricCode))];
    fetchMetricBatch({
      bankSlugs: selectedBanks.map((bank) => bank.id),
      filenameYears: [2023, 2024, 2025],
      codes,
    })
      .then((result) => {
        if (active) setAllMetrics(result);
      })
      .catch((cause: unknown) => {
        if (active) setMetricsError(cause instanceof Error ? cause.message : "Could not load financial metrics.");
      })
      .finally(() => {
        if (active) setMetricsLoading(false);
      });
    return () => { active = false; };
  }, [banks, bankId, metricCode, reloadToken]);

  const cards = useMemo(() => primaryMetrics.map(({ code, icon }) => {
    const definition = definitions.find((item) => item.code === code);
    const match = verifiedMetrics.find((metric) => {
      return metric.metricCode === code
        && (bankId === "all" || metric.bankId === bankId);
    });
    const unit = definition?.unit === "percent" ? "percent" : displayUnit;
    return {
      label: definition?.label ?? code,
      icon,
      unit,
      value: match ? toDisplayValue(match, unit) : null,
      sourceMetric: match ?? undefined,
    };
  }), [bankId, definitions, displayUnit, verifiedMetrics]);

  function changeMetric(code: string) {
    setMetricCode(code);
    const unit = definitions.find((definition) => definition.code === code)?.unit;
    setDisplayUnit(unit === "percent" ? "percent" : "ETB million");
  }

  if (registryLoading && !banks.length) return <ApiLoading label="Loading the connected bank registry…" />;

  return (
    <div className="page-stack">
      <div className="data-integrity-banner">
        <FileCheck2 size={17} />
        <span><b>Source-first mode</b> — live report and metric records are connected; figures remain unavailable until their source data is verified.</span>
      </div>
      <PageIntro eyebrow={`FILENAME YEAR · ${year}`} title="Banking dashboard" description="Explore annual-report data for Awash Bank, CBE, and Dashen Bank." />
      {metricsLoading && <ApiLoading label="Loading verified financial metrics…" />}
      {metricsError && <ApiError message={metricsError} onRetry={() => setReloadToken((token) => token + 1)} />}
      <section className="filter-toolbar dashboard-filters" aria-label="Dashboard filters">
        <div className="filter-label">FILTERS</div>
        <label>Bank
          <select value={bankId} onChange={(event) => setBankId(event.target.value)} aria-label="Filter by bank">
            <option value="all">All banks</option>
            {banks.map((bank) => <option value={bank.id} key={bank.id}>{bank.name}</option>)}
          </select>
        </label>
        <label>Filename year
          <select value={year} onChange={(event) => setYear(Number(event.target.value) as typeof year)} aria-label="Filter by filename year">
            {[2025, 2024, 2023].map((item) => <option value={item} key={item}>{item}</option>)}
          </select>
        </label>
        <label>Metric
          <select value={metricCode} onChange={(event) => changeMetric(event.target.value)} aria-label="Filter by metric">
            {definitions.map((definition) => <option value={definition.code} key={definition.code}>{definition.label}</option>)}
          </select>
        </label>
        <label>Display unit
          <select value={displayUnit} onChange={(event) => setDisplayUnit(event.target.value as DisplayUnit)} aria-label="Select display unit">
            {selectedMetric?.unit === "percent"
              ? <option value="percent">Percent</option>
              : ["ETB", "ETB thousand", "ETB million", "ETB billion"].map((unit) => <option value={unit} key={unit}>{unit}</option>)}
          </select>
        </label>
      </section>
      <div className="metrics-grid dashboard-kpis">
        {cards.map((card) => <MetricCard key={card.label} {...card} note="Verified annual-report value" />)}
      </div>
      <div className="chart-grid chart-grid-main">
        <Panel title={selectedMetric?.label ?? "Financial trend"} subtitle="Verified reported values only · 2023–2025" action={<span className="panel-unit">{displayUnit}</span>}>
          <VerifiedTrendChart metrics={chartMetrics} metricCode={metricCode} unit={displayUnit} banks={banks} reports={allReports} />
        </Panel>
        <Panel title="Data coverage" subtitle="Report files and evidence currently available">
          <div className="coverage-stat"><span className="coverage-icon"><FileCheck2 size={18} /></span><div><b>{reports.filter((report) => report.status === "processed" && report.verificationStatus === "verified").length} / {reportCount}</b><small>reports verified for {year}</small></div></div>
          <div className="coverage-stat"><span className="coverage-icon coverage-icon-muted"><Activity size={18} /></span><div><b>{summary?.verification_status["needs-review"] ?? 0}</b><small>metric records marked needs-review</small></div></div>
          <div className="coverage-note">Financial-year labels, report dates, page counts, and statement scopes are shown only when recorded; extraction completion is not treated as verification.</div>
        </Panel>
      </div>
      <Panel title="Report sources" subtitle={`${reportCount} registered annual reports for the selected filters`}>
        {reports.length ? <div className="source-list">
          {reports.map((report) => {
            const bank = banks.find((item) => item.id === report.bankId);
            return <div className="source-list-row" key={report.id}>
              <span className="source-bank-mark" style={{ color: bank?.color }}>{bank?.initials}</span>
              <div><b>{report.filename}</b><small>{bank?.name} · filename year {report.filenameYear}</small></div>
              <ReportStatus status={report.status} verificationStatus={report.verificationStatus} />
            </div>;
          })}
        </div> : <EmptyEvidence title="No reports match these filters" />}
      </Panel>
      <p className="footnote"><FileCheck2 size={13} /> Charts and reported values will only appear with a verified PDF page reference. No missing value is treated as zero.</p>
    </div>
  );
}
