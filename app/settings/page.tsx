"use client";

import { useState } from "react";
import { Bell, Check, CircleUserRound, Monitor, Palette, ShieldCheck } from "lucide-react";
import { PageIntro, Panel } from "@/components/ui/primitives";

export default function SettingsPage() {
  const [saved, setSaved] = useState(false);
  const [theme, setTheme] = useState("Light");
  const [weekly, setWeekly] = useState(true);
  const [updates, setUpdates] = useState(false);
  return <div className="page-stack">
    <PageIntro eyebrow="PREFERENCES" title="Settings" description="Manage your demo profile and application preferences." action={saved && <span className="saved-indicator"><Check size={14} /> Preferences saved locally</span>} />
    <div className="settings-grid">
      <Panel title="Profile information" subtitle="Demo profile details" className="settings-panel"><div className="settings-profile"><span className="avatar settings-avatar">AM</span><div><b>Abebe Mekonnen</b><span>Financial analyst</span></div><button className="button button-outline" onClick={() => setSaved(true)}>Edit profile</button></div><label className="field-label">Full name<input defaultValue="Abebe Mekonnen" onChange={() => setSaved(false)} /></label><label className="field-label">Email address<input type="email" defaultValue="abebe.mekonnen@example.com" onChange={() => setSaved(false)} /></label><label className="field-label">Organization<input defaultValue="FinSight Demo Workspace" onChange={() => setSaved(false)} /></label></Panel>
      <Panel title="Display preferences" subtitle="Customize your dashboard"><div className="settings-row"><span className="settings-option-icon"><Palette size={17} /></span><div><b>Theme</b><small>Choose your preferred appearance</small></div><select value={theme} onChange={(event) => { setTheme(event.target.value); setSaved(false); }}><option>Light</option><option>System</option><option>Dark (preview)</option></select></div><div className="settings-row"><span className="settings-option-icon"><Monitor size={17} /></span><div><b>Default reporting year</b><small>Year selected when you open the dashboard</small></div><select defaultValue="2024"><option>2024</option><option>2023</option><option>2022</option></select></div></Panel>
      <Panel title="Notifications" subtitle="Choose which product updates to receive"><ToggleRow icon={<Bell size={17} />} title="Weekly portfolio summary" description="A weekly recap of demo portfolio changes" checked={weekly} onChange={setWeekly} /><ToggleRow icon={<Bell size={17} />} title="Product announcements" description="Updates about new FinSight features" checked={updates} onChange={setUpdates} /></Panel>
      <Panel title="About FinSight AI" subtitle="Application information"><div className="about-row"><span className="settings-option-icon"><CircleUserRound size={17} /></span><div><b>FinSight AI</b><small>Financial intelligence dashboard · Version 1.0.0</small></div></div><div className="about-callout"><ShieldCheck size={18} /><span><b>Demonstration environment</b><small>Fictional data only. No account or personal information is transmitted to a server.</small></span></div><button className="button button-primary save-button" onClick={() => setSaved(true)}>Save preferences</button></Panel>
    </div>
    <div className="footnote">Settings are frontend-only and saved for this browser session; no server or account integration is connected.</div>
  </div>;
}

function ToggleRow({ icon, title, description, checked, onChange }: { icon: React.ReactNode; title: string; description: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <div className="settings-row"><span className="settings-option-icon">{icon}</span><div><b>{title}</b><small>{description}</small></div><button type="button" className={`toggle ${checked ? "toggle-on" : ""}`} aria-pressed={checked} aria-label={title} onClick={() => onChange(!checked)}><i /></button></div>;
}
