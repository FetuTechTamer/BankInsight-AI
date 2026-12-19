"use client";

import { useMemo, useState } from "react";
import { FileSpreadsheet } from "lucide-react";
import { useFinancialYear } from "@/components/layout/year-context";
import { PageIntro, Panel } from "@/components/ui/primitives";
import { BANKS, getMetric, getRecord, YEARS } from "@/data/financial-data";
import type { FinancialYear, StatementTab } from "@/types";
import { formatBillions } from "@/lib/utils";

const tabs: StatementTab[] = ["Income Statement", "Balance Sheet", "Cash Flow"];

export default function StatementsPage() {
  const [bankId, setBankId] = useState(BANKS[0].id);
  const { year, setYear } = useFinancialYear();
  const [tab, setTab] = useState<StatementTab>("Income Statement");
  const bank = BANKS.find((item) => item.id === bankId) ?? BANKS[0];
  const record = getRecord(bank, year);
  const profit = getMetric(record, "netProfit");
  const rows = useMemo(() => {
    if (tab === "Income Statement") return [
      ["Interest Income", record.revenue * 0.82], ["Interest Expense", record.expenses * 0.62], ["Net Interest Income", record.revenue * 0.82 - record.expenses * 0.62], ["Operating Income", record.revenue], ["Operating Expenses", record.expenses], ["Profit Before Tax", profit * 1.22], ["Income Tax", profit * 0.22], ["Net Profit", profit],
    ] as [string, number][];
    if (tab === "Balance Sheet") return [
      ["Total Assets", record.assets], ["Cash and Cash Equivalents", record.cash], ["Loans and Advances", record.loans], ["Investment Securities", record.investments], ["Total Liabilities", record.liabilities], ["Customer Deposits", record.deposits], ["Shareholders’ Equity", record.assets - record.liabilities],
    ] as [string, number][];
    return [
      ["Operating Activities", record.operatingCashFlow], ["Investing Activities", record.investingCashFlow], ["Financing Activities", record.financingCashFlow], ["Net Change in Cash", record.operatingCashFlow + record.investingCashFlow + record.financingCashFlow],
    ] as [string, number][];
  }, [record, tab, profit]);
  return <div className="page-stack">
    <PageIntro eyebrow="REPORTING" title="Financial statements" description="Review sample financial statements by institution and reporting period." />
    <div className="filter-toolbar statement-filters"><span className="filter-label">STATEMENT VIEW</span><label>Institution<select value={bankId} onChange={(event) => setBankId(event.target.value)}>{BANKS.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>Financial year<select value={year} onChange={(event) => setYear(Number(event.target.value) as FinancialYear)}>{YEARS.map((item) => <option key={item}>{item}</option>)}</select></label><span className="currency-badge">Currency <b>ETB · billions</b></span></div>
    <Panel title={`${bank.name} · ${year}`} subtitle="Illustrative annual financial statement" action={<span className="sample-pill">SAMPLE DATA</span>}>
      <div className="statement-tabs" role="tablist">{tabs.map((item) => <button key={item} role="tab" aria-selected={tab === item} className={tab === item ? "statement-tab active-tab" : "statement-tab"} onClick={() => setTab(item)}>{item}</button>)}</div>
      <div className="statement-meta"><span><FileSpreadsheet size={16} />{tab}</span><span>Reporting period · January – December {year}</span></div>
      <div className="table-scroll"><table className="data-table statement-table"><thead><tr><th>Account</th><th className="numeric">{year} (ETB B)</th></tr></thead><tbody>{rows.map(([label, amount], index) => <tr key={label} className={(label === "Net Profit" || label === "Total Assets" || label === "Net Change in Cash") ? "statement-total" : ""}><td>{label}{index === rows.length - 1 && tab === "Balance Sheet" ? <span className="account-note">Includes retained earnings and share capital</span> : null}</td><td className="numeric">{formatBillions(amount)}</td></tr>)}</tbody><tfoot><tr><td>Source</td><td className="numeric">Illustrative demo data</td></tr></tfoot></table></div>
    </Panel>
    <div className="footnote">Financial statements are simulated for this frontend demonstration and should not be used for decision-making.</div>
  </div>;
}
