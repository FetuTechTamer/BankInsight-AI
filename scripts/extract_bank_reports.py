import argparse
import json
import re
from pathlib import Path

import pdfplumber
from pypdf import PdfReader


WORKSPACE = Path(__file__).resolve().parents[1]
SOURCE_DIR = WORKSPACE / "data" / "source-reports"
OUTPUT_DIR = WORKSPACE / "data" / "processed"
BANK_NAMES = {
    "awash": "Awash Bank",
    "cbe": "Commercial Bank of Ethiopia",
    "dashen": "Dashen Bank",
}


def parse_filename(path: Path) -> tuple[str, int]:
    stem = path.stem
    match = re.fullmatch(r"(.+)_((?:19|20)\d{2})", stem)
    if not match:
        raise ValueError(f"Filename does not contain a recognized bank and report year: {path.name}")

    bank_key = match.group(1).lower()
    bank_name = BANK_NAMES.get(bank_key)
    if bank_name is None:
        raise ValueError(f"Unrecognized bank filename prefix: {match.group(1)}")

    return bank_name, int(match.group(2))


def clean_text(value: str | None) -> str:
    return re.sub(r"[ \t]+\n", "\n", value or "").strip()


def find_heading(rows: list[list[str | None]]) -> str | None:
    generic_headings = {
        "particulars",
        "description",
        "item",
        "notes",
        "note",
        "amount",
        "year",
    }

    for row in rows:
        cells = [cell.strip() for cell in row if cell and cell.strip()]
        if not cells:
            continue
        if len(cells) == 1 and cells[0].casefold() not in generic_headings:
            return cells[0]
        return None

    return None


UNIT_PATTERN = re.compile(
    r"(?i)\b(?:ETB|Birr|USD|EUR|thousand|million|billion|percent|%)\b"
)


def find_original_units(page_text: str, table_rows: list[list[str | None]]) -> list[str]:
    observed = set()
    table_text = "\n".join(
        str(cell)
        for row in table_rows
        for cell in row
        if cell is not None
    )
    for text in (page_text, table_text):
        for match in UNIT_PATTERN.findall(text):
            observed.add(match.strip())
    return sorted(observed)


STATEMENT_HEADING_PATTERN = re.compile(
    r"(?i)\b(?:statement|statements)\s+of\s+"
    r"(?:financial position|profit or loss|comprehensive income|cash flows|changes in equity)\b"
)

AWASH_EQUITY_LAYOUTS = {
    ("Awash_2023", 56): "195,225,275,303,347,389,425,461,495",
    ("Awash_2024", 60): "180,203,252,282,328,369,410,453,493",
    ("Awash_2025", 69): "170,195,245,279,328,372,414,446,483",
}


def has_statement_heading(page_text: str) -> bool:
    for line in page_text.splitlines()[:15]:
        candidate = re.sub(r"^\s*[\d.)-]+\s*", "", line).strip()
        if STATEMENT_HEADING_PATTERN.search(candidate):
            return True
        if re.match(r"(?i)^\s*(?:consolidated\s+)?balance\s+sheet\b", candidate):
            return True
    return False


def row_signature(row: list[str]) -> tuple[str, ...]:
    return tuple(
        re.sub(r"\s+", " ", cell).strip()
        for cell in row
        if re.sub(r"\s+", " ", cell).strip()
    )


def deduplicate_rows(rows: list[list[str]]) -> tuple[list[list[str]], int]:
    result = []
    duplicates_removed = 0

    for row in rows:
        if not any(cell.strip() for cell in row):
            continue
        signature = row_signature(row)
        previous = result[-1] if result else []
        previous_signature = row_signature(previous) if previous else ()
        current_amounts = amount_tokens(row)
        previous_amounts = amount_tokens(previous)
        if signature == previous_signature or (
            previous
            and not row[0].strip()
            and previous[0].strip()
            and current_amounts
            and current_amounts.issubset(previous_amounts)
        ):
            duplicates_removed += 1
            continue
        result.append(row)

    return result, duplicates_removed


def amount_tokens(row: list[str]) -> set[str]:
    tokens = set()
    for cell in row:
        for token in re.findall(r"(?<!\d)-?\d[\d,]*(?:\.\d+)?(?!\d)", cell):
            if len(re.sub(r"\D", "", token)) >= 4:
                tokens.add(token)
    return tokens


