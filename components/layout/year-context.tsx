"use client";

import { createContext, useContext, useMemo, useState } from "react";
import type { FinancialYear } from "@/types";

type YearContextValue = { year: FinancialYear; setYear: (year: FinancialYear) => void };
const YearContext = createContext<YearContextValue | null>(null);

export function YearProvider({ children }: { children: React.ReactNode }) {
  const [year, setYear] = useState<FinancialYear>(2024);
  const value = useMemo(() => ({ year, setYear }), [year]);
  return <YearContext.Provider value={value}>{children}</YearContext.Provider>;
}

export function useFinancialYear(): YearContextValue {
  const context = useContext(YearContext);
  if (!context) throw new Error("useFinancialYear must be used within YearProvider");
  return context;
}
