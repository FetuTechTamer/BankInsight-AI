<?php

namespace App\Services\FinancialData;

use App\Models\Bank;
use App\Models\FinancialMetric;
use Illuminate\Database\Eloquent\Builder;

class FinancialRatioService
{
    public function indicators(Bank $bank, int $year): array
    {
        return [
            'bank' => ['id' => $bank->id, 'slug' => $bank->slug, 'name' => $bank->name],
            'year' => $year,
            'indicators' => [
                $this->returnOnAssets($bank, $year),
                $this->returnOnEquity($bank, $year),
                $this->netInterestMargin($bank, $year),
                $this->ratio($bank, $year, 'capital_adequacy_ratio', 'Capital Adequacy Ratio', 'total_capital', 'risk_weighted_assets'),
                $this->ratio($bank, $year, 'non_performing_loan_ratio', 'Non-Performing Loan Ratio', 'non_performing_loans', 'gross_loans'),
                $this->ratio($bank, $year, 'liquidity_ratio', 'Liquidity Ratio', 'liquid_assets', 'total_deposits'),
                $this->ratio($bank, $year, 'efficiency_ratio', 'Efficiency Ratio', 'operating_expenses', 'operating_income'),
            ],
        ];
    }

    public function yearOverYearGrowth(Bank $bank, int $year, string $metricCode): array
    {
        $current = $this->metric($bank, $year, $metricCode);
        $previous = $this->metric($bank, $year - 1, $metricCode);

        return $this->calculate(
            'year_over_year_growth',
            'Year-over-year growth',
            $current,
            $previous,
            static fn (float $currentValue, float $previousValue): ?float => $previousValue == 0.0
                ? null
                : (($currentValue - $previousValue) / abs($previousValue)) * 100,
            '%',
            $year,
            'growth',
        );
    }

    private function returnOnAssets(Bank $bank, int $year): array
    {
        return $this->averageBalanceRatio(
            $bank,
            $year,
            'return_on_assets',
            'Return on Assets',
            'profit_after_tax',
            'total_assets',
        );
    }

    private function returnOnEquity(Bank $bank, int $year): array
    {
        return $this->averageBalanceRatio(
            $bank,
            $year,
            'return_on_equity',
            'Return on Equity',
            'profit_after_tax',
            'total_equity',
        );
    }

    private function netInterestMargin(Bank $bank, int $year): array
    {
        $income = $this->metric($bank, $year, 'net_interest_income');
        $currentAssets = $this->metric($bank, $year, 'interest_earning_assets');
        $previousAssets = $this->metric($bank, $year - 1, 'interest_earning_assets');

        if ($currentAssets === null || $previousAssets === null) {
            return $this->unavailable(
                'net_interest_margin',
                'Net Interest Margin',
                'Interest-earning asset balances for the current and prior year are required.',
                $year,
            );
        }

        $averageAssets = ($this->number($currentAssets) + $this->number($previousAssets)) / 2;

        return $this->calculate(
            'net_interest_margin',
            'Net Interest Margin',
            $income,
            $currentAssets,
            static fn (float $incomeValue, float $unused): ?float => $averageAssets == 0.0
                ? null
                : ($incomeValue / $averageAssets) * 100,
            '%',
            $year,
            'average_interest_earning_assets',
            [$previousAssets],
        );
    }

    private function averageBalanceRatio(
        Bank $bank,
        int $year,
        string $code,
        string $name,
        string $numeratorCode,
        string $balanceCode,
    ): array {
        $numerator = $this->metric($bank, $year, $numeratorCode);
        $currentBalance = $this->metric($bank, $year, $balanceCode);
        $previousBalance = $this->metric($bank, $year - 1, $balanceCode);

        if ($currentBalance === null || $previousBalance === null) {
            return $this->unavailable(
                $code,
                $name,
                'Current and prior-year balance figures are required to calculate the average balance.',
                $year,
            );
        }

        $averageBalance = ($this->number($currentBalance) + $this->number($previousBalance)) / 2;

        return $this->calculate(
            $code,
            $name,
            $numerator,
            $currentBalance,
            static fn (float $numeratorValue): ?float => $averageBalance == 0.0
                ? null
                : ($numeratorValue / $averageBalance) * 100,
            '%',
            $year,
            'average_'.$balanceCode,
            [$previousBalance],
        );
    }

