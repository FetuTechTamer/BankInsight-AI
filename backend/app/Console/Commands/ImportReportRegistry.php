<?php

namespace App\Console\Commands;

use App\Models\AnnualReport;
use App\Models\Bank;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use JsonException;
use RuntimeException;

class ImportReportRegistry extends Command
{
    protected $signature = 'reports:import-registry
        {--apply : Persist the bank and annual-report registry records}';

    protected $description = 'Plan or import the bank and annual-report registry';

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

    public function handle(): int
    {
        try {
            $manifest = $this->loadManifest();
        } catch (JsonException|RuntimeException $exception) {
            $this->error($exception->getMessage());

            return self::FAILURE;
        }

        if ($this->option('apply')) {
            $result = DB::transaction(function () use ($manifest): array {
                $plan = $this->buildPlan($manifest);
                if ($plan['conflicts']) {
                    return ['plan' => $plan, 'applied' => false];
                }

                $counts = $this->applyPlan($plan);

                return [
                    'plan' => $plan,
                    'applied' => true,
                    'counts' => $counts,
                ];
            });

            $this->renderPlan($result['plan'], true);
            if (!$result['applied']) {
                $this->error('Import aborted; conflicts were found and no records were changed.');

                return self::FAILURE;
            }

            $this->info(sprintf(
                'Committed: %d banks inserted, %d banks updated, %d reports inserted, '
                .'%d reports updated.',
                $result['counts']['banks_inserted'],
                $result['counts']['banks_updated'],
                $result['counts']['reports_inserted'],
                $result['counts']['reports_updated'],
            ));

            return self::SUCCESS;
        }

        $plan = $this->buildPlan($manifest);
        $this->renderPlan($plan, false);
        $this->comment('Dry run only. No database rows were written. Use --apply to commit.');

        return $plan['conflicts'] ? self::FAILURE : self::SUCCESS;
    }

    /**
     * @return list<array{
     *     bank_key: string,
     *     bank: array{name: string, initials: string, slug: string, color: string},
     *     filename: string,
     *     filename_year: int,
     *     page_count: int,
     *     file_path: string,
     *     financial_year: ?int,
     *     financial_year_label: ?string,
     *     reporting_date: ?string,
     *     missing_metadata: list<string>
     * }>
     */
    private function loadManifest(): array
    {
        $projectRoot = dirname(base_path());
        $processedDirectory = $projectRoot.DIRECTORY_SEPARATOR.'data'
            .DIRECTORY_SEPARATOR.'processed';
        $sourceDirectory = $projectRoot.DIRECTORY_SEPARATOR.'data'
            .DIRECTORY_SEPARATOR.'source-reports';
        $manifest = [];

        foreach (self::BANKS as $bankKey => $bank) {
            foreach ([2023, 2024, 2025] as $year) {
                $stem = "{$bankKey}_{$year}";
                $jsonPath = $processedDirectory.DIRECTORY_SEPARATOR.$stem.'.json';
                if (!is_file($jsonPath)) {
                    throw new RuntimeException("Missing processed report: {$jsonPath}");
                }

                $contents = file_get_contents($jsonPath);
                if ($contents === false) {
                    throw new RuntimeException("Unable to read processed report: {$jsonPath}");
                }

                $metadata = json_decode($contents, true, 512, JSON_THROW_ON_ERROR);
                if (!is_array($metadata)) {
                    throw new RuntimeException("Processed report is not a JSON object: {$jsonPath}");
                }
                if (($metadata['bank_name'] ?? null) !== $bank['name']) {
                    throw new RuntimeException("Bank name mismatch in {$jsonPath}");
                }
                if (($metadata['report_year'] ?? null) !== $year) {
                    throw new RuntimeException("Report year mismatch in {$jsonPath}");
                }

                $sourceFile = $metadata['source_file'] ?? null;
                $expectedSourceFile = "{$stem}.pdf";
                if (!is_string($sourceFile)
                    || basename($sourceFile) !== $sourceFile
                    || $sourceFile !== $expectedSourceFile) {
                    throw new RuntimeException(
                        "Invalid source_file in {$jsonPath}; expected {$expectedSourceFile}"
                    );
                }

                $sourcePath = $sourceDirectory.DIRECTORY_SEPARATOR.$sourceFile;
                if (!is_file($sourcePath)) {
                    throw new RuntimeException("Source PDF does not exist: {$sourcePath}");
                }

                $pages = $metadata['pages'] ?? null;
                $pageCount = $metadata['page_count'] ?? null;
                if (!is_int($pageCount)
                    || $pageCount < 1
                    || !is_array($pages)
                    || count($pages) !== $pageCount) {
                    throw new RuntimeException(
                        "Invalid page_count/pages metadata in {$jsonPath}"
                    );
                }

                $missingMetadata = [];
                foreach (['financial_year', 'financial_year_label', 'reporting_date'] as $field) {
                    if (!array_key_exists($field, $metadata) || $metadata[$field] === null) {
                        $missingMetadata[] = $field;
                    }
                }

                $financialYear = $metadata['financial_year'] ?? null;
                if ($financialYear !== null
                    && (!is_int($financialYear) || !in_array($financialYear, [2023, 2024, 2025], true))) {
                    throw new RuntimeException("Invalid financial_year metadata in {$jsonPath}");
                }
                $financialYearLabel = $metadata['financial_year_label'] ?? null;
                if ($financialYearLabel !== null && !is_string($financialYearLabel)) {
                    throw new RuntimeException("Invalid financial_year_label metadata in {$jsonPath}");
                }
                $reportingDate = $metadata['reporting_date'] ?? null;
                if ($reportingDate !== null && !is_string($reportingDate)) {
                    throw new RuntimeException("Invalid reporting_date metadata in {$jsonPath}");
                }

                $manifest[] = [
                    'bank_key' => $bankKey,
                    'bank' => $bank,
                    'filename' => $sourceFile,
                    'filename_year' => $year,
                    'page_count' => $pageCount,
                    'file_path' => 'data/source-reports/'.$sourceFile,
                    'financial_year' => $financialYear,
                    'financial_year_label' => $financialYearLabel,
                    'reporting_date' => $reportingDate,
                    'missing_metadata' => $missingMetadata,
                ];
            }
        }

        return $manifest;
    }

