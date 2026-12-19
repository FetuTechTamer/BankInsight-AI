// Synthetic test fixtures only; these are not bank-report data or citations.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

require.extensions[".ts"] = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  module._compile(output, filename);
};

const calculations = require(path.join(__dirname, "..", "src", "data", "financial-calculations.ts"));
const metric = (overrides = {}) => ({
  id: "fixture-assets",
  bankId: "fixture-bank",
  reportId: "fixture-2024",
  periodId: "fixture-2024-period",
  metricName: "Total assets",
  metricCode: "total-assets",
  statementType: "statement-of-financial-position",
  statementScope: "consolidated",
  originalValue: 1,
  originalUnit: "ETB million",
  normalizedValue: 1_000_000,
  normalizedUnit: "ETB",
  displayUnit: "ETB million",
  currency: "ETB",
  pdfPage: null,
  printedPage: null,
  isComparative: false,
  comparativeForYear: null,
  verificationStatus: "verified",
  valueKind: "reported",
  sourceReferenceIds: ["fixture-source-2024"],
  ...overrides,
});
const report = (id, financialYear, bankId = "fixture-bank") => ({
  id, bankId, filename: id, filenameYear: financialYear, financialYear, financialYearLabel: `Fixture FY ${financialYear}`,
  reportingDate: null, pageCount: null, filePath: null, status: "processed", verificationStatus: "verified",
});
const source = { id: "fixture-source-2024", reportId: "fixture-2024", statementId: "fixture-statement", pdfPage: null, printedPage: null, locator: "synthetic test source" };
const otherBankSource = { ...source, id: "fixture-other-source", reportId: "fixture-other-2024" };
const periods = [
  { id: "fixture-2023-period", reportId: "fixture-2023", bankId: "fixture-bank", filenameYear: 2023, financialYear: 2023, financialYearLabel: "Fixture FY 2023", periodStart: "2022-07-01", periodEnd: "2023-06-30", reportingDate: null, verificationStatus: "verified" },
  { id: "fixture-2024-period", reportId: "fixture-2024", bankId: "fixture-bank", filenameYear: 2024, financialYear: 2024, financialYearLabel: "Fixture FY 2024", periodStart: "2023-07-01", periodEnd: "2024-06-30", reportingDate: null, verificationStatus: "verified" },
];

assert.equal(calculations.normalizeFinancialValue(2, "ETB'000", "ETB"), 2_000);
assert.equal(calculations.normalizeFinancialValue(2, "ETB '000", "ETB"), 2_000);
assert.equal(calculations.normalizeFinancialValue(2, "USD", "USD"), null);
assert.equal(calculations.normalizeFinancialValue(null, "ETB", "ETB"), null);
assert.equal(calculations.toDisplayValue(metric(), "ETB million"), 1);
assert.equal(calculations.toDisplayValue(metric({ normalizedUnit: "percent" }), "ETB million"), null);

const references = [source, otherBankSource];
const reports = [report("fixture-2023", 2023), report("fixture-2024", 2024), report("fixture-other-2024", 2024, "fixture-other-bank")];
const left = metric();
const right = metric({ id: "fixture-other-assets", bankId: "fixture-other-bank", reportId: "fixture-other-2024", periodId: "fixture-other-2024-period", sourceReferenceIds: ["fixture-other-source"] });
periods.push({ ...periods[1], id: "fixture-other-2024-period", reportId: "fixture-other-2024", bankId: "fixture-other-bank" });
assert.deepEqual(calculations.compareCompatibility(left, right, periods, reports, references), { compatible: true });
assert.equal(calculations.compareCompatibility(left, metric({ statementScope: "separate" }), periods, reports, references).compatible, false);
assert.equal(calculations.compareCompatibility(left, metric({ statementScope: "unknown" }), periods, reports, references).compatible, false);
assert.equal(calculations.compareCompatibility(left, metric({ metricCode: "customer-deposits" }), periods, reports, references).compatible, false);
assert.equal(calculations.compareCompatibility(left, metric({ currency: "USD" }), periods, reports, references).compatible, false);
assert.equal(calculations.compareCompatibility(left, metric({ verificationStatus: "pending" }), periods, reports, references).compatible, false);
const misalignedPeriods = periods.map((period) => period.id === "fixture-other-2024-period" ? { ...period, periodStart: "2023-08-01" } : period);
assert.equal(calculations.compareCompatibility(left, right, misalignedPeriods, reports, references).compatible, false);

const previous = metric({ id: "fixture-assets-2023", reportId: "fixture-2023", periodId: "fixture-2023-period", normalizedValue: 800_000, sourceReferenceIds: ["fixture-source-2023"] });
references.push({ ...source, id: "fixture-source-2023", reportId: "fixture-2023" });
const growth = calculations.calculateGrowth(left, previous, periods[1], periods[0], reports, references);
assert.equal(growth.normalizedValue, 25);
assert.equal(growth.valueKind, "calculated");
assert.equal(growth.originalValue, null);
assert.equal(calculations.calculateGrowth(left, metric({ ...previous, normalizedValue: 0 }), periods[1], periods[0], reports, references), null);
assert.equal(calculations.calculateGrowth(left, metric({ ...previous, isComparative: true }), periods[1], periods[0], reports, references), null);
const ratio = calculations.calculateRatio(
  metric({ normalizedValue: 900_000 }),
  metric({ id: "fixture-deposits", metricCode: "customer-deposits", normalizedValue: 1_000_000 }),
  "Loan-to-deposit ratio",
  "loan-to-deposit",
  periods,
  reports,
  references,
);
assert.equal(ratio.normalizedValue, 90);
assert.equal(ratio.currency, null);
assert.equal(calculations.calculateRatio(
  metric(),
  metric({ id: "fixture-other-deposits", bankId: "fixture-other-bank", reportId: "fixture-other-2024", periodId: "fixture-other-2024-period", sourceReferenceIds: ["fixture-other-source"] }),
  "Incompatible ratio",
  "test-ratio",
  periods,
  reports,
  references,
), null);

console.log("Financial data rules passed.");
