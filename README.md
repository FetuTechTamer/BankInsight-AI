# BankInsight AI

BankInsight AI is a frontend-only Next.js dashboard for reviewing annual financial reports from Awash Bank, Commercial Bank of Ethiopia, and Dashen Bank.

## Run locally

Requirements: Node.js and npm.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Other useful commands:

```bash
npm run typecheck
npm run test:financial
npm run build
```

## Accuracy and current source status

The nine requested PDFs were not present in the project workspace or the checked Downloads, Documents, and Desktop folders when this frontend was built. The report register lists the nine filenames supplied in the project brief; these are expected report records, not evidence that the files have been uploaded. Reporting dates, actual financial-year labels, page counts, statement labels, and financial metrics remain unavailable.

No example financial amounts or citations are included. Charts and comparisons require verified source-backed values. Empty values are represented as `null`/absent data, never as zero. The local assistant uses only verified local metrics and returns an insufficient-evidence response when it cannot answer from them.

Add the PDFs to `data/source-reports/` in the local workspace before reviewing them; that directory is excluded from Git. The current frontend does not upload, parse, store, or serve PDF files. Do not mark a report processed or a metric verified until its statement, scope, units, and source pages have been checked against the PDF.

## Architecture

- `app/`: App Router pages for dashboard, banks, performance, comparison, statements, assistant, report register, and settings.
- `components/`: shared navigation, data-status UI, and verified-only Recharts visualization.
- `src/types/index.ts`: reusable bank, report, period, statement, metric, and source-reference contracts.
- `src/data/catalog.ts`: local TypeScript report registry, bank registry, metric definitions, and the current empty verified dataset.
- `src/data/financial-calculations.ts`: unit normalization, conversion, source validation, growth, ratio, and comparison compatibility rules.
- `src/services/financial-repository.ts`: data-access boundary used by pages; replace its local implementation with an API adapter when a backend is added.
- `src/services/local-assistant.ts`: isolated local evidence lookup and citation formatting; replace the service implementation with a RAG-backed endpoint later.

## Add verified report data

1. Review the correct bank/year PDF and update its report record in `src/data/catalog.ts`. Preserve the exact financial-year label, reporting date, page count, and source filename as printed or supplied; do not infer them from the filename.
2. Add a `FinancialPeriod` with verified period boundaries and label. Keep comparative figures linked to their originating report and mark them comparative rather than creating another annual report.
3. Add a `FinancialStatement` using the report's actual statement title and its consolidated/separate scope.
4. Add a `SourceReference` for each statement or metric source with the PDF page and printed page when available.
5. Add each `FinancialMetric` with the exact reported name, original numeric value and unit, currency, report and period IDs, scope, current/comparative status, verification status, and source-reference IDs.
6. Normalize only recognized units with `normalizeFinancialValue`. Keep the original value/unit unchanged; store the normalized value separately. Display conversions use `toDisplayValue`.
7. Mark a report processed and values verified only after the PDF source checks are complete. Run `npm run test:financial`, `npm run typecheck`, and `npm run build`.

The comparison guard rejects unverified values, incompatible periods, metric definitions, currencies, normalized units, statement types, or scope. Growth calculations require verified consecutive periods with matching annual boundaries. Ratio calculations require verified compatible inputs from the same bank, report, period, currency, and scope.

## Future integrations

The application intentionally does not include Laravel, a database, PDF extraction, real AI, or backend APIs. A future adapter can implement the repository contract for Laravel REST responses while retaining the domain types and source-validation rules. A Python extraction pipeline and RAG service can populate the same report, statement, metric, and reference records with page-grounded evidence.
