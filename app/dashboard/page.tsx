"use client";

import { ArrowDownToLine, ArrowUpRight, Landmark, Percent, PiggyBank, Wallet, ChartNoAxesCombined, CircleDollarSign } from "lucide-react";
import { AssetDonutChart, AssetsLineChart, LoanDepositChart, NetProfitBarChart } from "@/components/charts/financial-charts";
import { BankMark, GrowthTag, MetricCard, PageIntro, Panel, ViewLink } from "@/components/ui/primitives";
import { useFinancialYear } from "@/components/layout/year-context";
import { BANKS, getMetric, getRecord, percentageChange } from "@/data/financial-data";
import { formatBillions } from "@/lib/utils";

export default function DashboardPage() {
  const { year } = useFinancialYear();
  const current = BANKS.map((bank) => getRecord(bank, year));
  const previous = year === 2022 ? null : BANKS.map((bank) => getRecord(bank, (year - 1) as 2022 | 2023 | 2024));
  const sum = (rows: typeof current, key: "assets" | "deposits" | "loans" | "revenue") => rows.reduce((total, row) => total + row[key], 0);
  const totalProfit = (rows: typeof current) => rows.reduce((total, row) => total + getMetric(row, "netProfit"), 0);
  const averageMetric = (rows: typeof current, key: "roa" | "roe") => rows.reduce((total, row) => total + getMetric(row, key), 0) / rows.length;
  const change = (currentValue: number, previousValue: number | undefined) => previousValue === undefined ? null : percentageChange(currentValue, previousValue);
  const metrics = [
    { title: "Total assets", value: sum(current, "assets"), change: change(sum(current, "assets"), previous ? sum(previous, "assets") : undefined), icon: <Landmark size={17} /> },
    { title: "Total deposits", value: sum(current, "deposits"), change: change(sum(current, "deposits"), previous ? sum(previous, "deposits") : undefined), icon: <PiggyBank size={17} /> },
    { title: "Total loans", value: sum(current, "loans"), change: change(sum(current, "loans"), previous ? sum(previous, "loans") : undefined), icon: <Wallet size={17} /> },
    { title: "Net profit", value: totalProfit(current), change: change(totalProfit(current), previous ? totalProfit(previous) : undefined), icon: <CircleDollarSign size={17} /> },
    { title: "Average ROA", value: averageMetric(current, "roa"), change: change(averageMetric(current, "roa"), previous ? averageMetric(previous, "roa") : undefined), icon: <Percent size={17} /> },
    { title: "Average ROE", value: averageMetric(current, "roe"), change: change(averageMetric(current, "roe"), previous ? averageMetric(previous, "roe") : undefined), icon: <ChartNoAxesCombined size={17} /> },
  ];
  return <div className="page-stack">
    <div className="demo-banner"><span className="demo-banner-icon"><CircleDollarSign size={16} /></span><span><b>Demonstration data</b> — fictional figures for product preview only. Not actual bank financial information.</span><span className="banner-year">FY {year}</span></div>
    <PageIntro eyebrow={`OVERVIEW · ${year}`} title="Good morning, Abebe" description="Here’s how your banking portfolio performed this year." action={<button className="button button-secondary" onClick={() => window.print()}><ArrowDownToLine size={16} /> Export overview</button>} />
    <div className="metrics-grid">{metrics.map((metric) => <MetricCard key={metric.title} {...metric} />)}</div>
    <div className="chart-grid chart-grid-main">
      <Panel title="Total assets" subtitle="Three-year trend across your portfolio" action={<span className="panel-unit">ETB billions</span>}><div className="chart-area"><AssetsLineChart /></div></Panel>
      <Panel title="Net profit" subtitle={`Bank comparison · FY ${year}`} action={<span className="panel-unit">ETB billions</span>}><div className="chart-area"><NetProfitBarChart year={year} /></div></Panel>
    </div>
    <div className="chart-grid chart-grid-three">
      <Panel title="Revenue vs. expenses" subtitle={`FY ${year} · ETB billions`}><div className="chart-area chart-area-short"><NetProfitBarChart year={year} grouped /></div></Panel>
      <Panel title="Loan-to-deposit ratio" subtitle="Healthy range: 60–80%"><div className="chart-area chart-area-short"><LoanDepositChart /></div></Panel>
      <Panel title="Asset distribution" subtitle={`Share of combined assets · FY ${year}`}><div className="chart-area chart-area-short"><AssetDonutChart year={year} /></div></Panel>
    </div>
    <Panel title="Bank overview" subtitle="A snapshot of each institution’s latest reported year" action={<ViewLink href="/banks">All banks</ViewLink>}>
      <div className="bank-overview-list">{BANKS.map((bank) => { const record = getRecord(bank, year); const growth = year === 2022 ? null : percentageChange(record.assets, getRecord(bank, (year - 1) as 2022 | 2023 | 2024).assets); return <div className="bank-overview-row" key={bank.id}><BankMark initials={bank.initials} color={bank.color} /><div className="bank-name-cell"><b>{bank.name}</b><span>Commercial banking</span></div><div className="bank-stat"><span>Total assets</span><b>ETB {formatBillions(record.assets)}</b></div><div className="bank-stat"><span>Total deposits</span><b>ETB {formatBillions(record.deposits)}</b></div><div className="bank-stat"><span>Net profit</span><b>ETB {formatBillions(getMetric(record, "netProfit"))}</b></div><GrowthTag value={growth} /><ViewLink href={`/banks/${bank.id}`} /></div>; })}</div>
    </Panel>
    <div className="footnote"><ArrowUpRight size={13} /> All values in this dashboard are illustrative demo data. Currency: Ethiopian Birr (ETB).</div>
  </div>;
}
