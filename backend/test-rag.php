<?php

require __DIR__ . '/vendor/autoload.php';

$app = require_once __DIR__ . '/bootstrap/app.php';
$app->make(\Illuminate\Contracts\Console\Kernel::class)->bootstrap();

$results = app(\App\Services\Rag\DocumentRetrievalService::class)
    ->search('total assets and deposits', 'Awash', 2023);

$output = $results->take(3)->map(fn ($item) => [
    'bank' => $item->bank_name,
    'report' => $item->filename,
    'page' => $item->pdf_page,
    'relevance' => $item->relevance,
    'content' => substr($item->content, 0, 250),
]);

echo json_encode($output, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE) . PHP_EOL;
