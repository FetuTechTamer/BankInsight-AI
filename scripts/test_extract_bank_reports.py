import unittest
from pathlib import Path

import pdfplumber

from extract_bank_reports import extract_page, parse_filename


WORKSPACE = Path(__file__).resolve().parents[1]
SOURCE_DIR = WORKSPACE / "data" / "source-reports"


def extract_one(stem: str, page_number: int) -> dict:
    pdf_path = SOURCE_DIR / f"{stem}.pdf"
    bank_name, _ = parse_filename(pdf_path)
    with pdfplumber.open(str(pdf_path)) as pdf:
        return extract_page(
            pdf_path,
            pdf.pages[page_number - 1],
            page_number,
            bank_name,
        )


def row_for(table: dict, label: str) -> list[str | None]:
    return next(
        row
        for row in table["rows"]
        if row and row[0] and row[0].strip().casefold() == label.casefold()
    )


class ExtractBankReportsRegressionTests(unittest.TestCase):
    def test_awash_statement_rows_are_deduplicated_and_aligned(self) -> None:
        page = extract_one("Awash_2023", 55)
        self.assertEqual(len(page["tables"]), 1)
        table = page["tables"][0]

        self.assertEqual(table["extraction_method"], "camelot_stream")
        self.assertEqual((len(table["rows"]), len(table["rows"][0])), (34, 6))
        self.assertEqual(row_for(table, "Cash and bank balances")[-2:], [
            "34,876,315",
            "32,049,124",
        ])
        self.assertEqual(row_for(table, "Total assets")[-2:], [
            "224,024,114",
            "183,391,057",
        ])
        self.assertEqual(row_for(table, "Total equity and liabilities")[-2:], [
            "224,024,114",
            "183,391,057",
        ])
        self.assertTrue(table["review_required"])

    def test_awash_equity_tables_preserve_all_financial_columns(self) -> None:
        cases = (
            (
                "Awash_2023",
                56,
                "As at 30 June 2023",
                ["14,649,656", "1,389", "5,852,088", "6,826,673",
                 "425,353", "290,031", "(76,863)", "27,968,329"],
            ),
            (
                "Awash_2024",
                60,
                "As at 30 June 2024",
                ["20,313,532", "1,389", "6,867,788", "8,996,114",
                 "1,558,753", "424,658", "(216,894)", "37,945,343"],
            ),
            (
                "Awash_2025",
                69,
                "As at 30 June 2025",
                ["27,874,601", "227,838", "10,682,738", "13,674,270",
                 "5,592,680", "544,393", "(243,595)", "58,352,927"],
            ),
        )
        for stem, page_number, total_label, expected_values in cases:
            with self.subTest(stem=stem):
                page = extract_one(stem, page_number)
                self.assertEqual(len(page["tables"]), 1)
                table = page["tables"][0]
                self.assertEqual(table["table_heading"], "Statement of Changes in Equity")
                self.assertEqual({len(row) for row in table["rows"]}, {10})
                self.assertTrue(table["review_required"])
                self.assertIn("low_camelot_parsing_accuracy", table["review_reasons"])

                total_row = row_for(table, total_label)
                self.assertEqual(total_row[2:], expected_values)
                for value in expected_values:
                    self.assertIn(value, page["text"])

    def test_dashen_stream_fallback_preserves_four_column_statement(self) -> None:
        page = extract_one("Dashen_2024", 48)
        self.assertEqual(len(page["tables"]), 1)
        table = page["tables"][0]

        self.assertEqual(table["extraction_method"], "camelot_stream")
        self.assertEqual((len(table["rows"]), len(table["rows"][0])), (41, 4))
        self.assertEqual(row_for(table, "Total assets")[-2:], [
            "183,720,295",
            "144,764,349",
        ])
        self.assertFalse(table["review_required"])

    def test_cbe_pdfplumber_regression_remains_39_by_4(self) -> None:
        page = extract_one("CBE_2024", 33)
        self.assertEqual(len(page["tables"]), 1)
        table = page["tables"][0]

        self.assertEqual(table["extraction_method"], "pdfplumber")
        self.assertEqual((len(table["rows"]), len(table["rows"][0])), (39, 4))
        self.assertEqual(row_for(table, "Total assets")[-2:], [
            "1,436,379,607,938",
            "1,305,886,381,909",
        ])


if __name__ == "__main__":
    unittest.main()
