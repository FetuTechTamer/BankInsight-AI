<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\ComparativeMetricRequest;
use App\Http\Requests\FinancialMetricBatchRequest;
use App\Http\Requests\FinancialMetricIndexRequest;
use App\Http\Requests\FinancialYearRequest;
use App\Http\Requests\VerificationIndexRequest;
use App\Http\Resources\FinancialMetricResource;
use App\Http\Resources\FinancialStatementResource;
use App\Http\Resources\SourceReferenceResource;
use App\Models\Bank;
use App\Models\FinancialMetric;
use App\Services\FinancialData\FinancialDataQueryService;
use App\Services\FinancialData\FinancialRatioService;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;

class FinancialDataController extends Controller
{
    public function years(
        FinancialYearRequest $request,
        FinancialDataQueryService $queries,
    ): JsonResponse {
        return response()->json([
            'data' => $queries->years($request->validated('bank_id')),
        ]);
    }

    public function statements(
        Bank $bank,
        int $year,
        string $statementType,
        FinancialDataQueryService $queries,
    ) {
        $this->validateYear($year);
        Validator::make(
            ['statement_type' => $statementType],
            ['statement_type' => ['required', Rule::in([
                'financial_position',
                'profit_or_loss',
                'comprehensive_income',
                'profit_or_loss_comprehensive_income',
                'cash_flows',
                'changes_in_equity',
                'notes',
            ])]],
        )->validate();

        return FinancialStatementResource::collection(
            $queries->statements($bank, $year, $statementType),
        );
    }

    public function metrics(
        Bank $bank,
        int $year,
        FinancialMetricIndexRequest $request,
        FinancialDataQueryService $queries,
    ) {
        $this->validateYear($year);

        return FinancialMetricResource::collection(
            $queries->metrics($bank, $year, $request->validated()),
        );
    }

    public function metricBatch(
        FinancialMetricBatchRequest $request,
        FinancialDataQueryService $queries,
    ) {
        return FinancialMetricResource::collection(
            $queries->metricBatch($request->validated()),
        );
    }

    public function comparative(
        Bank $bank,
        ComparativeMetricRequest $request,
        FinancialDataQueryService $queries,
    ) {
        return FinancialMetricResource::collection(
            $queries->comparative($bank, $request->validated()),
        );
    }

    public function growth(
        Bank $bank,
        int $year,
        string $metricCode,
        FinancialRatioService $ratios,
    ): JsonResponse {
        $this->validateYear($year);
        Validator::make(
            ['metric_code' => $metricCode],
            ['metric_code' => ['required', 'string', 'max:100']],
        )->validate();

        return response()->json([
            'data' => $ratios->yearOverYearGrowth($bank, $year, $metricCode),
        ]);
    }

    public function sources(int $metric, FinancialDataQueryService $queries)
    {
        FinancialMetric::query()->findOrFail($metric);

        return SourceReferenceResource::collection($queries->sourceReferences($metric));
    }

    public function dashboard(FinancialDataQueryService $queries): JsonResponse
    {
        return response()->json(['data' => $queries->dashboard()]);
    }

    public function indicators(
        Bank $bank,
        int $year,
        FinancialRatioService $ratios,
    ): JsonResponse {
        $this->validateYear($year);

        return response()->json(['data' => $ratios->indicators($bank, $year)]);
    }

    public function verification(
        VerificationIndexRequest $request,
        FinancialDataQueryService $queries,
    ): JsonResponse {
        $result = $queries->verification($request->validated());
        $metrics = FinancialMetricResource::collection($result['metrics']);

        return response()->json([
            'data' => $metrics->response()->getData(true)['data'],
            'meta' => [
                'counts' => $result['counts'],
                'pagination' => $metrics->response()->getData(true)['meta'] ?? null,
            ],
        ]);
    }

    private function validateYear(int $year): void
    {
        Validator::make(
            ['year' => $year],
            ['year' => ['required', 'integer', 'between:2022,2025']],
        )->validate();
    }
}
