import json
import re
from collections import Counter
from pathlib import Path

from pypdf import PdfReader


WORKSPACE = Path(__file__).resolve().parents[1]
SOURCE_DIR = WORKSPACE / "data" / "source-reports"
OUTPUT_DIR = WORKSPACE / "data" / "processed"
REPORT_PATH = OUTPUT_DIR / "extraction_validation_report.txt"
REPORT_STEMS = [
    f"{bank}_{year}"
    for bank in ("Awash", "CBE", "Dashen")
    for year in (2023, 2024, 2025)
]
MAX_STATEMENT_SCAN_PAGES = 80

STATEMENTS = {
    "Financial Position": re.compile(
        r"\b(?:consolidated\s+|separate\s+)?statements?\s+of\s+"
        r"financial\s+position\b|\bbalance\s+sheet\b",
        re.IGNORECASE,
    ),
    "Profit or Loss": re.compile(
        r"\b(?:consolidated\s+|separate\s+)?statements?\s+of\s+"
        r"profit\s+or\s+loss\b",
        re.IGNORECASE,
    ),
    "Comprehensive Income": re.compile(
        r"\b(?:consolidated\s+|separate\s+)?statements?\s+of\s+"
        r"comprehensive\s+income\b|"
        r"\b(?:consolidated\s+|separate\s+)?statements?\s+of\s+"
        r"profit\s+or\s+loss\b.{0,80}\bother\s+comprehensive\s+income\b",
        re.IGNORECASE,
    ),
    "Cash Flows": re.compile(
        r"\b(?:consolidated\s+|separate\s+)?statements?\s+of\s+cash\s+flows\b",
        re.IGNORECASE,
    ),
    "Changes in Equity": re.compile(
        r"\b(?:consolidated\s+|separate\s+)?statements?\s+of\s+"
        r"changes\s+in\s+equity\b",
        re.IGNORECASE,
    ),
}

AMOUNT_PATTERN = re.compile(
    r"(?<!\d)(?:\(?-?\d{1,3}(?:,\s*\d{3})+(?:\.\d+)?\)?|"
    r"\(?-?\d{4,}(?:\.\d+)?\)?)(?!\d)"
)
YEAR_PATTERN = re.compile(r"\b(?:19|20)\d{2}\b")
KEY_LABELS = {
    "Financial Position": (
        ("Total assets", re.compile(r"\btotal\s+assets\b", re.IGNORECASE)),
        ("Total liabilities", re.compile(r"\btotal\s+liabilities\b", re.IGNORECASE)),
        ("Total equity", re.compile(r"\btotal\s+equity\b", re.IGNORECASE)),
    ),
    "Profit or Loss": (
        ("Profit before tax", re.compile(r"\bprofit\s+before\s+tax\b", re.IGNORECASE)),
        (
            "Profit for the year",
            re.compile(r"\bprofit\s+(?:for|after)\s+the\s+year\b", re.IGNORECASE),
        ),
        ("Profit after tax", re.compile(r"\bprofit\s+after\s+tax\b", re.IGNORECASE)),
    ),
    "Comprehensive Income": (
        (
            "Total comprehensive income",
            re.compile(r"\btotal\s+comprehensive\s+income\b", re.IGNORECASE),
        ),
    ),
    "Cash Flows": (
        (
            "Increase/decrease in cash",
            re.compile(
                r"\b(?:increased?\s*\(decrease\)|increase|decrease)"
                r".{0,80}\bcash\s+and\s+cash\s+equivalents\b",
                re.IGNORECASE,
            ),
        ),
        (
            "Cash at end of year",
            re.compile(
                r"\bcash\s+and\s+cash\s+equivalents?\s+at\s+the\s+end\b",
                re.IGNORECASE,
            ),
        ),
    ),
    "Changes in Equity": (
        (
            "Year-end equity balance",
            re.compile(r"\bas\s+at\s+30\s+june\s+(?:19|20)\d{2}\b", re.IGNORECASE),
        ),
    ),
}


def amount_tokens(text: str, report_year: int) -> set[str]:
    excluded_years = {str(report_year), str(report_year - 1)}
    tokens = set()
    for token in AMOUNT_PATTERN.findall(text):
        compact = re.sub(r"[\s,]", "", token)
        digits = re.sub(r"\D", "", compact)
        if digits not in excluded_years:
            negative = token.startswith("-") or token.startswith("(")
            number = re.sub(r"[\s,()\-]", "", token)
            tokens.add(("-" if negative else "") + number)
    return tokens


def table_rows_text(table: dict) -> str:
    return "\n".join(
        str(cell)
        for row in table.get("rows", [])
        if isinstance(row, list)
        for cell in row
        if cell is not None
    )


