# BankInsight AI

BankInsight AI includes a Next.js dashboard for reviewing annual financial reports from Awash Bank, Commercial Bank of Ethiopia, and Dashen Bank, plus separate Laravel and local Python document-processing components.

## Run locally

Requirements: Node.js, npm, PHP/Composer, and a configured PostgreSQL database.

Start Laravel in one terminal:

```powershell
cd backend
php artisan serve --host=127.0.0.1 --port=8000
```

In a second terminal, configure and start Next.js:

```powershell
if (-not (Test-Path .env.local)) { Copy-Item .env.example .env.local }
npm install
npm run dev
```

`NEXT_PUBLIC_API_BASE_URL` defaults to `http://127.0.0.1:8000/api/v1`; set it in `.env.local` to use another API host. Laravel CORS allows the local Next.js origins by default. Open [http://localhost:3000](http://localhost:3000). Other useful commands:

```bash
npm run typecheck
npm run test:financial
npm run lint
npm run build
```

Laravel tests can be run with `cd backend; php artisan test`.

## PDF document processing

Install the Python dependencies and extract one report first:

```bash
python -m pip install -r requirements-document-processing.txt
python scripts/extract_bank_reports.py --report CBE_2023
```

After reviewing the sample, process all PDFs with:

```bash
python scripts/extract_bank_reports.py --all
```

The script reads PDFs from `data/source-reports/` and writes one structured JSON file per report to `data/processed/`. It preserves extracted page text, detected table rows, explicit table title rows, page numbers, and observed original unit strings. It does not use OCR; pages without extractable text are kept with empty text and must be reviewed against the PDF. Extraction does not populate PostgreSQL or mark financial values as verified.

## Accuracy and current source status

The nine source PDFs are in `data/source-reports/`. The report register and extracted reports do not establish verified financial data: reporting dates, actual financial-year labels, statement scope, and metrics still require source review.

Charts and comparisons require verified source-backed values. Empty values are represented as `null`/absent data, never as zero. The local assistant performs a deterministic lookup against the Laravel API, returns only verified metrics with source citations, and otherwise responds that evidence is insufficient. It does not use RAG or an external AI service. Do not mark a report processed or a metric verified until its statement, scope, units, and source pages have been checked against the PDF.

## Architecture

- `app/`: App Router pages for dashboard, banks, performance, comparison, statements, assistant, report register, and settings.
- `components/`: shared navigation, data-status UI, and verified-only Recharts visualization.
- `src/types/index.ts`: reusable bank, report, period, statement, metric, and source-reference contracts.
- `src/data/catalog.ts`: metric labels and the local assistant's empty verified-data fallback.
- `src/data/financial-calculations.ts`: unit normalization, conversion, source validation, growth, ratio, and comparison compatibility rules.
- `src/services/financial-api.ts`: typed Laravel API client and response mapping; the API base URL is configurable through `NEXT_PUBLIC_API_BASE_URL`.
- `components/layout/financial-data-provider.tsx`: loads live bank, report, and dashboard registry data for the app.
- `src/services/local-assistant.ts`: deterministic question matching and verified-only response formatting; no RAG or external AI service is used.

## Add verified report data

1. Review the correct bank/year PDF and update its report record in `src/data/catalog.ts`. Preserve the exact financial-year label, reporting date, page count, and source filename as printed or supplied; do not infer them from the filename.
2. Add a `FinancialPeriod` with verified period boundaries and label. Keep comparative figures linked to their originating report and mark them comparative rather than creating another annual report.
3. Add a `FinancialStatement` using the report's actual statement title and its consolidated/separate scope.
4. Add a `SourceReference` for each statement or metric source with the PDF page and printed page when available.
5. Add each `FinancialMetric` with the exact reported name, original numeric value and unit, currency, report and period IDs, scope, current/comparative status, verification status, and source-reference IDs.
6. Normalize only recognized units with `normalizeFinancialValue`. Keep the original value/unit unchanged; store the normalized value separately. Display conversions use `toDisplayValue`.
7. Mark a report processed and values verified only after the PDF source checks are complete. Run `npm run test:financial`, `npm run typecheck`, and `npm run build`.

The comparison guard rejects unverified values, incompatible periods, metric definitions, currencies, normalized units, statement types, or scope. Growth calculations require verified consecutive periods with matching annual boundaries. Ratio calculations require verified compatible inputs from the same bank, report, period, currency, and scope.

## Integration status

The frontend reads bank, report, statement, metric, indicator, and dashboard data from Laravel. It does not upload, parse, or serve PDFs. Figures with `pending` or `needs-review` status remain unavailable for charts, comparisons, and calculations; report processing status is not treated as financial verification. The local assistant and preferences remain browser-side features. RAG, embeddings, vector search, and AI question answering are not implemented.
