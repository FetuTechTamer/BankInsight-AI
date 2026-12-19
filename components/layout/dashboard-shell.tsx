"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useFinancialYear } from "@/components/layout/year-context";
import type { FinancialYear } from "@/types";
import {
  Activity, BarChart3, Bell, Building2, ChevronDown, FileText, LayoutDashboard,
  Menu, MessageCircle, Search, Settings, Scale, WalletCards, X,
} from "lucide-react";

const navigation = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Banks", href: "/banks", icon: Building2 },
  { label: "Financial performance", href: "/performance", icon: Activity },
  { label: "Bank comparison", href: "/comparison", icon: Scale },
  { label: "Financial statements", href: "/statements", icon: WalletCards },
  { label: "AI financial assistant", href: "/assistant", icon: MessageCircle },
  { label: "Reports & documents", href: "/reports", icon: FileText },
  { label: "Settings", href: "/settings", icon: Settings },
];

function pageTitle(pathname: string): string {
  if (pathname.startsWith("/banks/")) return "Bank overview";
  return navigation.find((item) => item.href === pathname)?.label ?? "Dashboard";
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const { year, setYear } = useFinancialYear();
  if (pathname === "/" || pathname === "/signup") return <>{children}</>;
  return (
    <div className="app-shell">
      {sidebarOpen && <button className="sidebar-backdrop" aria-label="Close navigation" onClick={() => setSidebarOpen(false)} />}
      <aside className={`sidebar ${sidebarOpen ? "sidebar-open" : ""}`}>
        <Link href="/dashboard" className="brand" onClick={() => setSidebarOpen(false)}>
          <span className="brand-mark"><BarChart3 size={21} strokeWidth={2.5} /></span>
          <span>FinSight <b>AI</b><small>FINANCIAL INTELLIGENCE</small></span>
          <button className="sidebar-close" aria-label="Close menu" onClick={(event) => { event.preventDefault(); setSidebarOpen(false); }}><X size={19} /></button>
        </Link>
        <div className="workspace-label">WORKSPACE</div>
        <nav className="sidebar-nav">
          {navigation.map(({ label, href, icon: Icon }) => {
            const active = pathname === href || (href === "/banks" && pathname.startsWith("/banks/"));
            return <Link key={href} href={href} className={`nav-link ${active ? "nav-active" : ""}`} onClick={() => setSidebarOpen(false)}>
              <Icon size={18} strokeWidth={1.8} /><span>{label}</span>{active && <span className="active-indicator" />}
            </Link>;
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="demo-note"><span className="demo-dot" />Demo workspace<small>All figures are illustrative</small></div>
          <div className="profile-row"><span className="avatar">AM</span><span className="profile-copy"><b>Abebe Mekonnen</b><small>Financial analyst</small></span><ChevronDown size={16} /></div>
        </div>
      </aside>
      <div className="main-column">
        <header className="topbar">
          <div className="topbar-left"><button className="mobile-menu" aria-label="Open navigation" onClick={() => setSidebarOpen(true)}><Menu size={21} /></button><div><div className="breadcrumb">Workspace <span>/</span> <b>{pageTitle(pathname)}</b></div><h1>{pageTitle(pathname)}</h1></div></div>
          <div className="topbar-actions">
            <label className="global-search"><Search size={16} /><input placeholder="Search anything..." aria-label="Search anything" onKeyDown={(event) => { if (event.key === "Enter") window.location.href = `/banks?search=${encodeURIComponent(event.currentTarget.value)}`; }} /><kbd>⌘ K</kbd></label>
            <label className="year-select"><span>Year</span><select value={year} onChange={(event) => setYear(Number(event.target.value) as FinancialYear)} aria-label="Financial year"><option value="2024">2024</option><option value="2023">2023</option><option value="2022">2022</option></select><ChevronDown size={14} /></label>
            <div className="notification-wrap"><button className="icon-button notification-button" aria-label="Notifications" aria-expanded={notificationsOpen} onClick={() => setNotificationsOpen(!notificationsOpen)}><Bell size={18} /><i /></button>{notificationsOpen && <div className="notification-popover"><b>You’re all caught up</b><span>Sample portfolio data is available through FY 2024.</span></div>}</div>
            <span className="avatar top-avatar">AM</span>
          </div>
        </header>
        <main className="main-content">{children}</main>
      </div>
    </div>
  );
}
