<?php

require __DIR__ . '/vendor/autoload.php';

$app = require_once __DIR__ . '/bootstrap/app.php';
$app->make(\Illuminate\Contracts\Console\Kernel::class)->bootstrap();

$results = app(\App\Services\Rag\DocumentRetrievalService::class)
    ->search('total assets and deposits', 'Awash', 2023, 3);

foreach ($results as $item) {
    echo PHP_EOL . "===== PDF PAGE {$item->pdf_page} =====" . PHP_EOL;
    echo "Review metadata: " . json_encode($item->metadata) . PHP_EOL;
    echo $item->content . PHP_EOL;
}
