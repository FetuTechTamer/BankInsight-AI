<?php

namespace App\Services\Rag;

use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class DocumentRetrievalService
{
    public function search(
        string $question,
        ?string $bank = null,
        ?int $year = null,
        int $limit = 8
    ): Collection {
        $searchTerms = preg_split('/\s+/', trim($question)) ?: [];

        $stopWords = [
            'according', 'to', 'the', 'a', 'an', 'and', 'or',
            'how', 'what', 'when', 'where', 'why', 'did',
            'does', 'do', 'is', 'are', 'was', 'were',
            'of', 'in', 'on', 'for', 'from', 'by',
            'with', 'about', 'bank', 'annual', 'report',
            'change', 'changed', 'show', 'explain',
            'tell', 'me', 'please', 'their', 'its'
        ];

        $searchTerms = array_filter(
            $searchTerms,
            fn ($term) =>
                mb_strlen($term) >= 3 &&
                !in_array(mb_strtolower($term), $stopWords, true)
        );

        $searchTerms = array_values(array_unique($searchTerms));

        if (empty($searchTerms)) {
            return collect();
        }

        $searchQuery = implode(' OR ', $searchTerms);

        $query = DB::table('document_chunks as chunks')
            ->join('annual_reports as reports', 'reports.id', '=', 'chunks.report_id')
            ->join('banks', 'banks.id', '=', 'reports.bank_id')
            ->select([
                'chunks.id as chunk_id',
                'chunks.content',
                'chunks.pdf_page',
                'chunks.printed_page',
                'chunks.metadata',
                'reports.id as report_id',
                'reports.filename',
                'reports.filename_year',
                'reports.financial_year',
                'reports.financial_year_label',
                'banks.name as bank_name',
                'banks.initials as bank_initials',
            ])
            ->selectRaw(
                "(
                    ts_rank(
                        to_tsvector('simple', coalesce(chunks.content, '')),
                        websearch_to_tsquery('simple', ?)
                    )
                    +
                    CASE
                        WHEN lower(chunks.content) LIKE '%total assets%'
                        THEN 0.5
                        ELSE 0
                    END
                ) as relevance",
                [$searchQuery]
            )
            ->whereRaw(
                "to_tsvector('simple', coalesce(chunks.content, ''))
                    @@ websearch_to_tsquery('simple', ?)",
                [$searchQuery]
            );

        if ($bank !== null && trim($bank) !== '') {
            $query->where(function ($builder) use ($bank) {
                $builder->where('banks.name', 'ILIKE', "%{$bank}%")
                    ->orWhere('banks.initials', 'ILIKE', "%{$bank}%");
            });
        }

        if ($year !== null) {
            $query->where(function ($builder) use ($year) {
                $builder->where('reports.filename_year', $year)
                    ->orWhere('reports.financial_year', $year);
            });
        }

        return $query->orderByDesc('relevance')
            ->limit(max(1, min($limit, 20)))
            ->get()
            ->map(function ($chunk) {
                if (is_string($chunk->metadata)) {
                    $chunk->metadata = json_decode($chunk->metadata, true) ?? [];
                }

                return $chunk;
            });
    }
}