def table_dimension(table: dict) -> tuple[int, int]:
    rows = table.get("rows", [])
    widths = [len(row) for row in rows if isinstance(row, list)]
    return len(rows), max(widths, default=0)


def table_title_text(table: dict) -> str:
    rows = table.get("rows", [])
    early_rows = "\n".join(
        str(cell)
        for row in rows[:8]
        if isinstance(row, list)
        for cell in row
        if cell is not None
    )
    return f"{table.get('table_heading') or ''}\n{early_rows}"


def statement_matches(text: str, name: str) -> bool:
    return bool(STATEMENTS[name].search(text))


def source_title_match(text: str, name: str, report_year: int) -> bool:
    lines = text.splitlines()[:24]
    head = "\n".join(lines)
    if not statement_matches(head, name):
        return False

    upper_head = head.upper()
    title_match = STATEMENTS[name].search(head)
    if title_match is None:
        return False
    notes_position = re.search(
        r"\bnotes?\s+to\s+the\s+financial\s+statements\b",
        head,
        re.IGNORECASE,
    )
    if notes_position and notes_position.start() < title_match.start():
        return False
    if re.search(r"\bcontents\b", "\n".join(lines[:10]), re.IGNORECASE):
        return False

    has_reporting_period = (
        str(report_year) in head
        or str(report_year - 1) in head
        or bool(re.search(r"\b(?:as\s+at|year\s+ended)\b", head, re.IGNORECASE))
    )
    return has_reporting_period and "INDEPENDENT AUDITOR" not in upper_head


def table_statement_score(table: dict, name: str) -> int:
    text = table_title_text(table)
    score = 0
    if statement_matches(text, name):
        score += 5
    other_matches = [
        other
        for other in STATEMENTS
        if other != name and statement_matches(text, other)
    ]
    if other_matches:
        score -= 6
    rows = table.get("rows", [])
    if any(amount_tokens(str(cell), 9999) for row in rows for cell in row if cell):
        score += 1
    return score


def source_page_score(
    text: str,
    name: str,
    report_year: int,
    page_data: dict,
) -> int:
    head = "\n".join(text.splitlines()[:24])
    score = 4
    if re.search(r"\bconsolidated\b", head, re.IGNORECASE):
        score += 3
    if re.search(r"\bseparate\b", head, re.IGNORECASE):
        score -= 1
    if re.search(r"\b(?:ETB|Birr|thousand|million|billion)\b", head, re.IGNORECASE):
        score += 1
    if str(report_year) in head and str(report_year - 1) in head:
        score += 1
    if re.search(r"\bcontinued\b", head, re.IGNORECASE):
        score += 1
    if "segment reporting" in head.casefold():
        score -= 2

    table_scores = [
        table_statement_score(table, name)
        for table in page_data.get("tables", [])
    ]
    if table_scores:
        score += max(table_scores)
    return score


def find_json_candidates(data: dict, name: str) -> list[int]:
    result = []
    for page in data.get("pages", []):
        text = str(page.get("text") or "")
        table_text = "\n".join(
            table_title_text(table)
            for table in page.get("tables", [])
        )
        if statement_matches(text + "\n" + table_text, name):
            result.append(page.get("page_number"))
    return result


def find_source_statement_pages(
    reader: PdfReader,
    data: dict,
    name: str,
    report_year: int,
) -> tuple[list[dict], list[int]]:
    json_pages = {
        page.get("page_number"): page
        for page in data.get("pages", [])
        if isinstance(page.get("page_number"), int)
    }
    candidates = []
    ignored_note_pages = []
    scan_limit = min(len(reader.pages), MAX_STATEMENT_SCAN_PAGES)

    for page_number in range(1, scan_limit + 1):
        source_text = reader.pages[page_number - 1].extract_text() or ""
        if not statement_matches("\n".join(source_text.splitlines()[:24]), name):
            continue
        if not source_title_match(source_text, name, report_year):
            head = "\n".join(source_text.splitlines()[:24])
            if re.search(
                r"\bnotes?\s+to\s+the\s+financial\s+statements\b",
                head,
                re.IGNORECASE,
            ):
                ignored_note_pages.append(page_number)
            continue

        page_data = json_pages.get(page_number, {})
        candidates.append({
            "page_number": page_number,
            "source_text": source_text,
            "page_data": page_data,
            "score": source_page_score(
                source_text,
                name,
                report_year,
                page_data,
            ),
            "consolidated": bool(
                re.search(
                    r"\bconsolidated\b",
                    "\n".join(source_text.splitlines()[:24]),
                    re.IGNORECASE,
                )
            ),
            "separate": bool(
                re.search(
                    r"\bseparate\b",
                    "\n".join(source_text.splitlines()[:24]),
                    re.IGNORECASE,
                )
            ),
        })

    if not candidates:
        return [], ignored_note_pages

    if any(candidate["consolidated"] for candidate in candidates):
        candidates = [candidate for candidate in candidates if candidate["consolidated"]]
    elif any(not candidate["separate"] for candidate in candidates):
        candidates = [candidate for candidate in candidates if not candidate["separate"]]

    highest_score = max(candidate["score"] for candidate in candidates)
    selected = [
        candidate
        for candidate in candidates
        if candidate["score"] >= highest_score - 1
    ]
    return selected, ignored_note_pages


