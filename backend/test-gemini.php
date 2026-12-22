<?php

require __DIR__ . '/vendor/autoload.php';

$app = require_once __DIR__ . '/bootstrap/app.php';
$app->make(\Illuminate\Contracts\Console\Kernel::class)->bootstrap();

$retrieval = app(\App\Services\Rag\DocumentRetrievalService::class);
$gemini = app(\App\Services\Rag\GeminiService::class);

$results = $retrieval->search(
    'total assets and deposits',
    'Awash',
    2023,
    3
);

$evidence = $results->map(fn ($item) => (array) $item)->all();

echo "Retrieved evidence: " . count($evidence) . PHP_EOL;

$answer = $gemini->answer(
    'What does the Awash Bank 2023 annual report say about its total assets and deposits?',
    $evidence
);

echo PHP_EOL . "===== GEMINI ANSWER =====" . PHP_EOL;
echo $answer . PHP_EOL;