    /**
     * @param list<array<string, mixed>> $manifest
     * @return array{
     *     banks: list<array<string, mixed>>,
     *     reports: list<array<string, mixed>>,
     *     conflicts: list<string>
     * }
     */
    private function buildPlan(array $manifest): array
    {
        $plan = ['banks' => [], 'reports' => [], 'conflicts' => []];
        $bankIds = [];

        foreach (self::BANKS as $bankKey => $attributes) {
            $matches = Bank::query()
                ->where(function ($query) use ($attributes): void {
                    $query->where('slug', $attributes['slug'])
                        ->orWhere('name', $attributes['name'])
                        ->orWhere('initials', $attributes['initials']);
                })
                ->get();

            if ($matches->count() > 1) {
                $plan['conflicts'][] = "Multiple existing bank rows match {$attributes['name']}.";
                continue;
            }

            $existing = $matches->first();
            if ($existing === null) {
                $plan['banks'][] = [
                    'action' => 'insert',
                    'bank_key' => $bankKey,
                    'attributes' => $attributes,
                ];
                $bankIds[$bankKey] = null;
                continue;
            }

            $updates = [];
            foreach (['name', 'initials', 'slug'] as $identityField) {
                $current = $existing->{$identityField};
                if ($current === null || $current === '') {
                    $updates[$identityField] = $attributes[$identityField];
                } elseif ($current !== $attributes[$identityField]) {
                    $plan['conflicts'][] = sprintf(
                        'Existing bank %s has conflicting %s; it will not be overwritten.',
                        $existing->id,
                        $identityField,
                    );
                }
            }

            if ($existing->color === null || $existing->color === '') {
                $updates['color'] = $attributes['color'];
            }
            $plan['banks'][] = [
                'action' => $updates ? 'update' : 'keep',
                'bank_key' => $bankKey,
                'id' => $existing->id,
                'updates' => $updates,
                'attributes' => $attributes,
            ];
            $bankIds[$bankKey] = $existing->id;
        }

        foreach ($manifest as $report) {
            $bankId = $bankIds[$report['bank_key']] ?? null;
            $reportData = [
                'filename' => $report['filename'],
                'filename_year' => $report['filename_year'],
                'page_count' => $report['page_count'],
                'file_path' => $report['file_path'],
                'financial_year' => $report['financial_year'],
                'financial_year_label' => $report['financial_year_label'],
                'reporting_date' => $report['reporting_date'],
                'status' => 'needs-review',
                'verification_status' => 'pending',
            ];

            $existing = $bankId === null
                ? null
                : AnnualReport::query()
                    ->where('bank_id', $bankId)
                    ->where('filename_year', $report['filename_year'])
                    ->first();

            if ($existing === null) {
                $plan['reports'][] = [
                    'action' => 'insert',
                    'bank_key' => $report['bank_key'],
                    'bank_name' => $report['bank']['name'],
                    'data' => $reportData,
                    'missing_metadata' => $report['missing_metadata'],
                ];
                continue;
            }

            $updates = [];
            foreach (['filename', 'page_count', 'file_path'] as $field) {
                $current = $existing->{$field};
                if ($current === null || $current === '') {
                    $updates[$field] = $reportData[$field];
                } elseif ((string) $current !== (string) $reportData[$field]) {
                    $plan['conflicts'][] = sprintf(
                        'Existing report %s has conflicting %s; it will not be overwritten.',
                        $existing->id,
                        $field,
                    );
                }
            }

            $plan['reports'][] = [
                'action' => $updates ? 'update' : 'keep',
                'id' => $existing->id,
                'bank_key' => $report['bank_key'],
                'bank_name' => $report['bank']['name'],
                'filename' => $report['filename'],
                'filename_year' => $report['filename_year'],
                'page_count' => $report['page_count'],
                'file_path' => $report['file_path'],
                'updates' => $updates,
                'missing_metadata' => $report['missing_metadata'],
            ];
        }

        return $plan;
    }