def row_amounts(row: list, report_year: int) -> set[str]:
    return amount_tokens(
        " ".join(str(cell) for cell in row if cell is not None),
        report_year,
    )


def row_has_label(row: list) -> bool:
    return any(
        re.search(r"[A-Za-z]{2}", str(cell))
        and not re.fullmatch(
            r"(?i)\s*(?:ETB|Birr|Notes?|Description|Particulars|"
            r"Amount|19\d{2}|20\d{2})\s*",
            str(cell),
        )
        for cell in row
        if cell is not None
    )


def row_fingerprint(row: list, report_year: int) -> tuple[str, ...]:
    return tuple(
        re.sub(r"\s+", " ", str(cell)).strip().casefold()
        for cell in row
        if cell is not None and str(cell).strip()
    ) + tuple(sorted(row_amounts(row, report_year)))


def key_row_checks(
    name: str,
    rows: list[list],
    source_text: str,
    report_year: int,
) -> tuple[list[str], list[str], list[str]]:
    failures = []
    reviews = []
    passed = []
    source_lines = source_text.splitlines()

    for label, pattern in KEY_LABELS[name]:
        source_hits = [
            line for line in source_lines
            if pattern.search(line) and amount_tokens(line, report_year)
        ]
        table_hits = [
            row for row in rows
            if isinstance(row, list)
            and pattern.search(" ".join(str(cell or "") for cell in row))
        ]
        if source_hits and not table_hits:
            failures.append(f"source key row '{label}' is missing from structured table")
            continue
        if table_hits and source_hits:
            table_values = set().union(
                *(row_amounts(row, report_year) for row in table_hits)
            )
            source_values = set().union(
                *(amount_tokens(line, report_year) for line in source_hits)
            )
            unmatched = table_values - source_values
            if unmatched:
                failures.append(
                    f"{label} table value(s) {sorted(unmatched)} "
                    "do not appear on the corresponding PDF statement page"
                )
            else:
                passed.append(label)
        elif table_hits:
            reviews.append(f"{label} row found, but source line could not be isolated")

    if not passed and not failures:
        reviews.append("no key financial figure could be independently matched")
    return failures, reviews, passed


