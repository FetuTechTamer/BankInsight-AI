<?php

namespace App\Services\Rag;

use Illuminate\Support\Facades\Http;
use RuntimeException;

class GeminiService
{
    public function answer(string $question, array $evidence): string
    {
        $apiKey = config('services.gemini.api_key');
        $model = config('services.gemini.model');
        $baseUrl = rtrim(config('services.gemini.base_url'), '/');

        if (empty($apiKey)) {
            throw new RuntimeException('Gemini API key is not configured.');
        }

        if (empty($evidence)) {
            return 'I could not find sufficient supporting information in the available annual reports to answer this question reliably.';
        }

        $context = collect($evidence)->map(function ($item, $index) {
            $metadata = $item['metadata'] ?? [];

            if (is_string($metadata)) {
                $metadata = json_decode($metadata, true) ?? [];
            }

            $reviewRequired = filter_var(
                $metadata['report_review_required'] ?? false,
                FILTER_VALIDATE_BOOLEAN
            );

            $reviewReasons = $metadata['review_reasons'] ?? [];

            if (is_array($reviewReasons)) {
                $reviewReasons = implode('; ', $reviewReasons);
            }

            return sprintf(
                "[Evidence %d]\nBank: %s\nReport: %s\nPDF page: %s\nReview required: %s\nReview notes: %s\nContent:\n%s",
                $index + 1,
                $item['bank_name'] ?? 'Unknown bank',
                $item['filename'] ?? 'Unknown report',
                $item['pdf_page'] ?? 'Unknown',
                $reviewRequired ? 'Yes' : 'No',
                $reviewReasons ?: 'None supplied',
                $item['content'] ?? ''
            );
        })->implode("\n\n");

        $prompt = <<<PROMPT
You are BankInsight AI, a financial research assistant.

Answer the user's question using ONLY the annual report evidence provided below.

STRICT RULES:
1. Never invent figures, dates, explanations, or facts.
2. If the evidence is insufficient, explicitly say so.
3. Preserve the original meaning of financial figures.
4. Treat OCR-corrupted or incomplete text cautiously. Never guess missing characters, labels, or numbers.
5. Evidence marked "Review required: Yes" is provisional and must be clearly qualified.
6. Distinguish reported facts from your own explanation.
7. Do not claim that a bank performed better or worse unless the evidence supports that conclusion.
8. Write clearly and professionally.
9. Do not fabricate citations. Cite evidence using the bank name, report filename, and PDF page supplied below.

USER QUESTION:
{$question}

ANNUAL REPORT EVIDENCE:
{$context}
PROMPT;

        $response = Http::withHeaders([
            'x-goog-api-key' => $apiKey,
        ])
            ->acceptJson()
            ->post(
                "{$baseUrl}/models/{$model}:generateContent",
                [
                    'contents' => [
                        [
                            'parts' => [
                                ['text' => $prompt],
                            ],
                        ],
                    ],
                    'generationConfig' => [
                        'temperature' => 0.2,
                        'maxOutputTokens' => 1200,
                    ],
                ]
            );

        if ($response->failed()) {
            throw new RuntimeException(
                'Gemini request failed with HTTP status ' . $response->status() . '.'
            );
        }
        \Illuminate\Support\Facades\Log::info('Gemini response diagnostics', [
            'finish_reason' => $response->json('candidates.0.finishReason'),
            'prompt_tokens' => $response->json('usageMetadata.promptTokenCount'),
            'candidate_tokens' => $response->json('usageMetadata.candidatesTokenCount'),
            'text_length' => strlen($response->json('candidates.0.content.parts.0.text') ?? ''),
        ]);

        $answer = $response->json('candidates.0.content.parts.0.text');

        if (!is_string($answer) || trim($answer) === '') {
            throw new RuntimeException('Gemini returned an empty response.');
        }

        return trim($answer);
    }
}
