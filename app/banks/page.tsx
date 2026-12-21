"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, Building2, FileText, Search } from "lucide-react";
import { PageIntro, Panel, ReportStatus } from "@/components/ui/financial-data";
import { ApiLoading } from "@/components/ui/api-state";
import { useFinancialData } from "@/components/layout/financial-data-provider";

export default function BanksPage() {
  const [query, setQuery] = useState("");
  const { banks, reports, loading } = useFinancialData();
  useEffect(() => {
    setQuery(new URLSearchParams(window.location.search).get("search") ?? "");
  }, []);
  const filteredBanks = useMemo(() => banks.filter((bank) => bank.name.toLowerCase().includes(query.toLowerCase())), [banks, query]);
  if (loading && !banks.length) return <ApiLoading label="Loading the bank registry…" />;
  return (
    <div className="page-stack">
      <PageIntro eyebrow="INSTITUTION DIRECTORY" title="Banks" description="Browse bank profiles and the annual reports registered for each institution." action={<span className="count-badge">{banks.length} institutions</span>} />
      <label className="list-search"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search banks…" aria-label="Search banks" /></label>
      <div className="bank-card-grid">
        {filteredBanks.map((bank) => {
          const bankReports = reports.filter((report) => report.bankId === bank.id);
          const metricCount = bankReports.reduce((count, report) => count + report.metricsCount, 0);
          const statementCount = bankReports.reduce((count, report) => count + report.statementsCount, 0);
          return (
            <article className="bank-card" key={bank.id}>
              <div className="bank-card-head"><span className="bank-mark bank-mark-lg" style={{ color: bank.color, backgroundColor: `${bank.color}16` }}>{bank.initials}</span><Building2 size={18} color={bank.color} /></div>
              <h3>{bank.name}</h3>
              <p>Annual reports and extraction records registered in the connected database.</p>
              <div className="bank-profile-stats">
                <span><FileText size={14} /> {bankReports.length} reports registered</span>
                <span><FileText size={14} /> {statementCount} statement records</span>
                <span><Building2 size={14} /> {metricCount} metric records · verification varies</span>
              </div>
              <div className="bank-report-years">
                {bankReports.map((report) => <div key={report.id}><span>{report.filenameYear}</span><ReportStatus status={report.status} verificationStatus={report.verificationStatus} /></div>)}
              </div>
              <Link href={`/banks/${bank.id}`} className="button button-outline full-button">Open bank profile <ArrowUpRight size={14} /></Link>
            </article>
          );
        })}
      </div>
      {!filteredBanks.length && <div className="empty-state"><Search size={20} /><b>No banks found</b><span>Try another search term.</span></div>}
      <Panel title="Coverage note" subtitle="Use the PDFs as the source of truth">
        <p className="panel-copy">Counts and report metadata are read from PostgreSQL. Financial figures remain unavailable unless their source and verification status support display.</p>
      </Panel>
    </div>
  );
}
