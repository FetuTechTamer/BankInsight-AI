import unittest

from validate_bank_report_extraction import (
    amount_tokens,
    key_row_checks,
    source_title_match,
    statement_matches,
)


class ValidateBankReportExtractionTests(unittest.TestCase):
    def test_amount_tokens_normalize_signs_and_exclude_reporting_years(self) -> None:
        self.assertEqual(
            amount_tokens("2024 2023 1,234 (5,678) -9,012", 2024),
            {"1234", "-5678", "-9012"},
        )

    def test_combined_income_statement_matches_both_categories(self) -> None:
        title = (
            "CONSOLIDATED STATEMENTS OF PROFIT OR LOSS AND OTHER "
            "COMPREHENSIVE INCOME FOR THE YEAR ENDED 30 JUNE 2024"
        )
        self.assertTrue(statement_matches(title, "Profit or Loss"))
        self.assertTrue(statement_matches(title, "Comprehensive Income"))

    def test_source_title_match_excludes_contents_and_notes(self) -> None:
        self.assertFalse(source_title_match(
            "Contents\nStatement of Financial Position ........ 45\n2024",
            "Financial Position",
            2024,
        ))
        self.assertFalse(source_title_match(
            "Notes to the financial statements\n"
            "Statement of Financial Position disclosure\n30 June 2024",
            "Financial Position",
            2024,
        ))
        self.assertTrue(source_title_match(
            "Awash Bank\nStatement of Financial Position\n"
            "As at 30 June 2024\nTotal assets 1,000",
            "Financial Position",
            2024,
        ))

    def test_key_figure_check_compares_labeled_row_to_source_page(self) -> None:
        failures, reviews, passed = key_row_checks(
            "Financial Position",
            [["Total assets", "1,000"]],
            "Total assets 1,000",
            2024,
        )
        self.assertEqual((failures, reviews), ([], []))
        self.assertEqual(passed, ["Total assets"])

        failures, _, _ = key_row_checks(
            "Financial Position",
            [["Total assets", "999"]],
            "Total assets 1,000",
            2024,
        )
        self.assertTrue(any("do not appear" in failure for failure in failures))


if __name__ == "__main__":
    unittest.main()
