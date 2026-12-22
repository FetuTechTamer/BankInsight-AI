"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { AnnualReport, Bank } from "@/types";
import {
  fetchBanks,
  fetchDashboardSummary,
  fetchReports,
  type DashboardSummary,
} from "@/services/financial-api";

interface FinancialDataContextValue {
  banks: Bank[];
  reports: AnnualReport[];
  summary: DashboardSummary | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

const FinancialDataContext = createContext<FinancialDataContextValue | null>(null);

export function FinancialDataProvider({ children }: { children: ReactNode }) {
  const [banks, setBanks] = useState<Bank[]>([]);
  const [reports, setReports] = useState<AnnualReport[]>([]);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    Promise.all([fetchBanks(), fetchReports(), fetchDashboardSummary()])
      .then(([nextBanks, nextReports, nextSummary]) => {
        if (!active) return;
        setBanks(nextBanks);
        setReports(nextReports);
        setSummary(nextSummary);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Could not load financial data.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [reloadToken]);

  useEffect(() => {
  const interval = window.setInterval(reload, 60000);
  return () => window.clearInterval(interval);
}, [reload]);

  const value = useMemo(() => ({
    banks, reports, summary, loading, error, reload,
  }), [banks, reports, summary, loading, error, reload]);

  return <FinancialDataContext.Provider value={value}>{children}</FinancialDataContext.Provider>;
}

export function useFinancialData(): FinancialDataContextValue {
  const context = useContext(FinancialDataContext);
  if (!context) throw new Error("useFinancialData must be used within FinancialDataProvider");
  return context;
}
