<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ExtractedTable extends Model
{
    use HasFactory;

    protected $fillable = [
        'report_id',
        'pdf_page',
        'table_index',
        'table_heading',
        'original_units',
        'rows',
        'extraction_method',
        'review_required',
        'review_reasons',
    ];

    protected function casts(): array
    {
        return [
            'pdf_page' => 'integer',
            'table_index' => 'integer',
            'original_units' => 'array',
            'rows' => 'array',
            'review_required' => 'boolean',
            'review_reasons' => 'array',
        ];
    }

    public function report(): BelongsTo
    {
        return $this->belongsTo(AnnualReport::class, 'report_id');
    }

    public function metrics(): HasMany
    {
        return $this->hasMany(FinancialMetric::class, 'source_table_id');
    }
}
