<?php

namespace App\Console\Commands;

use App\Models\AnnualReport;
use App\Models\FinancialMetric;
use App\Services\FinancialData\FinancialDataQueryService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class AuditFinancialData extends Command
{
    protected $signature = 'reports:audit-financial-data';

    protected $description = 'Audit financial report coverage and database integrity';

    public function handle(FinancialDataQueryService $queries): int
    {
        $summary = $queries->dashboard();
        $missingMetadata = AnnualReport::query()
            ->where(function ($query): void {
                $query->whereNull('financial_year')
                    ->orWhereNull('financial_year_label')
                    ->orWhereNull('reporting_date');
            })
            ->orderBy('filename')
            ->get(['filename', 'financial_year', 'financial_year_label', 'reporting_date']);

        $this->table(
            ['Metric', 'Count'],
            [
                ['Banks', $summary['banks']],
                ['Annual reports', $summary['annual_reports']],
                ['Financial statements', $summary['financial_statements']],
                ['Financial metrics', $summary['financial_metrics']],
                ['Verified metrics', $summary['verification_status']['verified']],
                ['Pending metrics', $summary['verification_status']['pending']],
                ['Needs-review metrics', $summary['verification_status']['needs-review']],
                ['Orphan metrics', $summary['data_integrity']['orphan_metrics']],
                ['Metrics without source references', $summary['data_integrity']['metrics_without_source_references']],
                ['Duplicate source cells', $summary['data_integrity']['duplicate_source_cells']],
                ['Reports missing source metadata', $summary['data_integrity']['reports_missing_source_metadata']],
            ],
        );

        foreach ($missingMetadata as $report) {
            $fields = [];
            if ($report->financial_year === null) {
                $fields[] = 'financial_year';
            }
            if ($report->financial_year_label === null) {
                $fields[] = 'financial_year_label';
            }
            if ($report->reporting_date === null) {
                $fields[] = 'reporting_date';
            }
            $this->warn("{$report->filename}: missing ".implode(', ', $fields));
        }

        $hasFailures = $summary['data_integrity']['orphan_metrics'] > 0
            || $summary['verification_status']['verified'] !== $summary['financial_metrics']
                && $summary['financial_metrics'] > 0;

        $this->line('Financial verification: '
            .($summary['verification_status']['verified'] === $summary['financial_metrics']
                ? 'READY'
                : 'NOT READY'));

        return $hasFailures ? self::FAILURE : self::SUCCESS;
    }
}
