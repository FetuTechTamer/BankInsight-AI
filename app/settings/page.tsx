"use client";

import { useEffect, useState } from "react";
import { Check, Coins, Monitor, Ruler, ShieldCheck } from "lucide-react";
import { PageIntro, Panel } from "@/components/ui/financial-data";
import type { DisplayUnit } from "@/types";

type Preferences = {
  currency: "report" | "ETB";
  displayUnit: DisplayUnit;
  theme: "light" | "dark";
  includeComparatives: boolean;
};

const defaults: Preferences = { currency: "report", displayUnit: "ETB million", theme: "light", includeComparatives: false };
const preferenceKey = "bankinsight-preferences";

export default function SettingsPage() {
  const [preferences, setPreferences] = useState<Preferences>(defaults);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const stored = window.localStorage.getItem(preferenceKey);
    if (stored) {
      try {
        const restored = { ...defaults, ...JSON.parse(stored) } as Preferences;
        setPreferences(restored);
        document.documentElement.dataset.theme = restored.theme;
      } catch {
        window.localStorage.removeItem(preferenceKey);
      }
    }
  }, []);

  function update<K extends keyof Preferences>(key: K, value: Preferences[K]) {
    setPreferences((current) => ({ ...current, [key]: value }));
    setSaved(false);
  }

  function save() {
    window.localStorage.setItem(preferenceKey, JSON.stringify(preferences));
    document.documentElement.dataset.theme = preferences.theme;
    setSaved(true);
  }

  return (
    <div className="page-stack">
      <PageIntro eyebrow="WORKSPACE PREFERENCES" title="Settings" description="Choose display preferences while preserving each report's original units and values." action={saved && <span className="saved-indicator"><Check size={14} /> Saved on this device</span>} />
      <div className="settings-grid">
        <Panel title="Currency and units" subtitle="Display preferences never overwrite original report values" className="settings-panel">
          <PreferenceRow icon={<Coins size={17} />} title="Display currency" description="Source currency remains recorded separately"><select value={preferences.currency} onChange={(event) => update("currency", event.target.value as Preferences["currency"])}><option value="report">As reported in PDF</option><option value="ETB">ETB (only when source is ETB)</option></select></PreferenceRow>
          <PreferenceRow icon={<Ruler size={17} />} title="Display unit" description="Convert only when the original unit is known"><select value={preferences.displayUnit} onChange={(event) => update("displayUnit", event.target.value as DisplayUnit)}><option>ETB</option><option>ETB thousand</option><option>ETB million</option><option>ETB billion</option><option>percent</option></select></PreferenceRow>
        </Panel>
        <Panel title="Appearance" subtitle="Personalize this browser workspace" className="settings-panel">
          <PreferenceRow icon={<Monitor size={17} />} title="Theme" description="Theme is stored locally in this browser"><select value={preferences.theme} onChange={(event) => update("theme", event.target.value as Preferences["theme"])}><option value="light">Light</option><option value="dark">Dark</option></select></PreferenceRow>
          <label className="settings-row settings-checkbox"><span className="settings-option-icon"><ShieldCheck size={17} /></span><span><b>Include comparative figures</b><small>Keep comparative data clearly labeled, not as separate annual reports</small></span><input type="checkbox" checked={preferences.includeComparatives} onChange={(event) => update("includeComparatives", event.target.checked)} /></label>
        </Panel>
      </div>
      <Panel title="Data integrity" subtitle="Source and verification safeguards">
        <div className="about-callout"><ShieldCheck size={18} /><span><b>No fabricated financial values</b><small>Figures without a verified report, statement scope, original unit, and source reference are not shown or used in calculations.</small></span></div>
      </Panel>
      <button className="button button-primary save-button" onClick={save}>Save preferences</button>
      <p className="footnote">Preferences are saved in local browser storage only. No account, server, or external service is connected.</p>
    </div>
  );
}

function PreferenceRow({ icon, title, description, children }: { icon: React.ReactNode; title: string; description: string; children: React.ReactNode }) {
  return <div className="settings-row"><span className="settings-option-icon">{icon}</span><div><b>{title}</b><small>{description}</small></div>{children}</div>;
}
