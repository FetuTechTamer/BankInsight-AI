<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Throwable;

class IngestReportChunks extends Command
{
    protected $signature = 'rag:ingest {--dry-run : Preview without inserting records}';

    protected $description = 'Ingest processed bank report JSON files into document_chunks';

    public function handle(): int
    {
        $directory = dirname(base_path()) . DIRECTORY_SEPARATOR . 'data'
            . DIRECTORY_SEPARATOR . 'processed';

        $files = File::files($directory);
        $totalInserted = 0;

        foreach ($files as $file) {
            if ($file->getExtension() !== 'json') {
                continue;
            }

            $filename = $file->getFilename();

            if (!preg_match('/^(Awash|CBE|Dashen)_20\d{2}\.json$/i', $filename)) {
                continue;
            }

            $report = DB::table('annual_reports')
                ->where('filename', str_replace('.json', '.pdf', $filename))
                ->first();

            if (!$report) {
                $this->warn("No matching annual report: {$filename}");
                continue;
            }

            $existing = DB::table('document_chunks')
                ->where('report_id', $report->id)
                ->count();

            if ($existing > 0) {
                $this->warn("Skipping {$filename}: {$existing} chunks already exist.");
                continue;
            }

            try {
                $data = json_decode(
                    File::get($file->getPathname()),
                    true,
                    512,
                    JSON_THROW_ON_ERROR
                );

                if (!isset($data['pages']) || !is_array($data['pages'])) {
                    throw new \RuntimeException('Missing pages array.');
                }

                $chunks = [];
                $index = 0;

                foreach ($data['pages'] as $page) {
                    $pageNumber = (int) ($page['page_number'] ?? 0);

                    $baseMetadata = [
                        'bank_name' => $data['bank_name'] ?? null,
                        'report_year' => $data['report_year'] ?? null,
                        'source_file' => $data['source_file'] ?? $filename,
                        'extraction_status' => $data['extraction_status'] ?? null,
                        'report_review_required' => $data['review_required'] ?? false,
                    ];

                    $pageText = trim((string) ($page['text'] ?? ''));

                    if ($pageText !== '') {
                        foreach ($this->splitText($pageText) as $part => $content) {
                            $chunks[] = $this->makeChunk(
                                $report->id,
                                $index++,
                                $content,
                                $pageNumber,
                                $baseMetadata + [
                                    'content_type' => 'page_text',
                                    'chunk_part' => $part,
                                ]
                            );
                        }
                    }

                    foreach (($page['tables'] ?? []) as $table) {
                        $tableText = $this->formatTable($table);

                        if ($tableText === '') {
                            continue;
                        }

                        foreach ($this->splitText($tableText, 180, 25) as $part => $content) {
                            $chunks[] = $this->makeChunk(
                                $report->id,
                                $index++,
                                $content,
                                $pageNumber,
                                $baseMetadata + [
                                    'content_type' => 'financial_table',
                                    'table_index' => $table['table_index'] ?? null,
                                    'table_heading' => $table['table_heading'] ?? null,
                                    'extraction_method' => $table['extraction_method'] ?? null,
                                    'review_required' => $table['review_required'] ?? false,
                                    'review_reasons' => $table['review_reasons'] ?? [],
                                    'chunk_part' => $part,
                                ]
                            );
                        }
                    }
                }

                if ($this->option('dry-run')) {
                    $this->info("DRY RUN: {$filename} => " . count($chunks) . ' chunks');
                    continue;
                }

                DB::transaction(function () use ($chunks) {
                    foreach (array_chunk($chunks, 100) as $batch) {
                        DB::table('document_chunks')->insert($batch);
                    }
                });

                $totalInserted += count($chunks);
                $this->info("Imported {$filename}: " . count($chunks) . ' chunks');

            } catch (Throwable $e) {
                $this->error("Failed {$filename}: " . $e->getMessage());
            }
        }

        $this->newLine();
        $this->info(
            $this->option('dry-run')
                ? 'Preview completed. No database records were inserted.'
                : "Ingestion completed. Inserted {$totalInserted} chunks."
        );

        return self::SUCCESS;
    }

    private function splitText(string $text, int $wordLimit = 250, int $overlap = 40): array
    {
        $text = preg_replace('/(?<!\d)(?:\d[\s-]?){13,19}(?!\d)/u', '[REDACTED_NUMBER]', $text) ?? $text;

        $words = preg_split('/\s+/u', trim($text), -1, PREG_SPLIT_NO_EMPTY);

        if (!$words) {
            return [];
        }

        $result = [];
        $count = count($words);

        for ($start = 0; $start < $count; $start += ($wordLimit - $overlap)) {
            $slice = array_slice($words, $start, $wordLimit);
            $content = trim(implode(' ', $slice));

            if ($content !== '') {
                $result[] = $content;
            }

            if ($start + $wordLimit >= $count) {
                break;
            }
        }

        return $result;
    }

    private function formatTable(array $table): string
    {
        $raw = json_encode($table, JSON_UNESCAPED_UNICODE);

        if (preg_match('/card\s*(holder|number|ban)|credit\s*card|debit\s*card/i', $raw)) {
            return '';
        }

        $lines = [];

        $heading = trim((string) ($table['table_heading'] ?? ''));

        if ($heading !== '') {
            $lines[] = 'Table heading: ' . $heading;
        }

        $lines[] = 'Extracted financial table:';

        foreach (($table['rows'] ?? []) as $rowIndex => $row) {
            $values = array_map(
                fn ($value) => $value === null ? '' : trim((string) $value),
                $row
            );

            $line = implode(' | ', $values);

            if (trim($line, " |\t\n\r") !== '') {
                $lines[] = 'Row ' . ($rowIndex + 1) . ': ' . $line;
            }
        }

        return trim(implode("\n", $lines));
    }

    private function makeChunk(
        int $reportId,
        int $index,
        string $content,
        int $page,
        array $metadata
    ): array {
        return [
            'report_id' => $reportId,
            'period_id' => null,
            'statement_id' => null,
            'source_reference_id' => null,
            'chunk_index' => $index,
            'content' => $content,
            'pdf_page' => $page > 0 ? $page : null,
            'printed_page' => null,
            'metadata' => json_encode($metadata, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR),
            'created_at' => now(),
            'updated_at' => now(),
        ];
    }
}
