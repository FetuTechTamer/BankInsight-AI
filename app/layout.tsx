import type { Metadata } from "next";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { YearProvider } from "@/components/layout/year-context";
import "./globals.css";

export const metadata: Metadata = {
  title: "FinSight AI | Financial clarity, made simple",
  description: "Understand banking performance, compare institutions, and find clearer financial insight with FinSight AI.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><YearProvider><DashboardShell>{children}</DashboardShell></YearProvider></body></html>;
}
