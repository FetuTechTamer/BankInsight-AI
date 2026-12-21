<?php

namespace App\Services\FinancialData;

use App\Models\AnnualReport;
use App\Models\Bank;
use App\Models\FinancialMetric;
use App\Models\FinancialPeriod;
use App\Models\FinancialStatement;
use App\Models\SourceReference;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class FinancialDataQueryService
{
    public function reports(array $filters): LengthAwarePaginator
    {
        $query = AnnualReport::query()->with('bank')->withCount([
            'periods',
            'statements',
            'metrics',
            'extractedTables',
        ]);
        if (isset($filters['bank_id'])) {
            $query->where('bank_id', $filters['bank_id']);
        }
        if (isset($filters['filename_year'])) {
            $query->where('filename_year', $filters['filename_year']);
        }
        if (isset($filters['financial_year'])) {
            $query->whereHas('periods', fn (Builder $periods) => $periods
                ->where('financial_year', $filters['financial_year']));
        }
        if (isset($filters['status'])) {
            $query->where('status', $filters['status']);
        }
        if (isset($filters['verification_status'])) {
            $query->where('verification_status', $filters['verification_status']);
        }

        return $query->orderBy('bank_id')->orderBy('filename_year')
            ->paginate($filters['per_page'] ?? 20)
            ->withQueryString();
    }

    public function statements(Bank $bank, int $year, string $type): Collection
    {
        return FinancialStatement::query()
            ->with(['period', 'report', 'metrics.period', 'metrics.sourceReferences'])
            ->where('bank_id', $bank->id)
            ->where('statement_type', $type)
            ->where(function (Builder $query) use ($year): void {
                $query->whereHas('period', fn (Builder $period) => $period
                    ->where('financial_year', $year))
                    ->orWhereHas('report', fn (Builder $report) => $report
                        ->where('filename_year', $year));
            })
            ->orderBy('pdf_page')
            ->get();
    }

    public function metrics(Bank $bank, int $year, array $filters): LengthAwarePaginator
    {
        $query = FinancialMetric::query()
            ->with(['period', 'statement', 'sourceReferences'])
            ->where('bank_id', $bank->id)
            ->where(function (Builder $query) use ($year): void {
                $query->whereHas('period', fn (Builder $period) => $period
                    ->where('financial_year', $year))
                    ->orWhere(function (Builder $fallback) use ($year): void {
                        $fallback->whereHas('period', fn (Builder $period) => $period
                            ->whereNull('financial_year'))
                            ->whereHas('report', fn (Builder $report) => $report
                                ->where('filename_year', $year));
                    });
            });
        if (isset($filters['code'])) {
            $query->where('metric_code', $filters['code']);
        }
        if (isset($filters['statement_type'])) {
            $query->where('statement_type', $filters['statement_type']);
        }
        if (isset($filters['scope'])) {
            $query->where('statement_scope', $filters['scope']);
        }
        if (isset($filters['verification_status'])) {
            $query->where('verification_status', $filters['verification_status']);
        }

        return $query->orderBy('statement_type')
            ->orderBy('pdf_page')
            ->orderBy('row_index')
            ->paginate($filters['per_page'] ?? 50)
            ->withQueryString();
    }

    public function metricBatch(array $filters): LengthAwarePaginator
    {
        $query = FinancialMetric::query()
            ->with(['bank', 'period', 'report', 'sourceReferences'])
            ->whereIn('metric_code', $filters['codes']);

        if (isset($filters['bank_slugs'])) {
            $query->whereHas('bank', fn (Builder $banks) => $banks
                ->whereIn('slug', $filters['bank_slugs']));
        }
        if (isset($filters['filename_years'])) {
            $query->whereHas('report', fn (Builder $reports) => $reports
                ->whereIn('filename_year', $filters['filename_years']));
        }

        return $query->orderBy('bank_id')
            ->orderBy('report_id')
            ->orderBy('statement_type')
            ->orderBy('pdf_page')
            ->orderBy('row_index')
            ->paginate($filters['per_page'] ?? 250)
            ->withQueryString();
    }

    public function comparative(Bank $bank, array $filters): Collection
    {
        $metrics = FinancialMetric::query()
            ->with(['period', 'statement', 'report'])
            ->where('bank_id', $bank->id)
            ->where('metric_code', $filters['metric_code'])
            ->whereHas('period', fn (Builder $period) => $period
                ->whereBetween('financial_year', [$filters['from_year'], $filters['to_year']]))
            ->when(
                isset($filters['scope']),
                fn (Builder $query) => $query->where('statement_scope', $filters['scope']),
            )
            ->orderBy('period_id')
            ->orderBy('report_id')
            ->get();
        $selected = $metrics->groupBy(static fn (FinancialMetric $metric): string => sprintf(
            '%s:%s',
            $metric->period?->financial_year ?? 'unknown',
            $metric->statement_scope,
        ))->flatMap(static function (Collection $group): Collection {
            $currentYearMetrics = $group->filter(
                static fn (FinancialMetric $metric): bool => ! $metric->is_comparative
                    && $metric->report?->filename_year === $metric->period?->financial_year,
            );

            return $currentYearMetrics->isNotEmpty() ? $currentYearMetrics : $group;
        });

        return $selected->values();
    }

    public function years(?int $bankId): array
    {
        $periodYears = FinancialPeriod::query()
            ->whereNotNull('financial_year')
            ->when($bankId !== null, fn (Builder $query) => $query->where('bank_id', $bankId))
            ->distinct()
            ->orderBy('financial_year')
            ->pluck('financial_year')
            ->map(static fn ($year): int => (int) $year)
            ->all();
        $reportYears = AnnualReport::query()
            ->when($bankId !== null, fn (Builder $query) => $query->where('bank_id', $bankId))
            ->distinct()
            ->orderBy('filename_year')
            ->pluck('filename_year')
            ->map(static fn ($year): int => (int) $year)
            ->all();

        return [
            'financial_years' => $periodYears,
            'report_years' => $reportYears,
        ];
    }

    public function sourceReferences(int $metricId): Collection
    {
        return SourceReference::query()
            ->where('metric_id', $metricId)
            ->orderBy('pdf_page')
            ->get();
    }

    public function dashboard(): array
    {
        $statuses = FinancialMetric::query()
            ->select('verification_status', DB::raw('COUNT(*) AS total'))
            ->groupBy('verification_status')
            ->pluck('total', 'verification_status')
            ->map(static fn ($count): int => (int) $count)
            ->all();

        $orphanMetrics = FinancialMetric::query()
            ->leftJoin('annual_reports', 'annual_reports.id', '=', 'financial_metrics.report_id')
            ->whereNull('annual_reports.id')
            ->count();
        $metricsWithoutReferences = FinancialMetric::query()
            ->whereDoesntHave('sourceReferences')
            ->count();
        $reportsMissingMetadata = AnnualReport::query()
            ->where(function (Builder $reports): void {
                $reports->whereNull('financial_year')
                    ->orWhereNull('financial_year_label')
                    ->orWhereNull('reporting_date');
            })
            ->count();
        $duplicateSourceCells = DB::table('financial_metrics')
            ->select('statement_id', 'source_table_id', 'row_index', 'column_index')
            ->whereNotNull('statement_id')
            ->whereNotNull('source_table_id')
            ->whereNotNull('row_index')
            ->whereNotNull('column_index')
            ->groupBy('statement_id', 'source_table_id', 'row_index', 'column_index')
            ->havingRaw('COUNT(*) > 1')
            ->count();

        return [
            'banks' => Bank::query()->count(),
            'annual_reports' => AnnualReport::query()->count(),
            'financial_statements' => FinancialStatement::query()->count(),
            'financial_metrics' => FinancialMetric::query()->count(),
            'verification_status' => [
                'verified' => $statuses['verified'] ?? 0,
                'pending' => $statuses['pending'] ?? 0,
                'needs-review' => $statuses['needs-review'] ?? 0,
                'unavailable' => $statuses['unavailable'] ?? 0,
            ],
            'data_integrity' => [
                'orphan_metrics' => $orphanMetrics,
                'metrics_without_source_references' => $metricsWithoutReferences,
                'reports_missing_source_metadata' => $reportsMissingMetadata,
                'duplicate_source_cells' => $duplicateSourceCells,
            ],
        ];
    }

    public function verification(array $filters): array
    {
        $query = FinancialMetric::query()
            ->with(['bank', 'report', 'period'])
            ->when(isset($filters['bank_id']), fn (Builder $metrics) => $metrics
                ->where('bank_id', $filters['bank_id']))
            ->when(isset($filters['status']), fn (Builder $metrics) => $metrics
                ->where('verification_status', $filters['status']));
        $groups = (clone $query)->select('verification_status')
            ->selectRaw('COUNT(*) AS total')
            ->groupBy('verification_status')
            ->pluck('total', 'verification_status')
            ->map(static fn ($count): int => (int) $count)
            ->all();

        return [
            'counts' => $groups,
            'metrics' => $query->orderBy('verification_status')
                ->orderBy('bank_id')
                ->orderBy('pdf_page')
                ->paginate($filters['per_page'] ?? 50)
                ->withQueryString(),
        ];
    }
}
