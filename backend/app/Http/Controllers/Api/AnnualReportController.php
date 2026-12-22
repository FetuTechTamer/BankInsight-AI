<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\ReportIndexRequest;
use App\Http\Resources\AnnualReportResource;
use App\Models\AnnualReport;
use App\Services\FinancialData\FinancialDataQueryService;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\ResponseHeaderBag;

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

        $response = new BinaryFileResponse($path);

        $response->headers->set('Content-Type', 'application/pdf');
        $response->headers->set('X-Content-Type-Options', 'nosniff');

        $response->setContentDisposition(
            ResponseHeaderBag::DISPOSITION_INLINE,
            basename($report->filename)
        );

        return $response;
    }

    public function downloadPdf(AnnualReport $report): BinaryFileResponse
    {
        $path = $this->resolvePdfPath($report);

        $response = new BinaryFileResponse($path);

        $response->headers->set('Content-Type', 'application/pdf');
        $response->headers->set('X-Content-Type-Options', 'nosniff');

        $response->setContentDisposition(
            ResponseHeaderBag::DISPOSITION_ATTACHMENT,
            basename($report->filename)
        );

        return $response;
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

        abort_unless(
            $directory !== false,
            404,
            'PDF directory not found.'
        );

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