def inspect_statement(
    name: str,
    selected_pages: list[dict],
    json_pages: dict,
    expected_year: int,
) -> tuple[list[str], str]:
    details = []
    failures = []
    reviews = []
    tables = []
    source_texts = []
    page_numbers = [page["page_number"] for page in selected_pages]

    for page in selected_pages:
        source_texts.append(page["source_text"])
        page_data = json_pages.get(page["page_number"], {})
        tables.extend(
            (page["page_number"], table)
            for table in page_data.get("tables", [])
        )

    table_summaries = [
        f"p{page}:t{table.get('table_index')} "
        f"{table_dimension(table)[0]}x{table_dimension(table)[1]}"
        for page, table in tables
    ]
    details.append(
        f"  {name}: PDF p{page_numbers}; "
        f"JSON tables {', '.join(table_summaries) if table_summaries else '-'}"
    )

    if not tables:
        failures.append("source statement page has no structured table")
    full_source_text = "\n".join(source_texts)
    source_amounts = amount_tokens(full_source_text, expected_year)
    all_table_amounts = set()
    all_rows = []
    labelled_financial_rows = 0
    financial_rows = 0
    widths = set()
    review_flags = []
    duplicate_rows = []

    for page_number, table in tables:
        rows = table.get("rows", [])
        if not isinstance(rows, list):
            failures.append(f"p{page_number} table rows are not a list")
            continue
        for row in rows:
            if not isinstance(row, list):
                failures.append(f"p{page_number} contains a non-list row")
                continue
            widths.add(len(row))
            amounts = row_amounts(row, expected_year)
            if amounts:
                financial_rows += 1
                labelled_financial_rows += int(row_has_label(row))
            all_table_amounts.update(amounts)
            all_rows.append(row)

        if table.get("review_required"):
            reasons = ", ".join(table.get("review_reasons", [])) or "unspecified"
            review_flags.append(f"p{page_number} table {table.get('table_index')}: {reasons}")

        signatures = [
            row_fingerprint(row, expected_year)
            for row in rows
            if isinstance(row, list) and row_amounts(row, expected_year)
        ]
        duplicate_rows.extend(
            signature
            for signature, count in Counter(signatures).items()
            if count > 1
        )

    if financial_rows == 0:
        failures.append("structured table contains no financial amount rows")
    elif labelled_financial_rows / financial_rows < 0.5:
        failures.append(
            f"row labels are missing or detached "
            f"({labelled_financial_rows}/{financial_rows} financial rows labeled)"
        )
    else:
        details.append(
            f"    Labeled financial rows: "
            f"{labelled_financial_rows}/{financial_rows}"
        )

    if any(width < 2 for width in widths):
        failures.append(f"table has a one-column structure (widths {sorted(widths)})")
    if len(widths) > 1:
        reviews.append(f"uneven row widths {sorted(widths)}")

    table_text = "\n".join(table_rows_text(table) for _, table in tables)
    years = set(YEAR_PATTERN.findall(table_text))
    if str(expected_year) not in years or str(expected_year - 1) not in years:
        reviews.append(
            f"comparative periods not both preserved in table "
            f"(found {sorted(years) or '-'})"
        )
    else:
        details.append(
            f"    Reporting periods: {expected_year} and {expected_year - 1}"
        )

    unmatched_amounts = all_table_amounts - source_amounts
    if unmatched_amounts:
        reviews.append(
            "table amount(s) not found on the matched PDF statement page: "
            + ", ".join(sorted(unmatched_amounts)[:12])
        )

    key_failures, key_reviews, key_passed = key_row_checks(
        name,
        all_rows,
        full_source_text,
        expected_year,
    )
    failures.extend(key_failures)
    reviews.extend(key_reviews)
    if key_passed:
        details.append("    PDF-matched key figures: " + ", ".join(key_passed))

    if duplicate_rows:
        reviews.append(
            f"{len(duplicate_rows)} repeated numeric row signature(s) "
            "within statement tables"
        )
    if review_flags:
        reviews.append("extractor review flags: " + "; ".join(review_flags))

    if failures:
        status = "FAIL"
    elif reviews:
        status = "REVIEW"
    else:
        status = "PASS"
    details.append(f"    Statement status: {status}")
    details.extend(f"    FAIL: {failure}" for failure in failures)
    details.extend(f"    REVIEW: {review}" for review in reviews)
    return details, status


def legacy_warning_counts(stem: str) -> tuple[int, int]:
    try:
        old_report = REPORT_PATH.read_text(encoding="utf-8")
    except FileNotFoundError:
        return 0, 0
    marker = f"REPORT: {stem}\n"
    start = old_report.find(marker)
    if start < 0:
        return 0, 0
    end = old_report.find("\nREPORT: ", start + len(marker))
    section = old_report[start:] if end < 0 else old_report[start:end]
    figure_warnings = len(re.findall(r"figure coverage below 95%", section))
    duplicate_warnings = len(re.findall(r"^    ISSUE: duplicate rows:", section, re.MULTILINE))
    return figure_warnings, duplicate_warnings


