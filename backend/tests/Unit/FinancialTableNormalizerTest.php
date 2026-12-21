<?php

namespace Tests\Unit;

use App\Services\FinancialData\FinancialTableNormalizer;
use PHPUnit\Framework\TestCase;

class FinancialTableNormalizerTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        set_error_handler(static function (int $severity, string $message, string $file, int $line): never {
            throw new \ErrorException($message, 0, $severity, $file, $line);
        });
    }

    protected function tearDown(): void
    {
        restore_error_handler();
        parent::tearDown();
    }

    public function test_it_preserves_raw_values_and_normalizes_explicit_thousand_units(): void
    {
        $normalizer = new FinancialTableNormalizer;
        $page = [
            'text' => "CONSOLIDATED STATEMENT OF FINANCIAL POSITION AS AT 30 JUNE 2024 (ETB'000)",
        ];
        $table = [
            'table_heading' => 'Statement of Financial Position',
            'original_units' => ['ETB'],
            'review_required' => false,
            'review_reasons' => [],
            'rows' => [
                ['', 'Notes', '30 June 2024', '30 June 2023'],
                ['Cash and cash equivalents', '1', '1,250', '(900)'],
                ['Unreported receivable', '2', '—', '75'],
            ],
        ];

        $normalized = $normalizer->normalize($page, $table, 2024);

        self::assertSame(['financial_position'], $normalizer->statementTypes($page, $table));
        self::assertSame([2 => 2024, 3 => 2023], $normalized['column_years']);
        self::assertSame('ETB\'000', $normalized['unit']['original_unit']);
        self::assertSame('1250', $normalized['metrics'][0]['original_value']);
        self::assertSame('1250000', $normalized['metrics'][0]['normalized_value']);
        self::assertSame('1,250', $normalized['metrics'][0]['original_value_text']);
        self::assertSame('-900000', $normalized['metrics'][1]['normalized_value']);
        self::assertSame('dash', $normalized['metrics'][2]['value_kind']);
        self::assertNull($normalized['metrics'][2]['original_value']);
    }

    public function test_it_does_not_assign_unknown_column_years_or_treat_them_as_verified(): void
    {
        $normalizer = new FinancialTableNormalizer;
        $normalized = $normalizer->normalize(
            ['text' => 'CONSOLIDATED STATEMENT OF FINANCIAL POSITION'],
            [
                'table_heading' => 'Statement of Financial Position',
                'original_units' => ['ETB'],
                'review_required' => false,
                'rows' => [
                    ['Assets', '1,000', '900'],
                    ['Total assets', '1,000', '900'],
                ],
            ],
            2024,
        );

        self::assertNull($normalized['metrics'][0]['period_year']);
        self::assertSame('needs-review', $normalized['metrics'][0]['verification_status']);
        self::assertSame('1000', $normalized['metrics'][0]['normalized_value']);
    }

    public function test_it_prefers_table_million_units_and_preserves_comparative_fiscal_years(): void
    {
        $normalizer = new FinancialTableNormalizer;
        $normalized = $normalizer->normalize(
            ['text' => "2. HIGHLIGHTS OF CBE'S FINANCIAL STATEMENTS\n"
                ."Birr 137 billion\nIncome Statement Comparison with 2022/23 FY\n"
                .'Particulars 2022/23 FY (Mn. Birr) 2023/24 FY (Mn. Birr) Growth (%)'],
            [
                'table_heading' => 'Income Statement Comparison with 2022/23 FY',
                'original_units' => ['Birr', 'billion'],
                'rows' => [
                    ['Income Statement Comparison with 2022/23 FY', null, null, null],
                    ['Particulars', '2022/23 FY (Mn. Birr)', '2023/24 FY (Mn. Birr)', 'Growth (%)'],
                    ['Total income', '118,917', '137,442', '15.6'],
                    ['Interest income', '87,824', '101,040', '15.0'],
                    ['Non-interest income', '31,093', '36,402', '17.1'],
                    ['Total expense', '96,807', '110,777', '14.4'],
                    ['Interest expense', '45,674', '44,485', '-2.6'],
                    ['Non-interest expense', '51,133', '66,292', '29.6'],
                    ['Profit before tax', '22,110', '26,665', '20.6'],
                ],
            ],
            2024,
        );

        self::assertSame([1 => 2023, 2 => 2024], $normalized['column_years']);
        self::assertSame('Mn. Birr', $normalized['unit']['original_unit']);
        self::assertSame('118917000000', $normalized['metrics'][0]['normalized_value']);
        self::assertSame('137442000000', $normalized['metrics'][1]['normalized_value']);
        self::assertSame('non_interest_income', $normalized['metrics'][4]['metric_code']);
        self::assertSame('non_interest_expense', $normalized['metrics'][10]['metric_code']);
        self::assertSame(2023, $normalized['metrics'][0]['period_year']);
        self::assertTrue($normalized['metrics'][0]['is_comparative']);
        self::assertSame(2024, $normalized['metrics'][1]['period_year']);
        self::assertCount(14, $normalized['metrics']);
        self::assertSame('2022/23 FY (Mn. Birr)', $normalized['metrics'][0]['column_label']);
    }

    public function test_it_recognizes_combined_profit_and_comprehensive_income_statements(): void
    {
        $normalizer = new FinancialTableNormalizer;

        self::assertSame(
            ['profit_or_loss_comprehensive_income'],
            $normalizer->statementTypes(
                ['text' => 'CONSOLIDATED STATEMENTS OF PROFIT OR LOSS AND OTHER COMPREHENSIVE INCOME'],
                ['table_heading' => 'Statement of Profit or Loss and Other Comprehensive Income'],
            ),
        );
    }

    public function test_other_comprehensive_income_rows_do_not_reclassify_equity_statements(): void
    {
        $normalizer = new FinancialTableNormalizer;

        self::assertSame(
            ['changes_in_equity'],
            $normalizer->statementTypes(
                ['text' => "Statement of Changes in Equity\nOther comprehensive income: 100"],
                [],
            ),
        );
    }

    public function test_it_does_not_classify_contents_or_auditor_pages_as_statements(): void
    {
        $normalizer = new FinancialTableNormalizer;

        self::assertSame([], $normalizer->statementTypes(
            ['text' => 'CONTENTS OF THE ANNEX | CONSOLIDATED STATEMENTS OF CHANGES IN EQUITY'],
            ['table_heading' => 'CONTENTS OF THE ANNEX'],
        ));
        self::assertSame([], $normalizer->statementTypes(
            ['text' => 'Independent Auditor’s Report | Statement of financial position'],
            [],
        ));
    }

    public function test_it_does_not_classify_notes_or_management_narrative_as_statements(): void
    {
        $normalizer = new FinancialTableNormalizer;

        self::assertSame([], $normalizer->statementTypes(
            [
                'text' => "Awash Bank S.C.\nReport of the Management\n"
                    .'The results are set out on the Statement of profit or loss.',
            ],
            [],
        ));
        self::assertSame([], $normalizer->statementTypes(
            [
                'text' => "COMMERCIAL BANK OF ETHIOPIA\n"
                    ."NOTES TO THE CONSOLIDATED FINANCIAL STATEMENTS\n"
                    .'Amounts are presented in the Statement of Financial Position.',
            ],
            [],
        ));
    }

    public function test_it_flags_reversed_equity_text_without_trusting_reversed_values(): void
    {
        $normalizer = new FinancialTableNormalizer;
        $page = ['text' => 'AIPOIHTE FO KNAB LAICREMMOC'];
        $table = [
            'table_heading' => '',
            'rows' => [
                ['latoT ytiuqE', '960,483,346,47', '313,323,320,22'],
                ['deniateR gninraE', '884,505,730,4', '762,089,78'],
            ],
        ];

        self::assertSame(['changes_in_equity'], $normalizer->statementTypes($page, $table));
        $normalized = $normalizer->normalize($page, $table, 2024);
        self::assertSame('unknown', $normalized['scope']);
        self::assertContains('reversed_text_layer_requires_review', $normalized['review_reasons']);
        self::assertNotEmpty($normalized['metrics']);
        self::assertNull($normalized['metrics'][0]['original_value']);
        self::assertSame('text', $normalized['metrics'][0]['value_kind']);
        self::assertSame('needs-review', $normalized['metrics'][0]['verification_status']);
        self::assertSame('960,483,346,47', $normalized['metrics'][0]['original_value_text']);
    }

    public function test_it_detects_cash_flows_from_statement_rows_when_title_is_unreadable(): void
    {
        $normalizer = new FinancialTableNormalizer;
        $page = ['text' => 'SSttaatteemmeentt ooff ccaasshh fflloowwss'];
        $table = [
            'table_heading' => '',
            'rows' => [
                ['Cash flows from operating activities', ''],
                ['Cash generated from operations', '1,250'],
            ],
        ];

        self::assertSame(['cash_flows'], $normalizer->statementTypes($page, $table));
        $normalized = $normalizer->normalize($page, $table, 2025);
        self::assertContains('statement_type_inferred_from_cashflow_rows', $normalized['review_reasons']);
    }

    public function test_it_preserves_a_late_cash_flow_text_section_without_claiming_structured_rows(): void
    {
        $normalizer = new FinancialTableNormalizer;
        $page = [
            'text' => implode("\n", array_fill(0, 25, 'Unrelated extracted page text'))
                ."\nStatement of Cash Flows\nCash flows from operating activities\n"
                ."Cash generated from operations 100 90\nCash and cash equivalents at the end of the year 200 180",
        ];

        self::assertSame(['cash_flows'], $normalizer->statementTypes($page, []));
        self::assertStringContainsString(
            'Cash generated from operations 100 90',
            $normalizer->statementExcerpt($page, 'cash_flows'),
        );
    }

    public function test_it_recovers_dashen_2023_flattened_statement_text_for_review(): void
    {
        $jsonPath = dirname(__DIR__, 3).DIRECTORY_SEPARATOR.'data'
            .DIRECTORY_SEPARATOR.'processed'.DIRECTORY_SEPARATOR.'Dashen_2023.json';
        $contents = file_get_contents($jsonPath);
        self::assertNotFalse($contents);
        $document = json_decode($contents, true, 512, JSON_THROW_ON_ERROR);
        $pagesByNumber = [];
        foreach ($document['pages'] as $page) {
            $pagesByNumber[$page['page_number']] = $page;
        }

        $normalizer = new FinancialTableNormalizer;
        $tablesByType = [];
        foreach ([23, 24, 25] as $pageNumber) {
            foreach ($normalizer->textFallbackTables($pagesByNumber[$pageNumber], 2023) as $table) {
                $tablesByType[$table['statement_type']] = [
                    'page' => $pagesByNumber[$pageNumber],
                    'table' => $table,
                ];
            }
        }

        self::assertArrayHasKey('profit_or_loss_comprehensive_income', $tablesByType);
        self::assertArrayHasKey('financial_position', $tablesByType);
        self::assertArrayHasKey('cash_flows', $tablesByType);

        $normalized = [];
        foreach ($tablesByType as $type => $source) {
            $normalized[$type] = $normalizer->normalize($source['page'], $source['table'], 2023);
            self::assertNotEmpty($normalized[$type]['metrics']);
            self::assertContains(
                'text_fallback_requires_review',
                $normalized[$type]['review_reasons'],
            );
            self::assertSame(
                'needs-review',
                $normalized[$type]['metrics'][0]['verification_status'],
            );
        }

        $findMetric = static function (array $normalization, string $code, int $year): array {
            foreach ($normalization['metrics'] as $metric) {
                if ($metric['metric_code'] === $code && $metric['period_year'] === $year) {
                    return $metric;
                }
            }

            self::fail("Missing {$code} for {$year}.");
        };

        $income = $findMetric(
            $normalized['profit_or_loss_comprehensive_income'],
            'interest_income',
            2023,
        );
        self::assertSame('13,407,751', $income['original_value_text']);
        self::assertSame('13407751000', $income['normalized_value']);
        self::assertSame(
            '9,347,068',
            $findMetric(
                $normalized['profit_or_loss_comprehensive_income'],
                'net_interest_income',
                2023,
            )['original_value_text'],
        );
        $totalAssets = $findMetric($normalized['financial_position'], 'total_assets', 2023);
        self::assertSame('1 44,640,932', $totalAssets['original_value_text']);
        self::assertSame('144640932000', $totalAssets['normalized_value']);
        $cashGenerated = $findMetric($normalized['cash_flows'], 'cash_generated_from_operations', 2023);
        self::assertSame('3 ,356,161', $cashGenerated['original_value_text']);
        self::assertSame('3356161000', $cashGenerated['normalized_value']);
    }
}
