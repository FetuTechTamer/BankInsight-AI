<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class SourceReference extends Model
{
    use HasFactory;

    protected $fillable = [
        'report_id',
        'statement_id',
        'metric_id',
        'pdf_page',
        'printed_page',
        'locator',
        'excerpt',
    ];

    protected function casts(): array
    {
        return [
            'pdf_page' => 'integer',
        ];
    }

    public function report(): BelongsTo
    {
        return $this->belongsTo(AnnualReport::class, 'report_id');
    }

    public function statement(): BelongsTo
    {
        return $this->belongsTo(FinancialStatement::class, 'statement_id');
    }

    public function metric(): BelongsTo
    {
        return $this->belongsTo(FinancialMetric::class, 'metric_id');
    }

    public function documentChunks(): HasMany
    {
        return $this->hasMany(DocumentChunk::class, 'source_reference_id');
    }
}
