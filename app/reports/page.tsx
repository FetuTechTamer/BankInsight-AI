"use client";

import { useMemo, useState } from "react";
import { FileText, Search } from "lucide-react";
import { PageIntro, Panel, ReportStatus } from "@/components/ui/financial-data";
import { financialRepository } from "@/services/financial-repository";
import { useFinancialYear } from "@/components/layout/year-context";

export default function ReportsPage() {
  const [query, setQuery] = useState("");
  const [bankId, setBankId] = useState("all");
  const { year, setYear } = useFinancialYear();
  const banks = financialRepository.listBanks();
  const reports = financialRepository.listReports({
    bankId: bankId === "all" ? undefined : bankId,
    filenameYear: year,
  });
  const filtered = useMemo(() => reports.filter((report) => {
    const bank = banks.find((item) => item.id === report.bankId);
    return `${report.filename} ${bank?.name ?? ""}`.toLowerCase().includes(query.toLowerCase());
  }), [banks, query, reports]);

  return (
    <div className="page-stack">
      <PageIntro eyebrow="DOCUMENT REGISTER" title="Reports library" description="Nine expected annual-report PDFs are registered; source files have not been found in the workspace." action={<span className="count-badge">9 reports expected</span>} />
      <div className="data-integrity-banner"><FileText size={17} /><span><b>PDFs required for verification</b> — dates, page counts, statement labels, and financial figures are intentionally blank until the actual reports are available.</span></div>
      <section className="filter-toolbar dashboard-filters" aria-label="Report filters">
        <div className="filter-label">FILTERS</div>
        <label>Bank<select value={bankId} onChange={(event) => setBankId(event.target.value)} aria-label="Filter reports by bank"><option value="all">All banks</option>{banks.map((bank) => <option key={bank.id} value={bank.id}>{bank.name}</option>)}</select></label>
        <label>Filename year<select value={year} onChange={(event) => setYear(Number(event.target.value) as typeof year)} aria-label="Filter reports by filename year">{[2025, 2024, 2023].map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
        <label className="report-search-field"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search reports or banks" aria-label="Search reports" /></label>
      </section>
      <Panel title="Annual report files" subtitle={`Filename year ${year} · ${filtered.length} registered`}>
        {filtered.length ? <div className="table-scroll"><table className="data-table report-table"><thead><tr><th>Report</th><th>Bank</th><th>Filename year</th><th>Actual financial-year label</th><th>Reporting date</th><th>PDF pages</th><th>Processing / verification</th></tr></thead>
          <tbody>{filtered.map((report) => {
            const bank = banks.find((item) => item.id === report.bankId);
            return <tr key={report.id}>
              <td><span className="report-title-cell"><span className="file-icon"><FileText size={17} /></span><span><b>{report.filename}</b><small>PDF source file not present</small></span></span></td>
              <td>{bank?.name ?? "Unknown bank"}</td><td>{report.filenameYear}</td>
              <td>{report.financialYearLabel ?? "Not verified"}</td>
              <td>{report.reportingDate ?? "Not verified"}</td><td>{report.pageCount ?? "Not verified"}</td>
              <td><ReportStatus status={report.status} verificationStatus={report.verificationStatus} /></td>
            </tr>;
          })}</tbody></table></div> : <div className="empty-state"><Search size={20} /><b>No matching report records</b><span>Adjust the bank, year, or search text.</span></div>}
      </Panel>
      <p className="footnote">No upload, extraction, or processing API is connected in this frontend-only phase. Filenames above are the names supplied in the project brief.</p>
    </div>
  );
}
