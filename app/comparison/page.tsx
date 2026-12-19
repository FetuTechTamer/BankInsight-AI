"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Check, Medal, Scale } from "lucide-react";
import { ComparisonBarChart } from "@/components/charts/financial-charts";
import { useFinancialYear } from "@/components/layout/year-context";
import { MetricCard, PageIntro, Panel } from "@/components/ui/primitives";
import { BANKS, getMetric, getRecord, percentageChange, YEARS } from "@/data/financial-data";
import type { FinancialYear, MetricKey } from "@/types";
import { formatBillions, formatPercent } from "@/lib/utils";

const metrics: { key: MetricKey; label: string; format: (value: number) => string }[] = [
  { key: "assets", label: "Total assets", format: formatBillions },
  { key: "deposits", label: "Total deposits", format: formatBillions },
  { key: "loans", label: "Total loans", format: formatBillions },
  { key: "revenue", label: "Total revenue", format: formatBillions },
  { key: "netProfit", label: "Net profit", format: formatBillions },
  { key: "roa", label: "Return on assets", format: formatPercent },
  { key: "roe", label: "Return on equity", format: formatPercent },
  { key: "loanToDeposit", label: "Loan-to-deposit ratio", format: formatPercent },
];

export default function ComparisonPage() {
  const { year, setYear } = useFinancialYear();
  const [chartMetric, setChartMetric] = useState<MetricKey>("assets");
  const [selected, setSelected] = useState<string[]>(BANKS.map((bank) => bank.id));
  const banks = useMemo(() => BANKS.filter((bank) => selected.includes(bank.id)), [selected]);
  const toggle = (id: string) => setSelected((value) => value.includes(id) ? value.filter((item) => item !== id) : [...value, id]);
  const rankings = [...banks].sort((a, b) => getMetric(getRecord(b, year), "netProfit") - getMetric(getRecord(a, year), "netProfit"));
  return <div className="page-stack">
    <PageIntro eyebrow="PORTFOLIO ANALYSIS" title="Compare banks" description="Compare performance side by side and identify top performers." />
    <div className="filter-toolbar"><span className="filter-label">COMPARE</span><label>Reporting year<select value={year} onChange={(event) => setYear(Number(event.target.value) as FinancialYear)}>{YEARS.map((item) => <option key={item}>{item}</option>)}</select></label><div className="bank-filter-options">{BANKS.map((bank) => <button key={bank.id} className={`filter-chip ${selected.includes(bank.id) ? "filter-chip-active" : ""}`} onClick={() => toggle(bank.id)}><i style={{ background: bank.color }} />{bank.name}{selected.includes(bank.id) && <Check size={13} />}</button>)}</div></div>
    {banks.length === 0 ? <div className="empty-state"><Scale size={22} /><b>Select a bank to get started</b><span>Choose one or more banks above.</span></div> : <>
      <div className="comparison-cards">{rankings.slice(0, 3).map((bank, index) => { const record = getRecord(bank, year); const growth = year === 2022 ? null : percentageChange(getMetric(record, "netProfit"), getMetric(getRecord(bank, (year - 1) as FinancialYear), "netProfit")); return <div className={`rank-card rank-${index + 1}`} key={bank.id}><div className="rank-label">{index === 0 ? <Medal size={15} /> : <span>0{index + 1}</span>}{index === 0 ? "Profit leader" : `Rank ${index + 1}`}</div><b className="rank-bank">{bank.name}</b><strong>{formatBillions(getMetric(record, "netProfit"))}</strong><span>Net profit · ETB</span><span className={`rank-growth ${growth !== null && growth < 0 ? "rank-down" : ""}`}>{growth === null ? "No prior year available" : <>{growth >= 0 ? <ArrowUp size={13} /> : <ArrowDown size={13} />}{formatPercent(Math.abs(growth))} YoY profit growth</>}</span></div>; })}</div>
      <Panel title="Financial comparison" subtitle={`All metrics · FY ${year}`}><div className="table-scroll"><table className="data-table comparison-table"><thead><tr><th>Metric</th>{banks.map((bank) => <th className="numeric" key={bank.id}>{bank.name}</th>)}</tr></thead><tbody>{metrics.map((metric) => { const values = banks.map((bank) => getMetric(getRecord(bank, year), metric.key)); const max = Math.max(...values); return <tr key={metric.key}><td>{metric.label}</td>{banks.map((bank) => { const value = getMetric(getRecord(bank, year), metric.key); return <td className={`numeric ${value === max && banks.length > 1 ? "best-value" : ""}`} key={bank.id}>{metric.format(value)}{value === max && banks.length > 1 && <span className="best-tag">BEST</span>}</td>; })}</tr>; })}<tr><td>YoY profit growth</td>{banks.map((bank) => { const record = getRecord(bank, year); const growth = year === 2022 ? null : percentageChange(getMetric(record, "netProfit"), getMetric(getRecord(bank, (year - 1) as FinancialYear), "netProfit")); return <td className="numeric" key={bank.id}>{growth === null ? "N/A" : formatPercent(growth)}</td>; })}</tr></tbody></table></div></Panel>
      <Panel title="Grouped bank comparison" subtitle={`Selected metric · FY ${year}`} action={<select className="subtle-select" value={chartMetric} onChange={(event) => setChartMetric(event.target.value as MetricKey)} aria-label="Comparison chart metric">{metrics.map((metric) => <option key={metric.key} value={metric.key}>{metric.label}</option>)}</select>}><div className="chart-area chart-area-short"><ComparisonBarChart banks={banks} year={year} metric={chartMetric} /></div></Panel>
      <Panel title="Performance ranking" subtitle={`Ranked by net profit · FY ${year}`}><div className="ranking-list">{rankings.map((bank, index) => <div className="ranking-row" key={bank.id}><span className="ranking-number">{String(index + 1).padStart(2, "0")}</span><span className="ranking-color" style={{ background: bank.color }} /><b>{bank.name}</b><div className="ranking-bar-track"><span style={{ width: `${(getMetric(getRecord(bank, year), "netProfit") / getMetric(getRecord(rankings[0], year), "netProfit")) * 100}%`, background: bank.color }} /></div><strong>{formatBillions(getMetric(getRecord(bank, year), "netProfit"))}</strong></div>)}</div></Panel>
    </>}
    <div className="footnote">Comparisons use fictional sample data for demonstration only. Year-over-year profit growth is calculated from the selected and preceding year.</div>
  </div>;
}