    private function ratio(
        Bank $bank,
        int $year,
        string $code,
        string $name,
        string $numeratorCode,
        string $denominatorCode,
    ): array {
        return $this->calculate(
            $code,
            $name,
            $this->metric($bank, $year, $numeratorCode),
            $this->metric($bank, $year, $denominatorCode),
            static fn (float $numerator, float $denominator): ?float => $denominator == 0.0
                ? null
                : ($numerator / $denominator) * 100,
            '%',
            $year,
            $denominatorCode,
        );
    }

    /**
     * @param  callable(float, float): ?float  $formula
     * @param  list<FinancialMetric>  $additionalInputs
     */
    private function calculate(
        string $code,
        string $name,
        ?FinancialMetric $numerator,
        ?FinancialMetric $denominator,
        callable $formula,
        string $unit,
        int $year,
        string $denominatorLabel,
        array $additionalInputs = [],
    ): array {
        $inputs = array_values(array_filter([$numerator, $denominator, ...$additionalInputs]));
        if ($numerator === null || $denominator === null) {
            return $this->unavailable(
                $code,
                $name,
                'One or more required financial metric inputs are missing, ambiguous, or not normalized.',
                $year,
                $inputs,
            );
        }
        $currencies = array_unique(array_map(
            static fn (FinancialMetric $metric): ?string => $metric->currency,
            $inputs,
        ));
        if (count($currencies) !== 1 || $currencies[0] === null) {
            return $this->unavailable(
                $code,
                $name,
                'The input currencies are missing or do not match.',
                $year,
                $inputs,
            );
        }

        $result = $formula($this->number($numerator), $this->number($denominator));
        if ($result === null) {
            return $this->unavailable(
                $code,
                $name,
                'The denominator is zero or the calculation is undefined.',
                $year,
                $inputs,
            );
        }

        return [
            'code' => $code,
            'name' => $name,
            'value' => round($result, 6),
            'unit' => $unit,
            'year' => $year,
            'formula' => "{$numerator->metric_code} / {$denominatorLabel}",
            'verification_status' => $this->inputStatus($inputs),
            'source_metric_ids' => array_map(static fn (FinancialMetric $metric): int => $metric->id, $inputs),
            'reason' => null,
        ];
    }

    private function unavailable(
        string $code,
        string $name,
        string $reason,
        int $year,
        array $inputs = [],
    ): array {
        return [
            'code' => $code,
            'name' => $name,
            'value' => null,
            'unit' => '%',
            'year' => $year,
            'verification_status' => 'needs-review',
            'source_metric_ids' => array_map(static fn (FinancialMetric $metric): int => $metric->id, $inputs),
            'reason' => $reason,
        ];
    }

    private function metric(Bank $bank, int $year, string $code): ?FinancialMetric
    {
        if ($year < 2022 || $year > 2025) {
            return null;
        }

        $metrics = FinancialMetric::query()
            ->with(['period', 'report'])
            ->where('bank_id', $bank->id)
            ->where('metric_code', $code)
            ->where('statement_scope', 'consolidated')
            ->where('value_kind', 'reported')
            ->whereNotNull('normalized_value')
            ->whereHas('period', fn (Builder $period) => $period->where('financial_year', $year))
            ->get();
        $currentReportMetrics = $metrics->filter(
            static fn (FinancialMetric $metric): bool => $metric->report?->filename_year === $year,
        );
        $candidates = $currentReportMetrics->isNotEmpty() ? $currentReportMetrics : $metrics;

        return $candidates->count() === 1 ? $candidates->first() : null;
    }

    private function number(FinancialMetric $metric): float
    {
        return (float) $metric->normalized_value;
    }

    /**
     * @param  list<FinancialMetric>  $metrics
     */
    private function inputStatus(array $metrics): string
    {
        foreach ($metrics as $metric) {
            if ($metric->verification_status === 'needs-review') {
                return 'needs-review';
            }
        }
        foreach ($metrics as $metric) {
            if ($metric->verification_status !== 'verified') {
                return 'pending';
            }
        }

        return 'verified';
    }
}
