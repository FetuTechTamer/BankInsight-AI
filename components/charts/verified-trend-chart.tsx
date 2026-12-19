"use client";

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { financialRepository } from "@/services/financial-repository";
import { hasVerifiedSource, toDisplayValue } from "@/data/financial-calculations";
import type { DisplayUnit, FinancialMetric } from "@/types";
import { EmptyEvidence, SourceCitation } from "@/components/ui/financial-data";

export function VerifiedTrendChart({
  metrics,
  metricCode,
  unit,
}: {
  metrics: readonly FinancialMetric[];
  metricCode: string;
  unit: DisplayUnit;
}) {
  const banks = financialRepository.listBanks();
  const periods = financialRepository.listPeriods();
  const reports = financialRepository.listReports();
  const references = financialRepository.listSourceReferences();
  const points = metrics.filter((metric) => metric.metricCode === metricCode
    && hasVerifiedSource(metric, reports, references)
    && periods.some((period) => period.id === metric.periodId && period.verificationStatus === "verified"));

  if (!points.length) return <EmptyEvidence title="Trend unavailable" description="No verified values with traceable sources match these filters." />;

  const rows = new Map<number, Record<string, string | number>>();
  for (const point of points) {
    const period = periods.find((item) => item.id === point.periodId);
    const value = toDisplayValue(point, unit);
    if (!period || value === null) continue;
    const row = rows.get(period.filenameYear) ?? { year: String(period.filenameYear) };
    row[point.bankId] = value;
    rows.set(period.filenameYear, row);
  }
  const data = [...rows.entries()].sort(([left], [right]) => left - right).map(([, row]) => row);
  if (!data.length) return <EmptyEvidence title="Unit conversion unavailable" description="These verified values cannot be displayed in the selected unit." />;

  return (
    <>
      <div className="verified-chart" role="img" aria-label="Verified financial values over reporting years">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid stroke="#edf0f5" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="year" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: "#8792a3" }} />
            <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 9, fill: "#8792a3" }} width={52} />
            <Tooltip />
            <Legend iconType="circle" wrapperStyle={{ fontSize: 10 }} />
            {banks.map((bank) => (
              <Line
                key={bank.id}
                type="monotone"
                dataKey={bank.id}
                name={bank.name}
                stroke={bank.color}
                strokeWidth={2.5}
                dot={{ r: 3 }}
                activeDot={{ r: 5 }}
                connectNulls={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="chart-sources">{points.map((point) => <SourceCitation key={point.id} metric={point} />)}</div>
    </>
  );
}
