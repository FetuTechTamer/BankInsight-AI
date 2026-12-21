<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class FinancialMetric extends Model
{
    use HasFactory;

    protected $fillable = [
        'bank_id',
        'report_id',
        'period_id',
        'statement_id',
        'metric_name',
        'metric_code',
        'statement_type',
        'statement_scope',
        'original_value',
        'original_unit',
        'normalized_value',
        'normalized_unit',
        'display_unit',
        'currency',
        'pdf_page',
        'printed_page',
        'is_comparative',
        'comparative_for_year',
        'verification_status',
        'value_kind',
        'source_table_id',
        'row_index',
        'column_index',
        'column_label',
        'original_value_text',
    ];

    protected function casts(): array
    {
        return [
            'original_value' => 'decimal:30',
            'normalized_value' => 'decimal:30',
            'pdf_page' => 'integer',
            'is_comparative' => 'boolean',
            'comparative_for_year' => 'integer',
            'row_index' => 'integer',
            'column_index' => 'integer',
        ];
    }

    public function bank(): BelongsTo
    {
        return $this->belongsTo(Bank::class);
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

    public function sourceReferences(): HasMany
    {
        return $this->hasMany(SourceReference::class, 'metric_id');
    }

    public function sourceTable(): BelongsTo
    {
        return $this->belongsTo(ExtractedTable::class, 'source_table_id');
    }
}