def looks_like_amount(value: str) -> bool:
    compact = re.sub(r"\s+", "", value)
    return bool(
        re.fullmatch(r"[\[(]?-?\d[\d,]*(?:\.\d+)?[\])]?", compact)
        or compact in {"-", "–", "—"}
    )


def merge_awash_continuation_rows(rows: list[list[str]]) -> tuple[list[list[str]], int]:
    result = []
    merged = 0
    index = 0

    while index < len(rows):
        row = rows[index]
        if index + 1 < len(rows) and row and row[0].strip():
            next_row = rows[index + 1]
            row_amounts = row[-2:] if len(row) >= 2 else []
            next_amounts = next_row[-2:] if len(next_row) >= 2 else []
            if (
                not any(looks_like_amount(cell) for cell in row_amounts if cell.strip())
                and not (next_row and next_row[0].strip())
                and any(looks_like_amount(cell) for cell in next_amounts if cell.strip())
            ):
                width = max(len(row), len(next_row))
                row.extend([""] * (width - len(row)))
                next_row.extend([""] * (width - len(next_row)))
                for column, cell in enumerate(next_row):
                    if not row[column].strip() and cell.strip():
                        row[column] = cell
                merged += 1
                index += 1
        result.append(row)
        index += 1

    return result, merged


def camelot_table_record(
    table,
    table_index: int,
    page_text: str,
    awash: bool,
    equity_statement: bool = False,
) -> dict:
    raw_rows = [
        [str(cell) for cell in row]
        for row in table.df.values.tolist()
    ]
    rows = [row for row in raw_rows if any(cell.strip() for cell in row)]
    merged_rows = 0
    if awash and not equity_statement:
        rows, merged_rows = merge_awash_continuation_rows(rows)
    rows, duplicates_removed = deduplicate_rows(rows)
    if awash and not equity_statement:
        for index, row in enumerate(rows):
            if re.search(r"(?i)\btotal equity and liabilities\b", " ".join(row)):
                rows = rows[:index + 1]
                break
    if equity_statement:
        final_balance_rows = [
            index
            for index, row in enumerate(rows)
            if row
            and re.match(r"(?i)^as at 30 june \d{4}$", row[0].strip())
        ]
        if final_balance_rows:
            rows = rows[:final_balance_rows[-1] + 1]

    parsing_report = table.parsing_report
    accuracy = float(parsing_report.get("accuracy", 0))
    review_reasons = []
    if accuracy < 95:
        review_reasons.append("low_camelot_parsing_accuracy")
    if duplicates_removed:
        review_reasons.append("duplicate_text_layer_rows_removed")
    if len({len(row) for row in rows}) > 1:
        review_reasons.append("inconsistent_row_widths")
    if not equity_statement and (
        has_statement_heading(page_text)
        and len(rows) >= 10
        and (
            max((len(row) for row in rows), default=0) <= 2
            or any(
                len(cell.splitlines()) >= 4
                for row in rows
                for cell in row
            )
        )
    ):
        review_reasons.append("collapsed_statement_columns_suspected")
    if not any(cell.strip() for row in rows for cell in row):
        review_reasons.append("no_populated_cells")
    if awash and any(
        re.search(r"(?i)\btotal equity and liabilities\b", " ".join(row))
        and not amount_tokens(row)
        for row in rows
    ):
        review_reasons.append("total_equity_and_liabilities_values_missing")

    return {
        "table_index": table_index,
        "table_heading": (
            "Statement of Changes in Equity"
            if equity_statement
            else find_heading(rows)
        ),
        "original_units": find_original_units(page_text, rows),
        "rows": rows,
        "extraction_method": "camelot_stream",
        "review_required": bool(review_reasons),
        "review_reasons": review_reasons,
        "parsing_report": {
            "accuracy": accuracy,
            "whitespace": float(parsing_report.get("whitespace", 0)),
            "duplicate_rows_removed": duplicates_removed,
            "continuation_rows_merged": merged_rows,
        },
    }


