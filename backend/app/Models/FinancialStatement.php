<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class FinancialStatement extends Model
{
    use HasFactory;

    protected $fillable = [
        'report_id',
        'period_id',
        'bank_id',
        'statement_type',
        'statement_name',
        'scope',
        'pdf_page',
        'printed_page',
        'verification_status',
        'segment',
        'original_units',
        'review_reasons',
    ];

    protected function casts(): array
    {
        return [
            'pdf_page' => 'integer',
            'original_units' => 'array',
            'review_reasons' => 'array',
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

    public function bank(): BelongsTo
    {
        return $this->belongsTo(Bank::class);
    }

    public function metrics(): HasMany
    {
        return $this->hasMany(FinancialMetric::class, 'statement_id');
    }

    public function sourceReferences(): HasMany
    {
        return $this->hasMany(SourceReference::class, 'statement_id');
    }

    public function documentChunks(): HasMany
    {
        return $this->hasMany(DocumentChunk::class, 'statement_id');
    }
}
