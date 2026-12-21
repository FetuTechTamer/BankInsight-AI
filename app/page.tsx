"use client";

import Link from "next/link";
import { ArrowRight, BarChart3, FileCheck2, Landmark, SearchCheck, ShieldCheck } from "lucide-react";
import { ReportStatus } from "@/components/ui/financial-data";
import { useFinancialData } from "@/components/layout/financial-data-provider";
import { ApiError, ApiLoading } from "@/components/ui/api-state";

const features = [
  { icon: FileCheck2, title: "Trace every figure", description: "Keep report, statement, page, scope, and original unit attached to every displayed value." },
  { icon: SearchCheck, title: "Compare like with like", description: "Check periods, metric definitions, currencies, units, and statement scope before comparing banks." },
  { icon: ShieldCheck, title: "Be clear about evidence", description: "Missing or unverified information stays unavailable instead of being filled with guesses." },
];

export default function LandingPage() {
  const { banks, reports, loading, error, reload } = useFinancialData();
  const processedCount = reports.filter((report) => report.status === "processed" && report.verificationStatus === "verified").length;
  return (
    <main className="landing-page">
      {loading && !banks.length && <ApiLoading label="Loading the bank and report register…" />}
      {error && <ApiError message={error} onRetry={reload} />}
      <header className="landing-nav">
        <Link href="/" className="landing-brand" aria-label="BankInsight AI home">
          <span className="landing-brand-mark"><BarChart3 size={21} strokeWidth={2.5} /></span>
          <span>BankInsight <b>AI</b></span>
        </Link>
        <nav className="landing-nav-links" aria-label="Main navigation">
          <a href="#features">How it works</a>
          <Link href="/banks">Banks</Link>
        </nav>
        <div className="landing-nav-actions">
          <Link className="landing-login-link" href="/dashboard">Open workspace</Link>
          <Link className="button button-primary landing-nav-cta" href="/dashboard">Explore dashboard <ArrowRight size={15} /></Link>
        </div>
      </header>
      <section className="landing-hero">
        <div className="landing-hero-copy">
          <div className="landing-eyebrow"><span /> SOURCE-FIRST BANK ANALYSIS</div>
          <h1>Understand the numbers. <span>Trace every source.</span></h1>
          <p>BankInsight AI organizes annual report data for Awash Bank, Commercial Bank of Ethiopia, and Dashen Bank—with clear periods, units, statement scope, and page-level evidence.</p>
          <div className="landing-hero-actions">
            <Link href="/dashboard" className="button button-primary landing-primary-cta">Open dashboard <ArrowRight size={16} /></Link>
            <Link href="/reports" className="landing-secondary-cta"><span className="landing-play">↗</span> View report register</Link>
          </div>
          <div className="landing-trust"><ShieldCheck size={15} /> Unverified values are never presented as facts</div>
        </div>
        <div className="landing-preview-wrap" aria-label="Report coverage preview">
          <div className="landing-preview-glow" />
          <div className="landing-preview">
            <div className="preview-topline">
              <div><span className="preview-mark"><Landmark size={15} /></span><b>Annual report coverage</b></div>
              <span className="preview-period">2023—2025</span>
            </div>
            <div className="preview-greeting">Source status</div>
            <div className="preview-summary">Reports must be available and verified before figures are shown.</div>
            <div className="preview-metrics">
              <div><span>Registered reports</span><b>{loading ? "…" : reports.length}</b><small>Across connected banks</small></div>
              <div><span>Verified report files</span><b>{processedCount}</b><small>Only verified sources count</small></div>
            </div>
            <div className="preview-chart-heading"><b>Report register</b><span>Filename year</span></div>
            <div className="landing-report-preview">
              {banks.map((bank) => {
                const bankReports = reports.filter((report) => report.bankId === bank.id);
                return <div key={bank.id} className="landing-report-bank">
                  <span className="source-bank-mark" style={{ color: bank.color }}>{bank.initials}</span>
                  <b>{bank.name}</b>
                  <div>{bankReports.map((report) => <span key={report.id}>{report.filenameYear} <ReportStatus status={report.status} verificationStatus={report.verificationStatus} /></span>)}</div>
                </div>;
              })}
            </div>
            <div className="preview-disclaimer"><span /> No financial values are shown without verified source pages</div>
          </div>
        </div>
      </section>
      <section className="landing-features" id="features">
        <div className="landing-section-heading">
          <div className="landing-eyebrow">BUILT AROUND REPORT EVIDENCE</div>
          <h2>Financial analysis you can check.</h2>
          <p>Every calculation and comparison is designed to preserve what the source reports actually say.</p>
        </div>
        <div className="landing-feature-grid">
          {features.map(({ icon: Icon, title, description }, index) => <article className="landing-feature-card" key={title}>
            <span className={`feature-icon feature-icon-${index}`}><Icon size={20} /></span>
            <h3>{title}</h3><p>{description}</p>
            <Link href="/dashboard">Explore workspace <ArrowRight size={14} /></Link>
          </article>)}
        </div>
      </section>
      <footer className="landing-footer">
        <Link href="/" className="landing-brand"><span className="landing-brand-mark"><BarChart3 size={18} /></span><span>BankInsight <b>AI</b></span></Link>
        <span>Financial report analysis for Ethiopian banks.</span>
        <small>Figures are withheld until verified report sources are available.</small>
      </footer>
    </main>
  );
}
