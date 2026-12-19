"use client";

import { useState } from "react";
import { Download, ExternalLink, FileText, Search } from "lucide-react";
import { PageIntro, Panel } from "@/components/ui/primitives";
import { BANKS } from "@/data/financial-data";

const reports = BANKS.flatMap((bank) => [2022, 2023, 2024].map((year) => ({
  id: `${bank.id}-${year}`,
  bank: bank.name,
  year,
  title: `${bank.name} Annual Report ${year}`,
  uploadDate: `${year + 1}-03-${String(12 + BANKS.indexOf(bank) * 4).padStart(2, "0")}`,
  status: "Processed",
  color: bank.color,
})));

export default function ReportsPage() {
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const filtered = reports.filter((report) => `${report.bank} ${report.year}`.toLowerCase().includes(query.toLowerCase()));
  return <div className="page-stack">
    <PageIntro eyebrow="DOCUMENT CENTER" title="Reports & documents" description="Browse fictional annual report records included in this demo." action={<span className="count-badge">9 sample records</span>} />
    <div className="demo-banner"><span className="demo-banner-icon"><FileText size={16} /></span><span><b>Sample records only</b> — no actual reports or downloadable files are included.</span></div>
    <Panel title="Annual reports" subtitle="Nine fictional reports · Three banks · 2022–2024">
      <label className="list-search report-search"><Search size={17} /><input placeholder="Search reports or banks..." value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search reports" />{message && <span className="inline-notice">{message}</span>}</label>
      <div className="table-scroll"><table className="data-table report-table"><thead><tr><th>Report</th><th>Financial year</th><th>Document type</th><th>Uploaded</th><th>Status</th><th className="numeric">Actions</th></tr></thead><tbody>{filtered.map((report) => <tr key={report.id}><td><span className="report-title-cell"><span className="file-icon" style={{ color: report.color }}><FileText size={18} /></span><span><b>{report.title}</b><small>{report.bank}</small></span></span></td><td>{report.year}</td><td><span className="type-pill">Annual report</span></td><td>{report.uploadDate}</td><td><span className="status-pill"><i />{report.status}</span></td><td className="numeric"><button className="table-action" onClick={() => setPreview(report.title)} aria-label={`View ${report.title}`}><ExternalLink size={15} /> View</button><button className="table-action" onClick={() => setMessage("Sample records do not include downloadable files.")} aria-label={`Download ${report.title}`}><Download size={15} /> Download</button></td></tr>)}</tbody></table></div>
      {filtered.length === 0 && <div className="empty-state"><Search size={22} /><b>No sample reports found</b><span>Try another search term.</span></div>}
    </Panel>
    {preview && <div className="modal-backdrop" role="presentation" onClick={() => setPreview(null)}><div className="preview-modal" role="dialog" aria-modal="true" aria-label="Report preview" onClick={(event) => event.stopPropagation()}><button className="modal-close" onClick={() => setPreview(null)}>×</button><span className="file-icon"><FileText size={22} /></span><h3>{preview}</h3><p>This is a sample document record. No PDF or report file is stored in this demonstration.</p><button className="button button-primary" onClick={() => setPreview(null)}>Close preview</button></div></div>}
    <div className="footnote">Document actions are simulated. No upload, processing, or document extraction is connected.</div>
  </div>;
}
