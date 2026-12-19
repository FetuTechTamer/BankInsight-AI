import type { FinancialYear } from "@/types";

export function formatBillions(value: number, decimals = 1): string {
  return `${value.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}B`;
}

export function formatPercent(value: number): string {
  return `${value.toFixed(1)}%`;
}

export function formatCurrency(value: number): string {
  return `ETB ${value.toFixed(1)}B`;
}

export function yearLabel(year: FinancialYear): string {
  return String(year);
}