    /**
     * @param array<string, mixed> $plan
     * @return array{
     *     banks_inserted: int,
     *     banks_updated: int,
     *     reports_inserted: int,
     *     reports_updated: int
     * }
     */
    private function applyPlan(array $plan): array
    {
        $counts = [
            'banks_inserted' => 0,
            'banks_updated' => 0,
            'reports_inserted' => 0,
            'reports_updated' => 0,
        ];
        $bankIds = [];

        foreach ($plan['banks'] as $bankPlan) {
            if ($bankPlan['action'] === 'insert') {
                $bank = Bank::query()->create($bankPlan['attributes']);
                $counts['banks_inserted']++;
            } else {
                $bank = Bank::query()->findOrFail($bankPlan['id']);
                if ($bankPlan['action'] === 'update') {
                    $bank->fill($bankPlan['updates'])->save();
                    $counts['banks_updated']++;
                }
            }

            $bankIds[$bankPlan['bank_key']] = $bank->id;
        }

        foreach ($plan['reports'] as $reportPlan) {
            if ($reportPlan['action'] === 'insert') {
                AnnualReport::query()->create([
                    ...$reportPlan['data'],
                    'bank_id' => $bankIds[$reportPlan['bank_key']],
                ]);
                $counts['reports_inserted']++;
                continue;
            }

            if ($reportPlan['action'] === 'update') {
                AnnualReport::query()
                    ->findOrFail($reportPlan['id'])
                    ->fill($reportPlan['updates'])
                    ->save();
                $counts['reports_updated']++;
            }
        }

        return $counts;
    }

    /**
     * @param array<string, mixed> $plan
     */
    private function renderPlan(array $plan, bool $applying): void
    {
        $this->info($applying ? 'IMPORT PLAN (transactional apply)' : 'IMPORT PLAN (dry run)');

        foreach ($plan['banks'] as $bank) {
            $identity = $bank['attributes'];
            $suffix = $bank['action'] === 'update'
                ? ' fill missing fields: '.json_encode($bank['updates'])
                : '';
            $this->line(sprintf(
                '  %s bank %s (%s)%s',
                strtoupper($bank['action']),
                $identity['name'],
                $identity['slug'],
                $suffix,
            ));
        }

        foreach ($plan['reports'] as $report) {
            if ($report['action'] === 'insert') {
                $this->line(sprintf(
                    '  INSERT report %s, year %d, %d pages, PDF path %s, bank %s; '
                    .'status=needs-review, verification_status=pending',
                    $report['data']['filename'],
                    $report['data']['filename_year'],
                    $report['data']['page_count'],
                    $report['data']['file_path'],
                    $report['bank_name'],
                ));
            } elseif ($report['action'] === 'update') {
                $this->line(sprintf(
                    '  UPDATE report id=%d; fill missing fields: %s',
                    $report['id'],
                    json_encode($report['updates']),
                ));
            } else {
                $this->line(sprintf(
                    '  KEEP existing report id=%d, %s %d (no fields overwritten)',
                    $report['id'],
                    $report['filename'],
                    $report['filename_year'],
                ));
            }

            if ($report['missing_metadata']) {
                $reportYear = $report['filename_year'] ?? $report['data']['filename_year'];
                $this->warn(sprintf(
                    '    Missing in JSON %s_%d: %s; stored as null, not inferred.',
                    $report['bank_key'],
                    $reportYear,
                    implode(', ', $report['missing_metadata']),
                ));
            }
        }

        if ($plan['conflicts']) {
            $this->error('Conflicts (no conflicting record will be overwritten):');
            foreach ($plan['conflicts'] as $conflict) {
                $this->line('  - '.$conflict);
            }
        }
    }
}