def validate_report(stem: str) -> tuple[list[str], str]:
    json_path = OUTPUT_DIR / f"{stem}.json"
    pdf_path = SOURCE_DIR / f"{stem}.pdf"
    lines = [f"REPORT: {stem}"]
    expected_bank, year_text = stem.rsplit("_", 1)
    expected_year = int(year_text)
    expected_bank_names = {
        "Awash": "Awash Bank",
        "CBE": "Commercial Bank of Ethiopia",
        "Dashen": "Dashen Bank",
    }
    try:
        data = json.loads(json_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        return [
            *lines,
            f"  JSON: FAIL ({error})",
            "  Overall: FAIL",
            "  Normalization readiness: NOT READY",
            "",
        ], "FAIL"

    json_pages = {
        page.get("page_number"): page
        for page in data.get("pages", [])
        if isinstance(page.get("page_number"), int)
    }
    reader = PdfReader(str(pdf_path))
    metadata_ok = (
        data.get("bank_name") == expected_bank_names[expected_bank]
        and data.get("report_year") == expected_year
    )
    page_count_ok = (
        data.get("page_count") == len(reader.pages) == len(data.get("pages", []))
    )
    lines.extend([
        "  JSON syntax: PASS",
        f"  Bank/year: {'PASS' if metadata_ok else 'FAIL'} "
        f"({data.get('bank_name')} {data.get('report_year')})",
        f"  Page count: {'PASS' if page_count_ok else 'FAIL'} "
        f"(JSON {data.get('page_count')}, PDF {len(reader.pages)}, "
        f"page objects {len(data.get('pages', []))})",
    ])

    statement_statuses = []
    json_candidate_pages = {}
    statement_candidates = {}
    ignored_notes = {}
    for name in STATEMENTS:
        candidates, note_pages = find_source_statement_pages(
            reader,
            data,
            name,
            expected_year,
        )
        statement_candidates[name] = candidates
        ignored_notes[name] = note_pages
        json_candidate_pages[name] = find_json_candidates(data, name)

    for name in STATEMENTS:
        candidates = statement_candidates[name]
        if not candidates:
            possible_json_pages = json_candidate_pages[name]
            detail = [
                f"  {name}: PDF title not confidently located; "
                f"JSON text candidates {possible_json_pages or '-'}",
                "    Statement status: REVIEW",
                "    REVIEW: no unambiguous source statement page found "
                f"in first {MAX_STATEMENT_SCAN_PAGES} PDF pages",
            ]
            if ignored_notes[name]:
                detail.append(
                    "    REVIEW: title-like text was found in notes on PDF "
                    f"pages {ignored_notes[name]}"
                )
            lines.extend(detail)
            statement_statuses.append("REVIEW")
            continue

        statement_lines, status = inspect_statement(
            name,
            candidates,
            json_pages,
            expected_year,
        )
        lines.extend(statement_lines)
        if ignored_notes[name]:
            lines.append(
                "    Excluded note-page title matches: "
                + ", ".join(f"p{page}" for page in ignored_notes[name])
            )
        statement_statuses.append(status)

    figure_warning_count, duplicate_warning_count = legacy_warning_counts(stem)
    lines.append(
        "  Legacy page-wide warnings: "
        f"{figure_warning_count} figure-coverage and {duplicate_warning_count} "
        "duplicate-row warning group(s) excluded from status; they were not "
        "specific to a statement table."
    )

    if not metadata_ok or not page_count_ok:
        overall = "FAIL"
    elif "FAIL" in statement_statuses:
        overall = "FAIL"
    elif "REVIEW" in statement_statuses:
        overall = "REVIEW"
    else:
        overall = "PASS"
    lines.extend([
        f"  Overall: {overall}",
        "  Normalization readiness: "
        + ("READY" if overall == "PASS" else "NOT READY"),
        "",
    ])
    return lines, overall


def main() -> None:
    report_lines = ["BankInsight-AI statement-specific PDF validation", ""]
    results = []
    for stem in REPORT_STEMS:
        report_details, status = validate_report(stem)
        report_lines.extend(report_details)
        results.append((stem, status))

    counts = Counter(status for _, status in results)
    all_passed = counts["PASS"] == len(REPORT_STEMS)
    report_lines.extend([
        "SUMMARY",
        "  " + "; ".join(
            f"{stem}: {status}"
            for stem, status in results
        ),
        f"  Reports: PASS {counts['PASS']}, FAIL {counts['FAIL']}, "
        f"REVIEW {counts['REVIEW']}",
        "  DATABASE NORMALIZATION READINESS: "
        + ("READY" if all_passed else "NOT READY"),
        "",
        "METHOD AND INTERPRETATION",
        f"  Source statement titles are searched in the first "
        f"{MAX_STATEMENT_SCAN_PAGES} PDF pages; contents pages and titles "
        "appearing after 'Notes to the financial statements' are excluded.",
        "  Numeric checks compare only matched statement-table cells with "
        "their corresponding source statement pages. Page-wide values from "
        "notes, headers, and unrelated text are not used as missing figures.",
        "  Key labeled rows, row-label coverage, table dimensions, comparative "
        "periods, duplicate numeric rows, and extractor review flags are checked.",
        "  PASS requires all five statement categories to be structurally "
        "complete with source-matched key figures and no unresolved review flags.",
        "  REVIEW means evidence is ambiguous or a table retains an extractor "
        "quality warning; it is never counted as a pass.",
        "",
    ])
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    REPORT_PATH.write_text("\n".join(report_lines), encoding="utf-8")
    print(f"Validation report written to {REPORT_PATH}")
    print(
        f"Reports: PASS {counts['PASS']}, FAIL {counts['FAIL']}, "
        f"REVIEW {counts['REVIEW']}"
    )
    print(
        "Database normalization readiness: "
        + ("READY" if all_passed else "NOT READY")
    )


if __name__ == "__main__":
    main()
