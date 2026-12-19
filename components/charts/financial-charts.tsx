"use client";

import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { BANKS, getMetric, getRecord, YEARS } from "@/data/financial-data";
import type { Bank, FinancialYear, MetricKey } from "@/types";

const colors = BANKS.map((bank) => bank.color);
const tooltipStyle = { borderRadius: 10, border: "1px solid #e8ebf2", boxShadow: "0 8px 24px #17255412", fontSize: 12 };
const axisStyle = { fill: "#8a91a1", fontSize: 11 };

export function AssetsLineChart({ banks = BANKS }: { year?: FinancialYear; banks?: Bank[] }) {
  const data = YEARS.map((financialYear) => {
    const row: Record<string, string | number> = { year: financialYear };
    banks.forEach((bank) => { row[bank.id] = getRecord(bank, financialYear).assets; });
    return row;
  });
  return <ResponsiveContainer width="100%" height="100%"><LineChart data={data} margin={{ top: 8, right: 10, bottom: 0, left: -10 }}><CartesianGrid stroke="#eef0f4" vertical={false} /><XAxis dataKey="year" tick={axisStyle} tickLine={false} axisLine={false} /><YAxis tick={axisStyle} tickLine={false} axisLine={false} tickFormatter={(value: number) => `${value}B`} /><Tooltip contentStyle={tooltipStyle} formatter={(value) => [`ETB ${value}B`, "Total assets"]} /><Legend iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 11, paddingTop: 10 }} />{banks.map((bank, index) => <Line key={bank.id} type="monotone" dataKey={bank.id} name={bank.name} stroke={bank.color || colors[index]} strokeWidth={2.5} dot={{ r: 3, strokeWidth: 0 }} activeDot={{ r: 5 }} />)}</LineChart></ResponsiveContainer>;
}

export function NetProfitBarChart({ year = 2024, grouped = false, banks = BANKS }: { year?: FinancialYear; grouped?: boolean; banks?: Bank[] }) {
  const data = banks.map((bank) => ({ bank: bank.name.replace(" Commercial", ""), profit: getMetric(getRecord(bank, year), "netProfit"), revenue: getRecord(bank, year).revenue, expenses: getRecord(bank, year).expenses }));
  return <ResponsiveContainer width="100%" height="100%"><BarChart data={data} margin={{ top: 8, right: 10, bottom: 0, left: -10 }} barGap={grouped ? 5 : 14}><CartesianGrid stroke="#eef0f4" vertical={false} /><XAxis dataKey="bank" tick={axisStyle} tickLine={false} axisLine={false} /><YAxis tick={axisStyle} tickLine={false} axisLine={false} tickFormatter={(value: number) => `${value}B`} /><Tooltip contentStyle={tooltipStyle} formatter={(value) => [`ETB ${Number(value).toFixed(1)}B`]} /><Legend iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 11, paddingTop: 10 }} />{grouped ? <><Bar dataKey="revenue" name="Revenue" fill="#4263eb" radius={[4, 4, 0, 0]} /><Bar dataKey="expenses" name="Expenses" fill="#dbe2ff" radius={[4, 4, 0, 0]} /></> : <Bar dataKey="profit" name="Net profit" radius={[5, 5, 0, 0]}>{data.map((entry, index) => <Cell key={entry.bank} fill={banks[index].color || colors[index]} />)}</Bar>}</BarChart></ResponsiveContainer>;
}

export function LoanDepositChart({ banks = BANKS }: { banks?: Bank[] }) {
  const data = YEARS.map((year) => {
    const row: Record<string, string | number> = { year };
    banks.forEach((bank) => { row[bank.id] = getMetric(getRecord(bank, year), "loanToDeposit"); });
    return row;
  });
  return <ResponsiveContainer width="100%" height="100%"><LineChart data={data} margin={{ top: 8, right: 10, bottom: 0, left: -10 }}><CartesianGrid stroke="#eef0f4" vertical={false} /><XAxis dataKey="year" tick={axisStyle} tickLine={false} axisLine={false} /><YAxis tick={axisStyle} tickLine={false} axisLine={false} domain={[50, 80]} tickFormatter={(value: number) => `${value}%`} /><Tooltip contentStyle={tooltipStyle} formatter={(value) => [`${Number(value).toFixed(1)}%`, "Loan-to-deposit"]} /><Legend iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 11, paddingTop: 10 }} />{banks.map((bank, index) => <Line key={bank.id} type="monotone" dataKey={bank.id} name={bank.name} stroke={bank.color || colors[index]} strokeWidth={2.5} dot={{ r: 3, strokeWidth: 0 }} />)}</LineChart></ResponsiveContainer>;
}

export function AssetDonutChart({ year = 2024 }: { year?: FinancialYear }) {
  const data = BANKS.map((bank) => ({ name: bank.name, value: getRecord(bank, year).assets }));
  return <div className="donut-layout"><div className="donut-chart"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={data} dataKey="value" nameKey="name" innerRadius="68%" outerRadius="92%" paddingAngle={4} stroke="none">{data.map((entry, index) => <Cell key={entry.name} fill={colors[index]} />)}</Pie><Tooltip contentStyle={tooltipStyle} formatter={(value) => [`ETB ${value}B`, "Assets"]} /></PieChart></ResponsiveContainer><div className="donut-center"><strong>{data.reduce((sum, item) => sum + item.value, 0)}B</strong><span>ETB assets</span></div></div><div className="donut-legend">{data.map((item, index) => <div key={item.name} className="donut-legend-row"><span className="legend-name"><i style={{ background: colors[index] }} />{item.name}</span><b>{item.value}B</b></div>)}</div></div>;
}

export function ComparisonBarChart({ banks, year, metric = "assets" }: { banks: Bank[]; year: FinancialYear; metric?: MetricKey }) {
  const data = [{ metric: metricsLabel(metric), ...Object.fromEntries(banks.map((bank) => [bank.id, getMetric(getRecord(bank, year), metric)])) }];
  return <ResponsiveContainer width="100%" height="100%"><BarChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -10 }} barGap={7}><CartesianGrid stroke="#eef0f4" vertical={false} /><XAxis dataKey="metric" tick={axisStyle} tickLine={false} axisLine={false} /><YAxis tick={axisStyle} tickLine={false} axisLine={false} tickFormatter={(value: number) => metric === "roa" || metric === "roe" || metric === "loanToDeposit" ? `${value}%` : `${value}B`} /><Tooltip contentStyle={tooltipStyle} formatter={(value) => [metric === "roa" || metric === "roe" || metric === "loanToDeposit" ? `${Number(value).toFixed(1)}%` : `ETB ${Number(value).toFixed(1)}B`]} /><Legend iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 11, paddingTop: 10 }} />{banks.map((bank) => <Bar key={bank.id} dataKey={bank.id} name={bank.name} fill={bank.color} radius={[4, 4, 0, 0]} />)}</BarChart></ResponsiveContainer>;
}

function metricsLabel(metric: MetricKey): string {
  return ({ assets: "Assets · ETB B", deposits: "Deposits · ETB B", loans: "Loans · ETB B", revenue: "Revenue · ETB B", netProfit: "Net profit · ETB B", roa: "ROA · %", roe: "ROE · %", loanToDeposit: "Loan / deposit · %" })[metric];
}
