<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\AssistantChatRequest;
use App\Services\Rag\DocumentRetrievalService;
use App\Services\Rag\GeminiService;
use Illuminate\Http\JsonResponse;
use RuntimeException;

class AssistantChatController extends Controller
{
    public function __invoke(
        AssistantChatRequest $request,
        DocumentRetrievalService $retrieval,
        GeminiService $gemini,
    ): JsonResponse {
        $validated = $request->validated();

        $evidence = $retrieval->search(
            question: $validated['question'],
            bank: $validated['bank'] ?? null,
            year: isset($validated['year']) ? (int) $validated['year'] : null,
            limit: 8,
        );

        $items = $evidence->map(fn ($item) => (array) $item)->all();

        try {
            $answer = $gemini->answer($validated['question'], $items);
        } catch (RuntimeException $exception) {
    \Illuminate\Support\Facades\Log::error('Assistant chat failed', [
        'error' => $exception->getMessage(),
    ]);

    return response()->json([
                'message' => 'The assistant could not generate a response. Please try again later.',
            ], 502);
        }
        

        $citations = $evidence->map(fn ($item) => [
            'bank' => $item->bank_name,
            'report' => $item->filename,
            'pdf_page' => $item->pdf_page,
            'printed_page' => $item->printed_page,
        ])->unique(fn ($citation) => implode('|', [
            $citation['bank'],
            $citation['report'],
            $citation['pdf_page'],
        ]))->values();

        $reviewRequired = $evidence->contains(function ($item) {
            $metadata = $item->metadata ?? [];

            if (is_string($metadata)) {
                $metadata = json_decode($metadata, true) ?? [];
            }

            return filter_var(
                $metadata['report_review_required'] ?? false,
                FILTER_VALIDATE_BOOLEAN
            );
        });

        return response()->json([
            'answer' => $answer,
            'citations' => $citations,
            'evidence_count' => $evidence->count(),
            'review_required' => $reviewRequired,
        ]);
    }
}
