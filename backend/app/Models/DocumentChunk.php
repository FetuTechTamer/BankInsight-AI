<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DocumentChunk extends Model
{
    use HasFactory;

    protected $fillable = [
        'report_id',
        'period_id',
        'statement_id',
        'source_reference_id',
        'chunk_index',
        'content',
        'pdf_page',
        'printed_page',
        'metadata',
    ];

    protected function casts(): array
    {
        return [
            'chunk_index' => 'integer',
            'pdf_page' => 'integer',
            'metadata' => 'array',
        ];
    }

    public function report(): BelongsTo
    {
        return $this->belongsTo(AnnualReport::class, 'report_id');
    }

    public function period(): BelongsTo
    {
        return $this->belongsTo(FinancialPeriod::class, 'period_id');
    }

    public function statement(): BelongsTo
    {
        return $this->belongsTo(FinancialStatement::class, 'statement_id');
    }

    public function sourceReference(): BelongsTo
    {
        return $this->belongsTo(SourceReference::class, 'source_reference_id');
    }
}
