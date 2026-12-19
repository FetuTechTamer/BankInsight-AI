import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Landmark, PiggyBank, Wallet, CircleDollarSign, Percent, ChartNoAxesCombined } from "lucide-react";
import { AssetsLineChart, NetProfitBarChart } from "@/components/charts/financial-charts";
import { BankMark, MetricCard, Panel, ViewLink } from "@/components/ui/primitives";
import { BANKS, getMetric, getRecord, percentageChange, YEARS } from "@/data/financial-data";
import { formatBillions, formatPercent } from "@/lib/utils";

export function generateStaticParams() { return BANKS.map((bank) => ({ id: bank.id })); }

export default async function BankDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const bank = BANKS.find((item) => item.id === id);
  if (!bank) notFound();
  const latest = getRecord(bank, 2024);
  const prior = getRecord(bank, 2023);
  const metrics = [
    ["Total assets", latest.assets, percentageChange(latest.assets, prior.assets), <Landmark size={17} />],
    ["Total deposits", latest.deposits, percentageChange(latest.deposits, prior.deposits), <PiggyBank size={17} />],
    ["Total loans", latest.loans, percentageChange(latest.loans, prior.loans), <Wallet size={17} />],
    ["Net profit", getMetric(latest, "netProfit"), percentageChange(getMetric(latest, "netProfit"), getMetric(prior, "netProfit")), <CircleDollarSign size={17} />],
    ["ROA", getMetric(latest, "roa"), percentageChange(getMetric(latest, "roa"), getMetric(prior, "roa")), <Percent size={17} />],
    ["ROE", getMetric(latest, "roe"), percentageChange(getMetric(latest, "roe"), getMetric(prior, "roe")), <ChartNoAxesCombined size={17} />],
  ] as const;
  return <div className="page-stack">
    <Link href="/banks" className="back-link"><ArrowLeft size={15} /> All banks</Link>
    <div className="bank-detail-heading"><BankMark initials={bank.initials} color={bank.color} size="large" /><div><div className="eyebrow">BANK PROFILE · SAMPLE DATA</div><h2>{bank.name}</h2><p>{bank.description}</p></div><span className="status-pill"><i /> Reporting complete</span></div>
    <div className="demo-banner"><span className="demo-banner-icon"><CircleDollarSign size={16} /></span><span>Fictional bank figures for demonstration purposes only.</span><span className="banner-year">FY 2024</span></div>
    <div className="metrics-grid">{metrics.map(([title, value, change, icon]) => <MetricCard key={title} title={title} value={value} change={change} icon={icon} />)}</div>
    <div className="chart-grid chart-grid-main"><Panel title="Asset performance" subtitle="Total assets over three reporting years" action={<span className="panel-unit">ETB billions</span>}><div className="chart-area"><AssetsLineChart banks={[bank]} /></div></Panel><Panel title="Net profit comparison" subtitle="FY 2024 · ETB billions"><div className="chart-area"><NetProfitBarChart banks={[bank]} /></div></Panel></div>
    <Panel title="Three-year financial summary" subtitle="Selected financial figures, ETB billions"><div className="table-scroll"><table className="data-table"><thead><tr><th>Metric</th>{YEARS.map((year) => <th key={year} className="numeric">{year}</th>)}</tr></thead><tbody>{[["Total assets", "assets"], ["Total deposits", "deposits"], ["Total loans", "loans"], ["Revenue", "revenue"], ["Net profit", "netProfit"]].map(([label, key]) => <tr key={key}><td>{label}</td>{YEARS.map((year) => <td className="numeric" key={year}>{formatBillions(getMetric(getRecord(bank, year), key as "assets" | "deposits" | "loans" | "revenue" | "netProfit"))}</td>)}</tr>)}<tr><td>ROA</td>{YEARS.map((year) => <td className="numeric" key={year}>{formatPercent(getMetric(getRecord(bank, year), "roa"))}</td>)}</tr><tr><td>ROE</td>{YEARS.map((year) => <td className="numeric" key={year}>{formatPercent(getMetric(getRecord(bank, year), "roe"))}</td>)}</tr><tr><td>Loan-to-deposit ratio</td>{YEARS.map((year) => <td className="numeric" key={year}>{formatPercent(getMetric(getRecord(bank, year), "loanToDeposit"))}</td>)}</tr></tbody></table></div></Panel>
    <div className="detail-actions"><ViewLink href="/statements">Explore financial statements</ViewLink><ViewLink href="/comparison">Compare banks</ViewLink></div>
  </div>;
}
