"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, ShieldAlert } from "lucide-react";
import { ApiError, ApiLoading } from "@/components/ui/api-state";
import { PageIntro, Panel, SourceCitation } from "@/components/ui/financial-data";
import { useFinancialYear } from "@/components/layout/year-context";
import { useFinancialData } from "@/components/layout/financial-data-provider";
import { compareCompatibility, hasVerifiedSource, toDisplayValue } from "@/data/financial-calculations";
import { apiMetricCode, fetchMetricBatch } from "@/services/financial-api";
import { financialRepository } from "@/services/financial-repository";
import type { FinancialMetric } from "@/types";

export default function ComparisonPage() {
  const { year, setYear } = useFinancialYear();
  const { banks, reports, loading: registryLoading } = useFinancialData();
  const definitions = useMemo(() => financialRepository.listMetricDefinitions(), []);
  const [metricCode, setMetricCode] = useState("total-assets");
  const [leftBankId, setLeftBankId] = useState("awash");
  const [rightBankId, setRightBankId] = useState("cbe");
  const [metrics, setMetrics] = useState<FinancialMetric[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const definition = definitions.find((item) => item.code === metricCode);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetchMetricBatch({
      bankSlugs: [...new Set([leftBankId, rightBankId])],
      filenameYears: [year],
      codes: [apiMetricCode(metricCode)],
    })
      .then((result) => {
        if (active) setMetrics(result);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Could not load comparison data.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [leftBankId, metricCode, reloadToken, rightBankId, year]);

  const references = metrics.flatMap((metric) => metric.sourceReferences);
  const periods = [...new Map(metrics.flatMap((metric) => metric.period ? [[metric.period.id, metric.period] as const] : [])).values()];
  function findMetric(bankId: string): FinancialMetric | undefined {
    const matches = metrics.filter((metric) => metric.bankId === bankId
      && metric.sourceMetricCode === apiMetricCode(metricCode)
      && metric.filenameYear === year
      && !metric.isComparative
      && hasVerifiedSource(metric, reports, references));
    return matches.length === 1 ? matches[0] : undefined;
  }
  const left = findMetric(leftBankId);
  const right = findMetric(rightBankId);
  const compatibility = left && right
    ? compareCompatibility(left, right, periods, reports, references)
    : { compatible: false as const, reason: "Both banks need one unambiguous, verified value for the selected year and metric." };

  if (registryLoading && !banks.length) return <ApiLoading label="Loading the bank registry…" />;

  return (
    <div className="page-stack">
      <PageIntro eyebrow="LIKE-FOR-LIKE ANALYSIS" title="Bank comparison" description="Live metric records are checked for compatible periods, definitions, currencies, units, and statement scopes before comparison." />
      {loading && <ApiLoading label="Loading bank metrics…" />}
      {error && <ApiError message={error} onRetry={() => setReloadToken((token) => token + 1)} />}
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
            const rawCandidate = metrics.find((item) => item.bankId === bankId
              && item.sourceMetricCode === apiMetricCode(metricCode)
              && item.filenameYear === year
              && !item.isComparative);
            const displayUnit = definition?.unit === "percent" ? "percent" : "ETB million";
            const value = compatibility.compatible && metric ? toDisplayValue(metric, displayUnit) : null;
            return <article className="comparison-value" key={bankId}><span style={{ color: bank?.color }}>{bank?.initials}</span><small>{bank?.name}</small><strong>{value === null ? "Not available" : `${value.toLocaleString("en-US")} ${displayUnit}`}</strong><em>{rawCandidate?.verificationStatus === "needs-review" ? "Needs review · amount withheld" : metric?.statementScope ?? "No verified source record"}</em>{compatibility.compatible && metric && <SourceCitation metric={metric} />}</article>;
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
