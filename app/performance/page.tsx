"use client";

import { Activity, CircleDollarSign, Landmark, Percent, PiggyBank, Wallet } from "lucide-react";
import { useMemo, useState } from "react";
import { AssetsLineChart, LoanDepositChart, NetProfitBarChart } from "@/components/charts/financial-charts";
import { useFinancialYear } from "@/components/layout/year-context";
import { MetricCard, PageIntro, Panel } from "@/components/ui/primitives";
import { BANKS, getMetric, getRecord, percentageChange, YEARS } from "@/data/financial-data";
import type { FinancialYear } from "@/types";
import { formatBillions, formatPercent } from "@/lib/utils";

export default function PerformancePage() {
  const { year, setYear } = useFinancialYear();
  const [bankId, setBankId] = useState("all");
  const banks = useMemo(() => bankId === "all" ? BANKS : BANKS.filter((bank) => bank.id === bankId), [bankId]);
  const recordSet = banks.map((bank) => getRecord(bank, year));
  const previousSet = year === 2022 ? null : banks.map((bank) => getRecord(bank, (year - 1) as FinancialYear));
  const total = (key: "assets" | "deposits" | "loans") => recordSet.reduce((sum, record) => sum + record[key], 0);
  const prevTotal = (key: "assets" | "deposits" | "loans") => previousSet?.reduce((sum, record) => sum + record[key], 0) ?? 0;
  const profit = recordSet.reduce((sum, record) => sum + getMetric(record, "netProfit"), 0);
  const prevProfit = previousSet?.reduce((sum, record) => sum + getMetric(record, "netProfit"), 0) ?? 0;
  const average = (key: "roa" | "roe") => recordSet.reduce((sum, record) => sum + getMetric(record, key), 0) / recordSet.length;
  const previousAverage = (key: "roa" | "roe") => previousSet ? previousSet.reduce((sum, record) => sum + getMetric(record, key), 0) / previousSet.length : 0;
  const metrics = [
    { title: "Total assets", value: total("assets"), change: previousSet ? percentageChange(total("assets"), prevTotal("assets")) : null, icon: <Landmark size={17} /> },
    { title: "Total deposits", value: total("deposits"), change: previousSet ? percentageChange(total("deposits"), prevTotal("deposits")) : null, icon: <PiggyBank size={17} /> },
    { title: "Total loans", value: total("loans"), change: previousSet ? percentageChange(total("loans"), prevTotal("loans")) : null, icon: <Wallet size={17} /> },
    { title: "Net profit", value: profit, change: previousSet ? percentageChange(profit, prevProfit) : null, icon: <CircleDollarSign size={17} /> },
    { title: "Average ROA", value: average("roa"), change: previousSet ? percentageChange(average("roa"), previousAverage("roa")) : null, icon: <Percent size={17} /> },
    { title: "Average ROE", value: average("roe"), change: previousSet ? percentageChange(average("roe"), previousAverage("roe")) : null, icon: <Activity size={17} /> },
  ];
  return <div className="page-stack">
    <PageIntro eyebrow="ANALYTICS" title="Financial performance" description="Explore growth, profitability, and balance-sheet trends across your portfolio." />
    <div className="filter-toolbar"><span className="filter-label">ANALYSIS FILTERS</span><label>Financial year<select value={year} onChange={(event) => setYear(Number(event.target.value) as FinancialYear)}>{YEARS.map((item) => <option key={item}>{item}</option>)}</select></label><label>Institution<select value={bankId} onChange={(event) => setBankId(event.target.value)}><option value="all">All banks</option>{BANKS.map((bank) => <option key={bank.id} value={bank.id}>{bank.name}</option>)}</select></label><span className="filter-count">{banks.length} {banks.length === 1 ? "bank" : "banks"} selected</span></div>
    <div className="metrics-grid">{metrics.map((metric) => <MetricCard key={metric.title} {...metric} />)}</div>
    <div className="chart-grid chart-grid-three"><Panel title="Assets growth analysis" subtitle="Annual total assets · ETB billions"><div className="chart-area chart-area-short"><AssetsLineChart banks={banks} /></div></Panel><Panel title="Net profit comparison" subtitle={`FY ${year} · ETB billions`}><div className="chart-area chart-area-short"><NetProfitBarChart year={year} banks={banks} /></div></Panel><Panel title="Revenue vs. expenses" subtitle={`FY ${year} · ETB billions`}><div className="chart-area chart-area-short"><NetProfitBarChart year={year} banks={banks} grouped /></div></Panel></div>
    <div className="chart-grid chart-grid-two"><Panel title="Loan and deposit analysis" subtitle="Loan-to-deposit ratio across reporting years"><div className="chart-area chart-area-short"><LoanDepositChart banks={banks} /></div></Panel><Panel title="Profitability by institution" subtitle={`Returns and growth · FY ${year}`}><div className="table-scroll"><table className="data-table compact-table"><thead><tr><th>Bank</th><th className="numeric">Revenue</th><th className="numeric">ROA</th><th className="numeric">ROE</th></tr></thead><tbody>{banks.map((bank) => { const record = getRecord(bank, year); return <tr key={bank.id}><td><span className="table-bank"><i style={{ background: bank.color }} />{bank.name}</span></td><td className="numeric">{formatBillions(record.revenue)}</td><td className="numeric">{formatPercent(getMetric(record, "roa"))}</td><td className="numeric">{formatPercent(getMetric(record, "roe"))}</td></tr>; })}</tbody></table></div></Panel></div>
    <div className="footnote">Metrics are calculated from illustrative sample figures. Year-over-year comparisons use the preceding reporting year.</div>
  </div>;
}
