<?php

namespace App\Services\FinancialData;

use App\Models\AnnualReport;
use App\Models\Bank;
use App\Models\ExtractedTable;
use App\Models\FinancialMetric;
use App\Models\FinancialPeriod;
use App\Models\FinancialStatement;
use App\Models\SourceReference;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use RuntimeException;

class FinancialReportImporter
{
    private const BANKS = [
        'Awash' => [
            'name' => 'Awash Bank',
            'initials' => 'AW',
            'slug' => 'awash',
            'color' => '#3459d4',
        ],
        'CBE' => [
            'name' => 'Commercial Bank of Ethiopia',
            'initials' => 'CBE',
            'slug' => 'cbe',
            'color' => '#12816d',
        ],
        'Dashen' => [
            'name' => 'Dashen Bank',
            'initials' => 'DB',
            'slug' => 'dashen',
            'color' => '#8952bd',
        ],
    ];

    private const REQUIRED_STATEMENTS = [
        'financial_position',
        'profit_or_loss',
        'comprehensive_income',
        'cash_flows',
        'changes_in_equity',
    ];

    public function __construct(
        private readonly FinancialTableNormalizer $normalizer,
    ) {}

    /**
     * @param  array<string, mixed>  $metadata
     */
    private function validateOptionalMetadata(array $metadata, string $jsonPath): void
    {
        $financialYear = $metadata['financial_year'] ?? null;
        if ($financialYear !== null
            && (! is_int($financialYear) || $financialYear < 2022 || $financialYear > 2025)) {
            throw new RuntimeException("Invalid financial_year metadata in {$jsonPath}.");
        }
        foreach (['financial_year_label', 'reporting_date'] as $field) {
            if (isset($metadata[$field]) && ! is_string($metadata[$field])) {
                throw new RuntimeException("Invalid {$field} metadata in {$jsonPath}.");
            }
        }
        if (isset($metadata['reporting_date'])) {
            $date = \DateTimeImmutable::createFromFormat('!Y-m-d', $metadata['reporting_date']);
            if ($date === false || $date->format('Y-m-d') !== $metadata['reporting_date']) {
                throw new RuntimeException("Invalid reporting_date metadata in {$jsonPath}.");
            }
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function preview(?string $reportFilter = null): array
    {
        $this->assertSchemaReady();
        $prepared = $this->prepare($reportFilter);
        $this->assertNoConflicts($prepared);

        return $this->summary($prepared);
    }

    /**
     * @return array<string, mixed>
     */
    public function import(?string $reportFilter = null): array
    {
        $this->assertSchemaReady();

        return DB::transaction(function () use ($reportFilter): array {
            $prepared = $this->prepare($reportFilter);
            $this->assertNoConflicts($prepared);

            return [
                'plan' => $this->summary($prepared),
                'writes' => $this->persist($prepared),
            ];
        }, 3);
    }

    private function assertSchemaReady(): void
    {
        if (! Schema::hasTable('extracted_tables')) {
            throw new RuntimeException(
                'Required financial-data schema is missing. Run php artisan migrate first.'
            );
        }

        foreach (['source_table_id', 'original_value_text', 'period_key'] as $column) {
            $table = $column === 'period_key' ? 'financial_periods' : 'financial_metrics';
            if (! Schema::hasColumn($table, $column)) {
                throw new RuntimeException(
                    'Required financial-data schema is missing. Run php artisan migrate first.'
                );
            }
        }
    }

    /**
     * @return array{
     *     banks: array<string, array<string, string>>,
     *     reports: list<array<string, mixed>>
     * }
     */
    private function prepare(?string $reportFilter = null): array
    {
        if ($reportFilter !== null
            && ! preg_match('/^(?:Awash|CBE|Dashen)_(?:2023|2024|2025)$/', $reportFilter)) {
            throw new RuntimeException("Unknown report filter: {$reportFilter}.");
        }

        $projectRoot = dirname(base_path());
        $processedDirectory = $projectRoot.DIRECTORY_SEPARATOR.'data'
            .DIRECTORY_SEPARATOR.'processed';
        $sourceDirectory = $projectRoot.DIRECTORY_SEPARATOR.'data'
            .DIRECTORY_SEPARATOR.'source-reports';
        $prepared = [
            'banks' => $reportFilter === null ? self::BANKS : [],
            'reports' => [],
        ];

        foreach (self::BANKS as $bankKey => $bank) {
            foreach ([2023, 2024, 2025] as $reportYear) {
                $stem = "{$bankKey}_{$reportYear}";
                if ($reportFilter !== null && $stem !== $reportFilter) {
                    continue;
                }
                $prepared['banks'][$bankKey] = $bank;
                $jsonPath = $processedDirectory.DIRECTORY_SEPARATOR.$stem.'.json';
                $sourceFile = "{$stem}.pdf";
                $sourcePath = $sourceDirectory.DIRECTORY_SEPARATOR.$sourceFile;

                if (! is_file($jsonPath) || ! is_file($sourcePath)) {
                    throw new RuntimeException(
                        "Required JSON/PDF pair is missing for {$stem}."
                    );
                }

                $contents = file_get_contents($jsonPath);
                if ($contents === false) {
                    throw new RuntimeException("Unable to read {$jsonPath}.");
                }
                $metadata = json_decode($contents, true, 512, JSON_THROW_ON_ERROR);
                if (! is_array($metadata)
                    || ($metadata['bank_name'] ?? null) !== $bank['name']
                    || ($metadata['report_year'] ?? null) !== $reportYear
                    || ($metadata['source_file'] ?? null) !== $sourceFile
                    || ! is_array($metadata['pages'] ?? null)
                    || ! is_int($metadata['page_count'] ?? null)
                    || count($metadata['pages']) !== $metadata['page_count']) {
                    throw new RuntimeException("Invalid or inconsistent metadata in {$jsonPath}.");
                }
                $this->validateOptionalMetadata($metadata, $jsonPath);

                $report = [
                    'stem' => $stem,
                    'bank_key' => $bankKey,
                    'bank' => $bank,
                    'filename' => $sourceFile,
                    'filename_year' => $reportYear,
                    'financial_year' => $metadata['financial_year'] ?? null,
                    'financial_year_label' => $metadata['financial_year_label'] ?? null,
                    'reporting_date' => $metadata['reporting_date'] ?? null,
                    'page_count' => $metadata['page_count'],
                    'file_path' => 'data/source-reports/'.$sourceFile,
                    'pages' => [],
                    'tables' => [],
                    'statements' => [],
                    'period_years' => [],
                    'period_dates' => [],
                    'found_statement_types' => [],
                    'missing_statement_types' => [],
                    'missing_metadata' => [],
                ];

                foreach (['financial_year', 'financial_year_label', 'reporting_date'] as $field) {
                    if (! array_key_exists($field, $metadata) || $metadata[$field] === null) {
                        $report['missing_metadata'][] = $field;
                    }
                }

                foreach ($metadata['pages'] as $pageIndex => $page) {
                    if (! is_array($page)) {
                        throw new RuntimeException(
                            "Malformed page {$pageIndex} in {$jsonPath}; refusing to drop it."
                        );
                    }
                    $pageNumber = $page['page_number'] ?? ($pageIndex + 1);
                    if (! is_int($pageNumber) || $pageNumber < 1) {
                        throw new RuntimeException(
                            "Invalid page number in {$jsonPath}; refusing to import."
                        );
                    }
                    $page['page_number'] = $pageNumber;
                    $pageTableTypes = [];
                    $pageTables = $page['tables'] ?? [];
                    if (! is_array($pageTables)) {
                        throw new RuntimeException(
                            "Malformed tables list on {$stem} PDF page {$pageNumber}."
                        );
                    }

                    $metricTypesFound = [];
                    $nextTableIndex = 1;
                    foreach ($pageTables as $tableIndex => $candidate) {
                        if (! is_array($candidate)) {
                            continue;
                        }
                        $candidateIndex = $candidate['table_index'] ?? ($tableIndex + 1);
                        if (is_int($candidateIndex) && $candidateIndex >= 1) {
                            $nextTableIndex = max($nextTableIndex, $candidateIndex + 1);
                        }
                        $candidateRows = $candidate['rows'] ?? [];
                        $candidate['rows'] = is_array($candidateRows) ? $candidateRows : [];
                        $candidateTypes = $this->normalizer->statementTypes($page, $candidate);
                        if (! $candidateTypes) {
                            continue;
                        }
                        $candidateNormalization = $this->normalizer->normalize(
                            $page,
                            $candidate,
                            $reportYear,
                        );
                        if ($candidateNormalization['metrics']) {
                            foreach ($candidateTypes as $candidateType) {
                                $metricTypesFound[$candidateType] = true;
                            }
                        }
                    }
                    $fallbackTables = $stem === 'Dashen_2023'
                        ? $this->normalizer->textFallbackTables($page, $reportYear)
                        : [];
                    foreach ($fallbackTables as $fallbackTable) {
                        if (isset($metricTypesFound[$fallbackTable['statement_type']])) {
                            continue;
                        }
                        $fallbackTable['table_index'] = $nextTableIndex++;
                        $pageTables[] = $fallbackTable;
                    }

                    foreach ($pageTables as $tableIndex => $table) {
                        if (! is_array($table)) {
                            throw new RuntimeException(
                                "Malformed table {$tableIndex} on {$stem} PDF page {$pageNumber}."
                            );
                        }
                        $resolvedTableIndex = $table['table_index'] ?? ($tableIndex + 1);
                        if (! is_int($resolvedTableIndex) || $resolvedTableIndex < 1) {
                            throw new RuntimeException(
                                "Invalid table index on {$stem} PDF page {$pageNumber}."
                            );
                        }

                        $tableRows = $table['rows'] ?? [];
                        $storedRows = $tableRows ?? [];
                        $table['table_index'] = $resolvedTableIndex;
                        $table['rows'] = is_array($storedRows) ? $storedRows : [];
                        $statementTypes = $this->normalizer->statementTypes($page, $table);
                        $normalized = $statementTypes
                            ? $this->normalizer->normalize($page, $table, $reportYear)
                            : null;
                        $tableKey = "{$pageNumber}:{$resolvedTableIndex}";
                        $tablePlan = [
                            'key' => $tableKey,
                            'page_number' => $pageNumber,
                            'table_index' => $resolvedTableIndex,
                            'heading' => is_string($table['table_heading'] ?? null)
                                ? $table['table_heading']
                                : null,
                            'original_units' => is_array($table['original_units'] ?? null)
                                ? $table['original_units']
                                : [],
                            'rows' => $storedRows,
                            'extraction_method' => is_string($table['extraction_method'] ?? null)
                                ? $table['extraction_method']
                                : null,
                            'review_required' => (bool) ($table['review_required'] ?? false)
                                || ! is_array($tableRows)
                                || ($normalized !== null && (bool) $normalized['review_reasons']),
                            'review_reasons' => array_values(array_unique(array_merge(
                                is_array($table['review_reasons'] ?? null)
                                    ? $table['review_reasons']
                                    : [],
                                is_array($tableRows) ? [] : ['malformed_table_rows'],
                                $normalized['review_reasons'] ?? [],
                            ))),
                            'statement_types' => $statementTypes,
                            'normalization' => $normalized,
                        ];
                        $report['tables'][] = $tablePlan;

                        if ($normalized === null) {
                            continue;
                        }

                        foreach ($statementTypes as $statementType) {
                            $pageTableTypes[$statementType] = true;
                            $report['found_statement_types'][$statementType] = true;
                            $statementKey = $this->statementKey(
                                $statementType,
                                $normalized['current_year'],
                                $normalized['scope'],
                                $normalized['segment'],
                            );
                            $report['statements'][$statementKey] ??= [
                                'key' => $statementKey,
                                'type' => $statementType,
                                'scope' => $normalized['scope'],
                                'segment' => $normalized['segment'],
                                'period_year' => $normalized['current_year'],
                                'page_number' => $pageNumber,
                                'name' => $this->statementDisplayName(
                                    $tablePlan['heading'],
                                    $statementType,
                                ),
                                'original_units' => $normalized['unit']['original_unit']
                                    ? [$normalized['unit']['original_unit']]
                                    : $tablePlan['original_units'],
                                'verification_status' => $tablePlan['review_required']
                                    ? 'needs-review'
                                    : 'pending',
                                'review_reasons' => $tablePlan['review_reasons'],
                                'metric_specs' => [],
                            ];
                            foreach ($normalized['metrics'] as $metric) {
                                $metric['statement_type'] = $statementType;
                                $metric['table_key'] = $tableKey;
                                $metric['period_year'] = $metric['period_year']
                                    ?? $normalized['current_year'];
                                $metric['verification_status'] = $tablePlan['review_required']
                                    || $metric['review_required']
                                    ? 'needs-review'
                                    : 'pending';
                                $report['statements'][$statementKey]['metric_specs'][] = $metric;
                                if ($metric['period_year'] !== null) {
                                    $report['period_years'][$metric['period_year']] = true;
                                }
                            }
                            foreach ($normalized['period_dates'] as $periodYear => $periodDate) {
                                $report['period_dates'][$periodYear] = $periodDate;
                            }
                            if ($normalized['current_year'] !== null) {
                                $report['period_years'][$normalized['current_year']] = true;
                            }
                        }
                    }

                    $textOnlyTypes = $this->normalizer->statementTypes($page, []);
                    foreach ($textOnlyTypes as $statementType) {
                        if (isset($pageTableTypes[$statementType])) {
                            continue;
                        }
                        $report['found_statement_types'][$statementType] ??= false;
                        $normalization = $this->normalizer->normalize($page, [], $reportYear);
                        $statementKey = $this->statementKey(
                            $statementType,
                            $normalization['current_year'],
                            $normalization['scope'],
                            $normalization['segment'],
                        );
                        $report['statements'][$statementKey] ??= [
                            'key' => $statementKey,
                            'type' => $statementType,
                            'scope' => $normalization['scope'],
                            'segment' => $normalization['segment'],
                            'period_year' => $normalization['current_year'],
                            'page_number' => $pageNumber,
                            'name' => $this->statementName($statementType),
                            'original_units' => [],
                            'verification_status' => 'needs-review',
                            'review_reasons' => ['statement_text_without_structured_table'],
                            'text_excerpt' => $this->normalizer->statementExcerpt($page, $statementType),
                            'metric_specs' => [],
                        ];
                        if ($normalization['current_year'] !== null) {
                            $report['period_years'][$normalization['current_year']] = true;
                        }
                        foreach ($normalization['period_dates'] as $periodYear => $periodDate) {
                            $report['period_dates'][$periodYear] = $periodDate;
                        }
                    }

                    $report['pages'][] = $page;
                }

                foreach (self::REQUIRED_STATEMENTS as $requiredType) {
                    $present = ($report['found_statement_types'][$requiredType] ?? false) === true
                        || ($requiredType === 'profit_or_loss'
                            && ($report['found_statement_types']['profit_or_loss_comprehensive_income'] ?? false) === true)
                        || ($requiredType === 'comprehensive_income'
                            && ($report['found_statement_types']['profit_or_loss_comprehensive_income'] ?? false) === true);
                    if (! $present) {
                        $report['missing_statement_types'][] = $requiredType;
                    }
                }

                $report['period_years'] = array_map('intval', array_keys($report['period_years']));
                sort($report['period_years']);
                $prepared['reports'][] = $report;
            }
        }

        return $prepared;
    }

    /**
     * @param  array<string, mixed>  $prepared
     */
    private function assertNoConflicts(array $prepared): void
    {
        foreach ($prepared['banks'] as $attributes) {
            $matches = Bank::query()
                ->where(function ($query) use ($attributes): void {
                    $query->where('slug', $attributes['slug'])
                        ->orWhere('name', $attributes['name'])
                        ->orWhere('initials', $attributes['initials']);
                })
                ->get();
            if ($matches->count() > 1) {
                throw new RuntimeException(
                    "Multiple existing bank rows match {$attributes['name']}; import aborted."
                );
            }
            $existing = $matches->first();
            if ($existing === null) {
                continue;
            }
            foreach (['name', 'initials', 'slug'] as $field) {
                if ($existing->{$field} !== '' && $existing->{$field} !== $attributes[$field]) {
                    throw new RuntimeException(
                        "Existing bank {$existing->id} conflicts on {$field}; import aborted."
                    );
                }
            }
        }

        foreach ($prepared['reports'] as $report) {
            $bank = Bank::query()->where('slug', $report['bank']['slug'])->first();
            if ($bank === null) {
                continue;
            }
            $existing = AnnualReport::query()
                ->where('bank_id', $bank->id)
                ->where('filename_year', $report['filename_year'])
                ->first();
            if ($existing === null) {
                continue;
            }
            foreach (['filename', 'page_count', 'file_path'] as $field) {
                $current = $existing->{$field};
                if ($current !== null && $current !== '' && (string) $current !== (string) $report[$field]) {
                    throw new RuntimeException(
                        "Existing report {$existing->id} conflicts on {$field}; import aborted."
                    );
                }
            }
        }
    }

    /**
     * @param  array<string, mixed>  $prepared
     * @return array<string, mixed>
     */
    private function summary(array $prepared): array
    {
        $summary = [
            'banks' => count($prepared['banks']),
            'reports' => count($prepared['reports']),
            'extracted_tables' => 0,
            'statements' => 0,
            'metrics' => 0,
            'source_references' => 0,
            'pending_metrics' => 0,
            'review_metrics' => 0,
            'periods' => 0,
            'missing_metadata' => [],
            'coverage' => [],
        ];

        foreach ($prepared['reports'] as $report) {
            $summary['extracted_tables'] += count($report['tables']);
            $summary['statements'] += count($report['statements']);
            $summary['periods'] += max(1, count($report['period_years']));
            $summary['missing_metadata'][$report['stem']] = $report['missing_metadata'];
            $summary['coverage'][$report['stem']] = $report['missing_statement_types'];
            foreach ($report['statements'] as $statement) {
                $summary['metrics'] += count($statement['metric_specs']);
                $summary['source_references'] += count($statement['metric_specs']);
                if ($statement['text_excerpt'] ?? false) {
                    $summary['source_references']++;
                }
                foreach ($statement['metric_specs'] as $metric) {
                    if ($metric['verification_status'] === 'needs-review') {
                        $summary['review_metrics']++;
                    } else {
                        $summary['pending_metrics']++;
                    }
                }
            }
        }

        return $summary;
    }

    /**
     * @param  array<string, mixed>  $prepared
     * @return array<string, mixed>
     */
    private function persist(array $prepared): array
    {
        $counts = [
            'banks' => 0,
            'reports' => 0,
            'periods' => 0,
            'extracted_tables' => 0,
            'statements' => 0,
            'metrics' => 0,
            'metrics_updated' => 0,
            'metrics_reclassified' => 0,
            'source_references' => 0,
            'statements_reclassified' => 0,
            'coverage' => [],
            'missing_metadata' => [],
        ];
        $bankModels = [];
        $reportModels = [];

        foreach ($prepared['banks'] as $bankKey => $attributes) {
            $matches = Bank::query()
                ->where(function ($query) use ($attributes): void {
                    $query->where('slug', $attributes['slug'])
                        ->orWhere('name', $attributes['name'])
                        ->orWhere('initials', $attributes['initials']);
                })
                ->get();
            $bank = $matches->first();
            if ($bank === null) {
                $bank = Bank::query()->create($attributes);
                $counts['banks']++;
            } else {
                $updates = [];
                foreach (['name', 'initials', 'slug', 'color'] as $field) {
                    if ($bank->{$field} === null || $bank->{$field} === '') {
                        $updates[$field] = $attributes[$field];
                    }
                }
                if ($updates) {
                    $bank->fill($updates)->save();
                }
            }
            $bankModels[$bankKey] = $bank;
        }

        foreach ($prepared['reports'] as $reportSpec) {
            $bank = $bankModels[$reportSpec['bank_key']];
            $report = AnnualReport::query()
                ->where('bank_id', $bank->id)
                ->where('filename_year', $reportSpec['filename_year'])
                ->first();
            $new = $report === null;
            if ($new) {
                $report = AnnualReport::query()->create([
                    'bank_id' => $bank->id,
                    'filename' => $reportSpec['filename'],
                    'filename_year' => $reportSpec['filename_year'],
                    'financial_year' => $reportSpec['financial_year'],
                    'financial_year_label' => $reportSpec['financial_year_label'],
                    'reporting_date' => $reportSpec['reporting_date'],
                    'page_count' => $reportSpec['page_count'],
                    'file_path' => $reportSpec['file_path'],
                    'status' => 'needs-review',
                    'verification_status' => 'pending',
                ]);
                $counts['reports']++;
            } else {
                $this->fillMissingReportMetadata($report, $reportSpec);
            }
            $reportModels[$reportSpec['stem']] = $report;
            $counts['missing_metadata'][$reportSpec['stem']] = $reportSpec['missing_metadata'];
            $counts['coverage'][$reportSpec['stem']] = $reportSpec['missing_statement_types'];

            $periodModels = [];
            $years = $reportSpec['period_years'];
            if (! $years) {
                $years = [null];
            }
            foreach ($years as $year) {
                $period = $this->ensurePeriod($report, $bank, $reportSpec, $year);
                if ($period->wasRecentlyCreated) {
                    $counts['periods']++;
                }
                $periodModels[$year === null ? 'unknown' : (string) $year] = $period;
            }
            if (! isset($periodModels['unknown'])) {
                $periodModels['unknown'] = $this->ensurePeriod($report, $bank, $reportSpec, null);
                if ($periodModels['unknown']->wasRecentlyCreated) {
                    $counts['periods']++;
                }
            }

            $tableModels = [];
            $expectedTableTypes = [];
            $expectedMetricCells = [];
            foreach ($reportSpec['tables'] as $tableSpec) {
                $tableModel = $this->ensureExtractedTable($report, $tableSpec);
                $tableModels[$tableSpec['key']] = $tableModel;
                $expectedTableTypes[$tableModel->id] = $tableSpec['statement_types'];
                if ($tableModel->wasRecentlyCreated) {
                    $counts['extracted_tables']++;
                }
            }
            $expectedStatementKeys = array_fill_keys(array_keys($reportSpec['statements']), true);

            $statementModels = [];
            foreach ($reportSpec['statements'] as $statementSpec) {
                $periodKey = $statementSpec['period_year'] === null
                    ? 'unknown'
                    : (string) $statementSpec['period_year'];
                $period = $periodModels[$periodKey] ?? $periodModels['unknown'];
                $statement = $this->ensureStatement($report, $bank, $period, $statementSpec);
                $statementModels[$statementSpec['key']] = $statement;
                if ($statement->wasRecentlyCreated) {
                    $counts['statements']++;
                }
            }

            foreach ($reportSpec['statements'] as $statementKey => $statementSpec) {
                $statement = $statementModels[$statementKey];
                if (($statementSpec['text_excerpt'] ?? '') !== '') {
                    $reference = $this->ensureStatementTextReference(
                        $report,
                        $statement,
                        $statementSpec,
                    );
                    if ($reference->wasRecentlyCreated) {
                        $counts['source_references']++;
                    }
                }
                foreach ($statementSpec['metric_specs'] as $metricSpec) {
                    $periodKey = $metricSpec['period_year'] === null
                        ? 'unknown'
                        : (string) $metricSpec['period_year'];
                    $period = $periodModels[$periodKey] ?? $periodModels['unknown'];
                    $table = $tableModels[$metricSpec['table_key']];
                    $expectedMetricCells[$table->id][$metricSpec['statement_type']][
                        $metricSpec['row_index'].':'.$metricSpec['column_index']
                    ] = true;
                    $metric = $this->ensureMetric(
                        $bank,
                        $report,
                        $period,
                        $statement,
                        $table,
                        $metricSpec,
                        $reportSpec['filename_year'],
                    );
                    if ($metric->wasRecentlyCreated) {
                        $counts['metrics']++;
                    } elseif ($metric->wasChanged()) {
                        $counts['metrics_updated']++;
                    }

                    $reference = $this->ensureSourceReference(
                        $report,
                        $statement,
                        $metric,
                        $table,
                        $metricSpec,
                    );
                    if ($reference->wasRecentlyCreated) {
                        $counts['source_references']++;
                    }
                }
            }
            $counts['metrics_reclassified'] += $this->reclassifyUnmatchedMetrics(
                $report,
                $expectedTableTypes,
                $expectedMetricCells,
            );
            $counts['statements_reclassified'] += $this->reclassifyUnmatchedStatements(
                $report,
                $expectedStatementKeys,
            );
        }
        $counts['statements_reclassified'] += $this->reclassifyUnconfirmedTextOnlyStatements();

        return $counts;
    }

    private function reclassifyUnconfirmedTextOnlyStatements(): int
    {
        $updated = 0;
        $references = SourceReference::query()
            ->with(['statement.metrics'])
            ->whereNull('metric_id')
            ->where('locator', 'like', '%/page-text')
            ->get();

        foreach ($references as $reference) {
            $statement = $reference->statement;
            if ($statement === null
                || $statement->metrics->isNotEmpty()
                || str_starts_with($statement->statement_type, 'unclassified_')
                || ! in_array('statement_text_without_structured_table', $statement->review_reasons ?? [], true)) {
                continue;
            }

            $recognizedTypes = $this->normalizer->statementTypes(
                ['text' => (string) $reference->excerpt],
                [],
            );
            if (in_array($statement->statement_type, $recognizedTypes, true)) {
                continue;
            }

            $priorType = $statement->statement_type;
            $page = (int) ($reference->pdf_page ?? $statement->pdf_page ?? 0);
            $statement->statement_type = "unclassified_text_page_{$page}_{$statement->id}";
            $statement->statement_name = "Unclassified text-only page (PDF page {$page})";
            $statement->verification_status = 'needs-review';
            $statement->review_reasons = array_values(array_unique(array_merge(
                $statement->review_reasons ?? [],
                ['text_only_candidate_not_confirmed', "prior_statement_type_{$priorType}"],
            )));
            $statement->save();
            $updated++;
        }

        return $updated;
    }

    /**
     * @param  array<int, list<string>>  $expectedTypes
     * @param  array<int, array<string, array<string, bool>>>  $expectedMetricCells
     */
    private function reclassifyUnmatchedMetrics(
        AnnualReport $report,
        array $expectedTypes,
        array $expectedMetricCells,
    ): int {
        $updated = 0;
        $metrics = FinancialMetric::query()
            ->where('report_id', $report->id)
            ->whereNotNull('source_table_id')
            ->get();

        foreach ($metrics as $metric) {
            if (str_starts_with($metric->metric_code, 'unverified_')) {
                continue;
            }
            $cellKey = $metric->row_index.':'.$metric->column_index;
            if (in_array($metric->statement_type, $expectedTypes[$metric->source_table_id] ?? [], true)
                && isset(
                    $expectedMetricCells[$metric->source_table_id][$metric->statement_type][$cellKey],
                )) {
                continue;
            }

            $priorCode = $metric->metric_code;
            $metric->statement_type = 'unclassified';
            $metric->metric_code = 'unverified_'.$priorCode;
            $metric->verification_status = 'needs-review';
            $metric->save();
            $updated++;
        }

        return $updated;
    }

    /**
     * @param  array<string, bool>  $expectedKeys
     */
    private function reclassifyUnmatchedStatements(
        AnnualReport $report,
        array $expectedKeys,
    ): int {
        $updated = 0;
        $statements = FinancialStatement::query()
            ->with([
                'period',
                'metrics',
                'sourceReferences' => fn ($references) => $references->whereNull('metric_id'),
            ])
            ->where('report_id', $report->id)
            ->get();

        foreach ($statements as $statement) {
            $statementKey = $this->statementKey(
                $statement->statement_type,
                $statement->period?->financial_year,
                $statement->scope,
                $statement->segment,
            );
            if (isset($expectedKeys[$statementKey])) {
                continue;
            }

            $validMetrics = $statement->metrics->filter(
                static fn (FinancialMetric $metric): bool => $metric->statement_type !== 'unclassified'
                    && ! str_starts_with($metric->metric_code, 'unverified_'),
            );
            if ($validMetrics->isNotEmpty()) {
                continue;
            }

            $textReference = $statement->sourceReferences->first();
            if ($textReference !== null
                && in_array(
                    $statement->statement_type,
                    $this->normalizer->statementTypes(['text' => (string) $textReference->excerpt], []),
                    true,
                )) {
                continue;
            }

            if (str_starts_with($statement->statement_type, 'unclassified_')) {
                continue;
            }

            $priorType = $statement->statement_type;
            $page = (int) ($textReference?->pdf_page ?? $statement->pdf_page ?? 0);
            $statement->statement_type = "unclassified_source_page_{$page}_{$statement->id}";
            $statement->statement_name = "Unclassified source page (PDF page {$page})";
            $statement->verification_status = 'needs-review';
            $statement->review_reasons = array_values(array_unique(array_merge(
                $statement->review_reasons ?? [],
                ['statement_classification_not_confirmed', "prior_statement_type_{$priorType}"],
            )));
            $statement->save();
            $updated++;
        }

        return $updated;
    }

    /**
     * @param  array<string, mixed>  $spec
     */
    private function fillMissingReportMetadata(AnnualReport $report, array $spec): void
    {
        $updates = [];
        foreach ([
            'filename',
            'page_count',
            'file_path',
            'financial_year',
            'financial_year_label',
            'reporting_date',
        ] as $field) {
            $current = $report->{$field};
            $incoming = $spec[$field] ?? null;
            if ($current === null || $current === '') {
                if ($incoming !== null) {
                    $updates[$field] = $incoming;
                }
            } elseif ($incoming !== null && (string) $current !== (string) $incoming) {
                throw new RuntimeException(
                    "Existing report {$report->id} conflicts on {$field}; import aborted."
                );
            }
        }
        if ($report->status === null || $report->status === '') {
            $updates['status'] = 'needs-review';
        }
        if ($report->verification_status === null || $report->verification_status === '') {
            $updates['verification_status'] = 'pending';
        }
        if ($updates) {
            $report->fill($updates)->save();
        }
    }

    /**
     * @param  array<string, mixed>  $reportSpec
     */
    private function ensurePeriod(
        AnnualReport $report,
        Bank $bank,
        array $reportSpec,
        ?int $year,
    ): FinancialPeriod {
        $periodKey = $year === null ? 'unknown' : "year:{$year}";
        $period = FinancialPeriod::query()->firstOrNew([
            'report_id' => $report->id,
            'period_key' => $periodKey,
        ]);
        if ($period->exists) {
            if ($year !== null && $period->financial_year !== null
                && (int) $period->financial_year !== $year) {
                throw new RuntimeException(
                    "Existing period {$period->id} conflicts with source year {$year}."
                );
            }

            return $period;
        }

        $date = $year === null ? null : $this->dateForYear($reportSpec, $year);
        $period->fill([
            'bank_id' => $bank->id,
            'filename_year' => $reportSpec['filename_year'],
            'financial_year' => $year,
            'financial_year_label' => $year === $reportSpec['filename_year']
                ? ($reportSpec['financial_year_label'] ?? null)
                : null,
            'period_start' => null,
            'period_end' => $date,
            'reporting_date' => $date,
            'verification_status' => $date === null ? 'needs-review' : 'pending',
        ])->save();

        return $period;
    }

    /**
     * @param  array<string, mixed>  $reportSpec
     */
    private function dateForYear(array $reportSpec, int $year): ?string
    {
        if (isset($reportSpec['period_dates'][$year])) {
            return $reportSpec['period_dates'][$year];
        }
        if ($year === $reportSpec['filename_year'] && $reportSpec['reporting_date']) {
            return $reportSpec['reporting_date'];
        }

        return null;
    }

    /**
     * @param  array<string, mixed>  $tableSpec
     */
    private function ensureExtractedTable(AnnualReport $report, array $tableSpec): ExtractedTable
    {
        $table = ExtractedTable::query()->firstOrNew([
            'report_id' => $report->id,
            'pdf_page' => $tableSpec['page_number'],
            'table_index' => $tableSpec['table_index'],
        ]);
        if ($table->exists) {
            if ($table->rows !== $tableSpec['rows']) {
                $table->review_required = true;
                $table->review_reasons = array_values(array_unique(array_merge(
                    $table->review_reasons ?? [],
                    $tableSpec['review_reasons'] ?? [],
                    ['Incoming extracted rows differ; existing stored rows preserved pending review.'],
                )));
                $table->save();
            }
            if ($tableSpec['review_required'] && ! $table->review_required) {
                $table->review_required = true;
                $table->review_reasons = array_values(array_unique(array_merge(
                    $table->review_reasons ?? [],
                    $tableSpec['review_reasons'],
                )));
                $table->save();
            }

            return $table;
        }

        $table->fill([
            'table_heading' => $tableSpec['heading'],
            'original_units' => $tableSpec['original_units'],
            'rows' => $tableSpec['rows'],
            'extraction_method' => $tableSpec['extraction_method'],
            'review_required' => $tableSpec['review_required'],
            'review_reasons' => $tableSpec['review_reasons'],
        ])->save();

        return $table;
    }

    /**
     * @param  array<string, mixed>  $spec
     */
    private function ensureStatement(
        AnnualReport $report,
        Bank $bank,
        FinancialPeriod $period,
        array $spec,
    ): FinancialStatement {
        $statement = FinancialStatement::query()->firstOrNew([
            'report_id' => $report->id,
            'period_id' => $period->id,
            'statement_type' => $spec['type'],
            'scope' => $spec['scope'],
            'segment' => $spec['segment'],
        ]);
        if ($statement->exists) {
            $verificationStatus = $this->moreConservativeStatus(
                $statement->verification_status,
                $spec['verification_status'],
            );
            $reviewReasons = array_values(array_unique(array_merge(
                $statement->review_reasons ?? [],
                $spec['review_reasons'],
            )));
            if ($statement->verification_status !== $verificationStatus
                || $statement->review_reasons !== $reviewReasons) {
                $statement->verification_status = $verificationStatus;
                $statement->review_reasons = $reviewReasons;
                $statement->save();
            }

            return $statement;
        }

        $statement->fill([
            'bank_id' => $bank->id,
            'statement_name' => $spec['name'],
            'pdf_page' => $spec['page_number'],
            'printed_page' => null,
            'original_units' => $spec['original_units'],
            'verification_status' => $spec['verification_status'],
            'review_reasons' => $spec['review_reasons'],
        ])->save();

        return $statement;
    }

    /**
     * @param  array<string, mixed>  $spec
     */
    private function ensureMetric(
        Bank $bank,
        AnnualReport $report,
        FinancialPeriod $period,
        FinancialStatement $statement,
        ExtractedTable $table,
        array $spec,
        int $reportYear,
    ): FinancialMetric {
        $metric = FinancialMetric::query()->firstOrNew([
            'statement_id' => $statement->id,
            'source_table_id' => $table->id,
            'row_index' => $spec['row_index'],
            'column_index' => $spec['column_index'],
        ]);
        $attributes = [
            'bank_id' => $bank->id,
            'report_id' => $report->id,
            'period_id' => $period->id,
            'metric_name' => $spec['metric_name'],
            'metric_code' => $spec['metric_code'] ?: 'unclassified',
            'statement_type' => $spec['statement_type'],
            'statement_scope' => $statement->scope,
            'original_value' => $spec['original_value'],
            'original_value_text' => $spec['original_value_text'],
            'original_unit' => $spec['unit']['original_unit'],
            'normalized_value' => $spec['normalized_value'],
            'normalized_unit' => $spec['normalized_unit'],
            'display_unit' => $spec['unit']['original_unit'],
            'currency' => $spec['currency'],
            'pdf_page' => $table->pdf_page,
            'printed_page' => null,
            'is_comparative' => $spec['is_comparative'],
            'comparative_for_year' => $spec['is_comparative'] ? $spec['period_year'] : null,
            'verification_status' => $spec['verification_status'],
            'value_kind' => $spec['value_kind'],
            'column_label' => $spec['column_label'],
        ];
        if ($metric->exists) {
            if ($metric->original_value_text !== $attributes['original_value_text']) {
                $metric->verification_status = 'needs-review';
                $metric->save();

                return $metric;
            }
            $attributes['verification_status'] = $this->moreConservativeStatus(
                $metric->verification_status,
                $attributes['verification_status'],
            );
            $updates = [];
            foreach ($attributes as $field => $incoming) {
                $current = $metric->{$field};
                $matches = in_array($field, ['original_value', 'normalized_value'], true)
                    ? $this->decimalValuesMatch($current, $incoming)
                    : ($current === null && $incoming === null)
                        || ($current !== null && $incoming !== null && (string) $current === (string) $incoming);
                if (! $matches) {
                    $updates[$field] = $incoming;
                }
            }
            if ($updates) {
                $metric->fill($updates)->save();
            }

            return $metric;
        }

        if ($spec['period_year'] === $reportYear && $spec['is_comparative']) {
            throw new RuntimeException('Current-period metric was incorrectly marked comparative.');
        }
        $metric->fill($attributes)->save();

        return $metric;
    }

    private function decimalValuesMatch(mixed $left, mixed $right): bool
    {
        if ($left === null || $right === null) {
            return $left === null && $right === null;
        }

        return $this->canonicalDecimal((string) $left) === $this->canonicalDecimal((string) $right);
    }

    private function canonicalDecimal(string $value): string
    {
        $negative = str_starts_with($value, '-');
        $unsigned = ltrim($value, '+-');
        [$integer, $fraction] = array_pad(explode('.', $unsigned, 2), 2, '');
        $integer = ltrim($integer, '0') ?: '0';
        $fraction = rtrim($fraction, '0');
        $canonical = $integer.($fraction === '' ? '' : '.'.$fraction);

        return $canonical === '0' ? '0' : ($negative ? '-'.$canonical : $canonical);
    }

    /**
     * @param  array<string, mixed>  $spec
     */
    private function ensureSourceReference(
        AnnualReport $report,
        FinancialStatement $statement,
        FinancialMetric $metric,
        ExtractedTable $table,
        array $spec,
    ): SourceReference {
        $locator = sprintf(
            'pdf:%d/table:%d/row:%d/column:%d',
            $table->pdf_page,
            $table->table_index,
            $spec['row_index'],
            $spec['column_index'],
        );
        $reference = SourceReference::query()->firstOrNew([
            'metric_id' => $metric->id,
            'locator' => $locator,
        ]);
        if ($reference->exists) {
            return $reference;
        }

        $reference->fill([
            'report_id' => $report->id,
            'statement_id' => $statement->id,
            'pdf_page' => $table->pdf_page,
            'printed_page' => null,
            'excerpt' => mb_substr((string) $spec['source_excerpt'], 0, 4000),
        ])->save();

        return $reference;
    }

    /**
     * @param  array<string, mixed>  $spec
     */
    private function ensureStatementTextReference(
        AnnualReport $report,
        FinancialStatement $statement,
        array $spec,
    ): SourceReference {
        $page = (int) $spec['page_number'];
        $locator = sprintf('pdf:%d/page-text', $page);
        $reference = SourceReference::query()->firstOrNew([
            'report_id' => $report->id,
            'statement_id' => $statement->id,
            'locator' => $locator,
        ]);
        $excerpt = mb_substr((string) $spec['text_excerpt'], 0, 4000);
        if ($reference->exists) {
            if ($reference->excerpt !== $excerpt) {
                throw new RuntimeException(
                    "Existing statement text reference {$reference->id} differs from source; import aborted."
                );
            }

            return $reference;
        }

        $reference->fill([
            'metric_id' => null,
            'pdf_page' => $page,
            'printed_page' => null,
            'excerpt' => $excerpt,
        ])->save();

        return $reference;
    }

    private function moreConservativeStatus(?string $current, string $incoming): string
    {
        if ($current === null || $current === '' || $current === 'unavailable') {
            return $incoming;
        }
        $rank = ['verified' => 0, 'pending' => 1, 'needs-review' => 2];

        return ($rank[$incoming] ?? 2) > ($rank[$current ?? ''] ?? 0)
            ? $incoming
            : ($current ?? $incoming);
    }

    private function statementKey(
        string $type,
        ?int $year,
        string $scope,
        string $segment,
    ): string {
        return implode('|', [$type, $year ?? 'unknown', $scope, $segment]);
    }

    private function statementName(string $type): string
    {
        return match ($type) {
            'financial_position' => 'Statement of Financial Position',
            'profit_or_loss' => 'Statement of Profit or Loss',
            'comprehensive_income' => 'Statement of Comprehensive Income',
            'profit_or_loss_comprehensive_income' => 'Statement of Profit or Loss and Other Comprehensive Income',
            'cash_flows' => 'Statement of Cash Flows',
            'changes_in_equity' => 'Statement of Changes in Equity',
            default => 'Extracted financial statement',
        };
    }

    private function statementDisplayName(?string $heading, string $type): string
    {
        $heading = trim((string) $heading);
        if ($heading === '' || mb_strlen($heading) > 255) {
            return $this->statementName($type);
        }

        return $heading;
    }
}
