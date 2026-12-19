"use client";

import Link from "next/link";
import { Search, ArrowUpRight, Landmark, Wallet, CircleDollarSign } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { BankMark, PageIntro } from "@/components/ui/primitives";
import { BANKS, getMetric, getRecord, percentageChange } from "@/data/financial-data";
import { formatBillions } from "@/lib/utils";

export default function BanksPage() {
  const [query, setQuery] = useState("");
  useEffect(() => { setQuery(new URLSearchParams(window.location.search).get("search") ?? ""); }, []);
  const filtered = useMemo(() => BANKS.filter((bank) => bank.name.toLowerCase().includes(query.toLowerCase())), [query]);
  return <div className="page-stack">
    <PageIntro title="Banks" description="Explore the institutions in your financial portfolio." action={<span className="count-badge">03 institutions</span>} />
    <label className="list-search"><Search size={17} /><input placeholder="Search banks..." value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search banks" /><kbd>{filtered.length} results</kbd></label>
    {filtered.length ? <div className="bank-card-grid">{filtered.map((bank) => { const record = getRecord(bank, 2024); const growth = percentageChange(record.assets, getRecord(bank, 2023).assets); return <article className="bank-card" key={bank.id}><div className="bank-card-head"><BankMark initials={bank.initials} color={bank.color} size="large" /><span className="status-pill"><i /> Active</span></div><h3>{bank.name}</h3><p>{bank.description}</p><div className="bank-card-metrics"><div><Landmark size={15} /><span>Total assets</span><b>ETB {formatBillions(record.assets)}</b></div><div><Wallet size={15} /><span>Total deposits</span><b>ETB {formatBillions(record.deposits)}</b></div><div><CircleDollarSign size={15} /><span>Net profit</span><b>ETB {formatBillions(getMetric(record, "netProfit"))}</b></div></div><div className="bank-card-foot"><span className="growth-tag"><ArrowUpRight size={13} />{growth.toFixed(1)}% asset growth</span><span className="year-range">2022 — 2024</span></div><Link href={`/banks/${bank.id}`} className="button button-outline full-button">View bank details <ArrowUpRight size={15} /></Link></article>; })}</div> : <div className="empty-state"><Search size={22} /><b>No banks found</b><span>Try another search term.</span></div>}
    <div className="footnote">Sample bank profiles and financial figures are fictional and for demonstration only.</div>
  </div>;
}
