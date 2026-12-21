"use client";

import type { ReactNode } from "react";
import { AlertCircle, FileCheck2, FileQuestion } from "lucide-react";
import { useFinancialData } from "@/components/layout/financial-data-provider";
import type { DisplayUnit, FinancialMetric, ReportStatus as ReportProcessingStatus, VerificationStatus } from "@/types";

export function PageIntro({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-intro">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
      {action && <div className="intro-action">{action}</div>}
    </div>
  );
}

export function Panel({
  title,
  subtitle,
  action,
  children,
  className = "",
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel ${className}`}>
      <div className="panel-heading">
        <div>
          <h3>{title}</h3>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function EmptyEvidence({
  title = "No verified figures available",
  description = "Figures and charts will appear after a source report has been added and verified.",
}: {
  title?: string;
  description?: string;
}) {
  return (
    <div className="empty-evidence" role="status">
      <span><FileQuestion size={19} /></span>
      <b>{title}</b>
      <p>{description}</p>
    </div>
  );
}

export function MetricCard({
  label,
  value,
  unit,
  note,
  icon,
  sourceMetric,
}: {
  label: string;
  value: number | null;
  unit: DisplayUnit;
  note?: string;
  icon: ReactNode;
  sourceMetric?: FinancialMetric;
}) {
  const formatted = value === null || !Number.isFinite(value)
    ? "Not available"
    : `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value)} ${unit}`;
  return (
    <article className="metric-card">
      <div className="metric-top">
        <span className="metric-label">{label}</span>
        <span className="metric-icon">{icon}</span>
      </div>
      <div className={`metric-value ${value === null ? "metric-unavailable" : ""}`}>{formatted}</div>
      <div className="metric-foot">{value === null ? "Awaiting verified report data" : note}</div>
      {value !== null && sourceMetric && <SourceCitation metric={sourceMetric} />}
    </article>
  );
}

export function SourceCitation({ metric }: { metric: FinancialMetric }) {
  const { reports } = useFinancialData();
  const citations = metric.sourceReferences.map((reference) => {
    const report = reports.find((item) => item.id === reference.reportId);
    return {
      key: reference.id,
      text: `${report?.filename ?? `Report ${reference.reportId}`} · ${metric.period?.financialYearLabel ?? `filename year ${report?.filenameYear ?? metric.filenameYear}; actual label unavailable`} · ${metric.metricName} · PDF p. ${reference.pdfPage ?? "unavailable"} · printed p. ${reference.printedPage ?? "unavailable"} · ${metric.statementScope}`,
    };
  });
  if (!citations.length) return null;
  return <div className="source-citation">{citations.map((citation) => <span key={citation.key}>{citation.text}</span>)}</div>;
}

export function ReportStatus({ status, verificationStatus }: { status: ReportProcessingStatus; verificationStatus: VerificationStatus }) {
  if (status === "processed" && verificationStatus === "verified") {
    return <span className="report-state report-state-ready"><FileCheck2 size={13} /> Verified</span>;
  }
  if (status === "failed" || verificationStatus === "rejected") {
    return <span className="report-state report-state-error"><AlertCircle size={13} /> Needs attention</span>;
  }
  const label = status === "awaiting-file"
    ? "Awaiting source PDF"
    : status === "uploaded"
      ? "Uploaded · not verified"
      : status === "processing"
        ? "Processing"
        : status === "needs-review" || verificationStatus === "needs-review"
          ? "Needs review"
          : "Needs verification";
  return <span className="report-state report-state-pending"><FileQuestion size={13} /> {label}</span>;
}
