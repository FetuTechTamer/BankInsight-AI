
<?php

use App\Http\Controllers\Api\AnnualReportController;
use App\Http\Controllers\Api\BankController;
use App\Http\Controllers\Api\FinancialDataController;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\AssistantChatController;

Route::prefix('v1')->group(function (): void {
    Route::get('/banks', [BankController::class, 'index']);
    Route::get('/banks/{bank:slug}', [BankController::class, 'show']);

    Route::get('/reports', [AnnualReportController::class, 'index']);
    Route::get('/reports/{report}/pdf', [AnnualReportController::class, 'viewPdf']);
    Route::get('/reports/{report}/pdf/download', [AnnualReportController::class, 'downloadPdf']);
    Route::get('/reports/{report}', [AnnualReportController::class, 'show']);

    Route::get('/financial-years', [FinancialDataController::class, 'years']);
    Route::get('/metrics', [FinancialDataController::class, 'metricBatch']);
    Route::post('/assistant/chat', AssistantChatController::class);

    Route::get('/banks/{bank:slug}/years/{year}/statements/{statementType}', [
        FinancialDataController::class,
        'statements',
    ])->whereNumber('year');

    Route::get('/banks/{bank:slug}/years/{year}/metrics', [
        FinancialDataController::class,
        'metrics',
    ])->whereNumber('year');

    Route::get('/banks/{bank:slug}/years/{year}/metrics/{metricCode}/growth', [
        FinancialDataController::class,
        'growth',
    ])->whereNumber('year');

    Route::get('/banks/{bank:slug}/metrics/comparative', [
        FinancialDataController::class,
        'comparative',
    ]);

    Route::get('/metrics/{metric}/sources', [FinancialDataController::class, 'sources']);
    Route::get('/dashboard/summary', [FinancialDataController::class, 'dashboard']);

    Route::get('/banks/{bank:slug}/years/{year}/indicators', [
        FinancialDataController::class,
        'indicators',
    ])->whereNumber('year');

    Route::get('/verification', [FinancialDataController::class, 'verification']);
});
