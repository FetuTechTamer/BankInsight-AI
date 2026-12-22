<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\ReportIndexRequest;
use App\Http\Resources\AnnualReportResource;
use App\Models\AnnualReport;
use App\Services\FinancialData\FinancialDataQueryService;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class AnnualReportController extends Controller
{
    public function index(
        ReportIndexRequest $request,
        FinancialDataQueryService $queries
    ): AnonymousResourceCollection {
        return AnnualReportResource::collection(
            $queries->reports($request->validated())
        );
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

    public function viewPdf(AnnualReport $report): BinaryFileResponse
    {
        $path = $this->resolvePdfPath($report);

        return response()->file($path, [
            'Content-Type' => 'application/pdf',
        ]);
    }

    public function downloadPdf(AnnualReport $report): BinaryFileResponse
    {
        return response()->download(
            $this->resolvePdfPath($report),
            basename($report->filename),
            ['Content-Type' => 'application/pdf']
        );
    }

    private function resolvePdfPath(AnnualReport $report): string
    {
        $filename = $report->filename;

        abort_unless(
            is_string($filename)
                && basename($filename) === $filename
                && preg_match('/\A[A-Za-z0-9_-]+\.pdf\z/i', $filename),
            404,
            'PDF file not found.'
        );

        $directory = realpath(base_path('../data/source-reports'));

        abort_unless($directory !== false, 404, 'PDF directory not found.');

        $path = realpath($directory . DIRECTORY_SEPARATOR . $filename);

        abort_unless(
            $path !== false
                && str_starts_with($path, $directory . DIRECTORY_SEPARATOR)
                && is_file($path),
            404,
            'PDF file not found.'
        );

        return $path;
    }
}
