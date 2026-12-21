<?php

namespace App\Console\Commands;

use App\Services\FinancialData\FinancialReportImporter;
use Illuminate\Console\Command;
use JsonException;
use RuntimeException;

class ImportFinancialReports extends Command
{
    protected $signature = 'reports:import-financial-data
        {--apply : Persist registry, extracted tables, periods, statements, and metrics}
        {--report= : Limit the operation to one report stem, such as Dashen_2023}';

    protected $description = 'Plan or import the extracted bank financial reports';

    public function handle(FinancialReportImporter $importer): int
    {
        try {
            $reportFilter = $this->option('report');
            if ($this->option('apply')) {
                $result = $importer->import($reportFilter);
                $summary = $result['plan'];
                $writes = $result['writes'];
            } else {
                $summary = $importer->preview($reportFilter);
                $writes = null;
            }
        } catch (JsonException|RuntimeException $exception) {
            $this->error($exception->getMessage());

            return self::FAILURE;
        }

        $this->info($this->option('apply')
            ? 'IMPORT COMMITTED'
            : 'IMPORT PLAN (dry run)');
        $this->line("  Banks: {$summary['banks']}");
        $this->line("  Annual reports: {$summary['reports']}");
        $this->line("  Financial periods: {$summary['periods']}");
        $this->line("  Extracted tables preserved: {$summary['extracted_tables']}");
        $this->line("  Financial statements: {$summary['statements']}");
        $this->line("  Financial metrics: {$summary['metrics']}");
        $this->line("  Metric source references: {$summary['source_references']}");
        $this->line("  Pending metrics: {$summary['pending_metrics']}");
        $this->line("  Metrics requiring review: {$summary['review_metrics']}");

        foreach ($summary['coverage'] as $report => $missingTypes) {
            if ($missingTypes) {
                $this->warn(sprintf(
                    '  %s missing structured statements: %s',
                    $report,
                    implode(', ', $missingTypes),
                ));
            }
        }
        foreach ($summary['missing_metadata'] as $report => $fields) {
            if ($fields) {
                $this->warn(sprintf(
                    '  %s missing JSON metadata: %s',
                    $report,
                    implode(', ', $fields),
                ));
            }
        }

        if ($writes !== null) {
            $this->info(sprintf(
                'Rows inserted: %d banks, %d annual reports, %d periods, %d statements, '
                .'%d metrics, %d source references, %d extracted tables.',
                $writes['banks'],
                $writes['reports'],
                $writes['periods'],
                $writes['statements'],
                $writes['metrics'],
                $writes['source_references'],
                $writes['extracted_tables'],
            ));
            $this->line(sprintf(
                'Existing text-only statement candidates reclassified for review: %d.',
                $writes['statements_reclassified'] ?? 0,
            ));
            $this->line(sprintf(
                'Existing metrics reclassified for review: %d.',
                $writes['metrics_reclassified'] ?? 0,
            ));
            $this->line(sprintf(
                'Existing metrics refreshed from unchanged source cells: %d.',
                $writes['metrics_updated'] ?? 0,
            ));
        } else {
            $this->comment('Dry run only. No database rows were written; pass --apply to import.');
        }

        return self::SUCCESS;
    }
}