def extract_camelot_tables(
    pdf_path: Path,
    page_number: int,
    page,
    page_text: str,
    bank_name: str,
) -> list[dict]:
    import camelot

    options = {
        "pages": str(page_number),
        "flavor": "stream",
    }
    is_awash = bank_name == BANK_NAMES["awash"]
    equity_columns = AWASH_EQUITY_LAYOUTS.get((pdf_path.stem, page_number))
    equity_statement = is_awash and equity_columns is not None
    if equity_statement:
        options["table_areas"] = [
            f"50,{page.height - 80},{page.width - 40},100"
        ]
        options["columns"] = [equity_columns]
        options["row_tol"] = 4
        options["split_text"] = True
    elif is_awash:
        options["table_areas"] = [
            f"70,{page.height - 100},{page.width - 20},100"
        ]
        options["row_tol"] = 1

    candidates = camelot.read_pdf(str(pdf_path), **options)
    records = [
        camelot_table_record(
            table,
            index,
            page_text,
            is_awash,
            equity_statement,
        )
        for index, table in enumerate(candidates, start=1)
    ]

    selected = []
    for record in sorted(
        records,
        key=lambda item: (
            len(item["rows"]),
            item["parsing_report"]["accuracy"],
        ),
        reverse=True,
    ):
        signature = {row_signature(row) for row in record["rows"]}
        duplicate_of = None
        for existing in selected:
            existing_signature = {row_signature(row) for row in existing["rows"]}
            smaller_size = min(len(signature), len(existing_signature))
            if smaller_size >= 5 and smaller_size and (
                len(signature & existing_signature) / smaller_size
            ) >= 0.8:
                duplicate_of = existing
                break

        if duplicate_of is None:
            selected.append(record)
        else:
            duplicate_of["review_required"] = True
            reason = "overlapping_camelot_tables_removed"
            if reason not in duplicate_of["review_reasons"]:
                duplicate_of["review_reasons"].append(reason)

    for index, record in enumerate(selected, start=1):
        record["table_index"] = index
    return selected


def extract_page(pdf_path: Path, page, page_number: int, bank_name: str) -> dict:
    page_text = clean_text(page.extract_text() or "")
    tables = []

    for table_index, table in enumerate(page.find_tables(), start=1):
        rows = [
            [clean_text(cell) if cell is not None else None for cell in row]
            for row in table.extract()
            if row
        ]
        tables.append({
            "table_index": table_index,
            "table_heading": find_heading(rows),
            "original_units": find_original_units(page_text, rows),
            "rows": rows,
            "extraction_method": "pdfplumber",
            "review_required": False,
            "review_reasons": [],
        })

    if not tables and has_statement_heading(page_text):
        tables = extract_camelot_tables(
            pdf_path,
            page_number,
            page,
            page_text,
            bank_name,
        )

    return {
        "page_number": page_number,
        "text": page_text,
        "tables": tables,
    }


def extract_report(pdf_path: Path) -> dict:
    bank_name, report_year = parse_filename(pdf_path)
    reader = PdfReader(str(pdf_path))
    pages = []

    with pdfplumber.open(str(pdf_path)) as pdf:
        for page_number, page in enumerate(pdf.pages, start=1):
            pages.append(extract_page(pdf_path, page, page_number, bank_name))

    return {
        "bank_name": bank_name,
        "report_year": report_year,
        "source_file": pdf_path.name,
        "page_count": len(reader.pages),
        "extraction_status": "completed",
        "review_required": any(
            table["review_required"]
            for page in pages
            for table in page["tables"]
        ),
        "pages": pages,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Extract text and tables from BankInsight annual reports.")
    parser.add_argument(
        "--report",
        help="Filename or stem of one report, for example Awash_2023 or CBE_2023.pdf",
    )
    parser.add_argument(
        "--all",
        action="store_true",
        help="Process all PDFs in data/source-reports",
    )
    args = parser.parse_args()

    if args.report and args.all:
        parser.error("--report and --all cannot be used together")
    if not args.report and not args.all:
        parser.error("Use --report <filename> for a first-run test or --all after review")

    if args.all:
        pdf_paths = sorted(SOURCE_DIR.glob("*.pdf"))
    else:
        report_name = args.report
        if not report_name.lower().endswith(".pdf"):
            report_name += ".pdf"
        pdf_paths = [SOURCE_DIR / report_name]

    missing = [str(path) for path in pdf_paths if not path.is_file()]
    if missing:
        raise FileNotFoundError(f"Report not found: {missing[0]}")

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    for pdf_path in pdf_paths:
        result = extract_report(pdf_path)
        output_path = OUTPUT_DIR / f"{pdf_path.stem}.json"
        output_path.write_text(
            json.dumps(result, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        table_count = sum(len(page["tables"]) for page in result["pages"])
        print(
            f"Extracted {result['bank_name']} {result['report_year']}: "
            f"{result['page_count']} pages, {table_count} tables -> {output_path}"
        )


if __name__ == "__main__":
    main()
