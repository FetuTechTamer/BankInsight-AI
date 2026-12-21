<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\ReportIndexRequest;
use App\Http\Resources\AnnualReportResource;
use App\Models\AnnualReport;
use App\Services\FinancialData\FinancialDataQueryService;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class AnnualReportController extends Controller
{
    public function index(
        ReportIndexRequest $request,
        FinancialDataQueryService $queries,
    ): AnonymousResourceCollection {
        return AnnualReportResource::collection($queries->reports($request->validated()));
    }

    public function show(AnnualReport $report): AnnualReportResource
    {
        $report->load([
            'bank',
            'periods',
            'statements' => fn ($statements) => $statements
                ->with(['period', 'metrics'])
                ->orderBy('pdf_page'),
        ])->loadCount(['extractedTables', 'statements', 'metrics']);

        return new AnnualReportResource($report);
    }
}
