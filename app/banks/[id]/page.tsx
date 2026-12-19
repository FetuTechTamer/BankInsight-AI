import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, FileText } from "lucide-react";
import { PageIntro, Panel, ReportStatus } from "@/components/ui/financial-data";
import { hasVerifiedSource } from "@/data/financial-calculations";
import { financialRepository } from "@/services/financial-repository";

export default async function BankProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const bank = financialRepository.listBanks().find((item) => item.id === id);
  if (!bank) notFound();

  const reports = financialRepository.listReports({ bankId: bank.id });
  const statements = financialRepository.listStatements({ bankId: bank.id }).filter((statement) => statement.verificationStatus === "verified");
  const metrics = financialRepository.listMetrics({ bankId: bank.id }).filter((metric) =>
    hasVerifiedSource(metric, financialRepository.listReports(), financialRepository.listSourceReferences()));

  return (
    <div className="page-stack">
      <Link href="/banks" className="back-link"><ArrowLeft size={14} /> All banks</Link>
      <PageIntro eyebrow="BANK PROFILE" title={bank.name} description="Annual report records and verified financial information for this institution." action={<span className="bank-mark bank-mark-lg" style={{ color: bank.color, backgroundColor: `${bank.color}16` }}>{bank.initials}</span>} />
      <div className="metrics-grid dashboard-kpis">
        <div className="metric-card"><span className="metric-label">Reports registered</span><strong className="simple-metric">{reports.length}</strong><span className="metric-foot">2023–2025 filename years</span></div>
        <div className="metric-card"><span className="metric-label">Verified statements</span><strong className="simple-metric">{statements.length}</strong><span className="metric-foot">Source PDFs not yet available</span></div>
        <div className="metric-card"><span className="metric-label">Verified values</span><strong className="simple-metric">{metrics.length}</strong><span className="metric-foot">No financial values inferred</span></div>
      </div>
      <Panel title="Annual reports" subtitle="Report filename years are not assumed to be the report's actual financial-year labels">
        <div className="source-list">
          {reports.map((report) => <div className="source-list-row" key={report.id}>
            <span className="source-file-icon"><FileText size={17} /></span>
            <div><b>{report.filename}</b><small>Filename year {report.filenameYear} · Reporting date: unavailable · Page count: unavailable</small></div>
            <ReportStatus status={report.status} verificationStatus={report.verificationStatus} />
          </div>)}
        </div>
      </Panel>
      <Panel title="Financial trends" subtitle="Only source-verified figures are charted">
        <div className="empty-evidence"><FileText size={19} /><b>No verified values yet</b><p>Add the bank's PDFs and verify page-level sources before displaying financial trends.</p></div>
      </Panel>
    </div>
  );
}
