"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, FileText } from "lucide-react";
import { PageIntro, Panel, ReportStatus } from "@/components/ui/financial-data";
import { ApiLoading } from "@/components/ui/api-state";
import { useFinancialData } from "@/components/layout/financial-data-provider";

export default function BankProfilePage() {
  const { id } = useParams<{ id: string }>();
  const { banks, reports, loading } = useFinancialData();
  const bank = banks.find((item) => item.id === id);
  if (loading && !banks.length) return <ApiLoading label="Loading the bank profile…" />;
  if (!bank) return <div className="empty-evidence" role="status"><b>Bank not found</b><p>Check that the bank is present in the connected registry.</p></div>;

  const bankReports = reports.filter((report) => report.bankId === bank.id);
  const statementsCount = bankReports.reduce((count, report) => count + report.statementsCount, 0);
  const metricsCount = bankReports.reduce((count, report) => count + report.metricsCount, 0);
  const verifiedReports = bankReports.filter((report) => report.verificationStatus === "verified").length;

  return (
    <div className="page-stack">
      <Link href="/banks" className="back-link"><ArrowLeft size={14} /> All banks</Link>
      <PageIntro eyebrow="BANK PROFILE" title={bank.name} description="Live report registry and extraction counts. Review-required values are not presented as verified financial facts." action={<span className="bank-mark bank-mark-lg" style={{ color: bank.color, backgroundColor: `${bank.color}16` }}>{bank.initials}</span>} />
      <div className="metrics-grid dashboard-kpis">
        <div className="metric-card"><span className="metric-label">Reports registered</span><strong className="simple-metric">{bankReports.length}</strong><span className="metric-foot">Filename years from the report register</span></div>
        <div className="metric-card"><span className="metric-label">Statement records</span><strong className="simple-metric">{statementsCount}</strong><span className="metric-foot">Verification status varies</span></div>
        <div className="metric-card"><span className="metric-label">Metric records</span><strong className="simple-metric">{metricsCount}</strong><span className="metric-foot">Extracted rows; not all verified</span></div>
      </div>
      <Panel title="Annual reports" subtitle="Report filename years are not assumed to be the report's actual financial-year labels">
        <div className="source-list">
          {bankReports.map((report) => <div className="source-list-row" key={report.id}>
            <span className="source-file-icon"><FileText size={17} /></span>
            <div><b>{report.filename}</b><small>Filename year {report.filenameYear} · Reporting date: {report.reportingDate ?? "not recorded"} · PDF pages: {report.pageCount ?? "not recorded"}</small></div>
            <ReportStatus status={report.status} verificationStatus={report.verificationStatus} />
          </div>)}
        </div>
      </Panel>
      <Panel title="Financial trends" subtitle="Only source-verified figures are charted">
        <div className="empty-evidence"><FileText size={19} /><b>{verifiedReports ? "No verified trend values found" : "No verified values yet"}</b><p>{metricsCount} metric records are registered, but values appear in trends only after report and page-level evidence is verified.</p></div>
      </Panel>
    </div>
  );
}
