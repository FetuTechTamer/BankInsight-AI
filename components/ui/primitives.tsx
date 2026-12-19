import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, ChevronRight, TrendingUp } from "lucide-react";
import type { ReactNode } from "react";
import { formatBillions, formatPercent } from "@/lib/utils";

export function PageIntro({ eyebrow, title, description, action }: { eyebrow?: string; title: string; description: string; action?: ReactNode }) {
  return <div className="page-intro"><div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h2>{title}</h2><p>{description}</p></div>{action && <div className="intro-action">{action}</div>}</div>;
}

export function Panel({ title, subtitle, action, children, className = "" }: { title: string; subtitle?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={`panel ${className}`}><div className="panel-heading"><div><h3>{title}</h3>{subtitle && <p>{subtitle}</p>}</div>{action}</div>{children}</section>;
}

export function MetricCard({ title, value, change, icon, compact = false }: { title: string; value: number; change: number | null; icon: ReactNode; compact?: boolean }) {
  const positive = change !== null && change >= 0;
  const isPercent = title.includes("RO") || title.toLowerCase().includes("ratio");
  return <div className={`metric-card ${compact ? "metric-compact" : ""}`}><div className="metric-top"><span className="metric-label">{title}</span><span className="metric-icon">{icon}</span></div><div className="metric-value">{isPercent ? formatPercent(value) : `ETB ${formatBillions(value)}`}</div><div className="metric-foot">{change === null ? <span>No prior year</span> : <><span className={`change-pill ${positive ? "positive" : "negative"}`}>{positive ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}{formatPercent(Math.abs(change))}</span><span>vs. last year</span></>}</div></div>;
}

export function BankMark({ initials, color, size = "normal" }: { initials: string; color: string; size?: "normal" | "large" }) {
  return <span className={`bank-mark ${size === "large" ? "bank-mark-lg" : ""}`} style={{ backgroundColor: `${color}16`, color }}>{initials}</span>;
}

export function ViewLink({ href, children = "View details" }: { href: string; children?: ReactNode }) {
  return <Link className="text-link" href={href}>{children}<ChevronRight size={15} /></Link>;
}

export function GrowthTag({ value }: { value: number | null }) {
  return <span className="growth-tag">{value === null ? "Baseline year" : <><TrendingUp size={13} />{formatPercent(value)}</>}</span>;
}
