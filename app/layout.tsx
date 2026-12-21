import type { Metadata } from "next";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { YearProvider } from "@/components/layout/year-context";
import { FinancialDataProvider } from "@/components/layout/financial-data-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: "BankInsight AI | Ethiopian bank financial analysis",
  description: "Explore annual report financial statements and compare verified data from Ethiopian banks.",
  icons: {
    icon: "/icon.svg",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><YearProvider><FinancialDataProvider><DashboardShell>{children}</DashboardShell></FinancialDataProvider></YearProvider></body></html>;
}
