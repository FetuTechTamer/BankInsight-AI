export function formatFinancialValue(value: number | null, unit: string): string {
  if (value === null || !Number.isFinite(value)) return "Not available";
  return `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value)} ${unit}`;
}
