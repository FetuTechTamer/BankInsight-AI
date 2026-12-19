"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, Building2, FileText, Search } from "lucide-react";
import { PageIntro, Panel, ReportStatus } from "@/components/ui/financial-data";
import { hasVerifiedSource } from "@/data/financial-calculations";
import { financialRepository } from "@/services/financial-repository";

export default function BanksPage() {
  const [query, setQuery] = useState("");
  const banks = financialRepository.listBanks();
  useEffect(() => {
    setQuery(new URLSearchParams(window.location.search).get("search") ?? "");
  }, []);
  const filteredBanks = useMemo(() => banks.filter((bank) => bank.name.toLowerCase().includes(query.toLowerCase())), [banks, query]);
  return (
    <div className="page-stack">
      <PageIntro eyebrow="INSTITUTION DIRECTORY" title="Banks" description="Browse bank profiles and the annual reports registered for each institution." action={<span className="count-badge">3 institutions</span>} />
      <label className="list-search"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search banks…" aria-label="Search banks" /></label>
      <div className="bank-card-grid">
        {filteredBanks.map((bank) => {
          const reports = financialRepository.listReports({ bankId: bank.id });
          const metricCount = financialRepository.listMetrics({ bankId: bank.id })
            .filter((metric) => hasVerifiedSource(metric, financialRepository.listReports(), financialRepository.listSourceReferences())).length;
          return (
            <article className="bank-card" key={bank.id}>
              <div className="bank-card-head"><span className="bank-mark bank-mark-lg" style={{ color: bank.color, backgroundColor: `${bank.color}16` }}>{bank.initials}</span><Building2 size={18} color={bank.color} /></div>
              <h3>{bank.name}</h3>
              <p>Annual report coverage requested for financial years 2023, 2024, and 2025.</p>
              <div className="bank-profile-stats">
                <span><FileText size={14} /> {reports.length} reports registered</span>
                <span><Building2 size={14} /> {metricCount} verified financial values</span>
              </div>
              <div className="bank-report-years">
                {reports.map((report) => <div key={report.id}><span>{report.filenameYear}</span><ReportStatus status={report.status} verificationStatus={report.verificationStatus} /></div>)}
              </div>
              <Link href={`/banks/${bank.id}`} className="button button-outline full-button">Open bank profile <ArrowUpRight size={14} /></Link>
            </article>
          );
        })}
      </div>
      {!filteredBanks.length && <div className="empty-state"><Search size={20} /><b>No banks found</b><span>Try another search term.</span></div>}
      <Panel title="Coverage note" subtitle="Use the PDFs as the source of truth">
        <p className="panel-copy">Financial statement terminology, reporting dates, currencies, units, and consolidated or separate scope are intentionally left unpopulated until each source report is available for review.</p>
      </Panel>
    </div>
  );
}
