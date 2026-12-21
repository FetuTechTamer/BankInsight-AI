<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class FinancialPeriod extends Model
{
    use HasFactory;

    protected $fillable = [
        'report_id',
        'bank_id',
        'filename_year',
        'financial_year',
        'financial_year_label',
        'period_start',
        'period_end',
        'reporting_date',
        'verification_status',
        'period_key',
    ];

    protected function casts(): array
    {
        return [
            'filename_year' => 'integer',
            'financial_year' => 'integer',
            'period_start' => 'date',
            'period_end' => 'date',
            'reporting_date' => 'date',
        ];
    }

    public function report(): BelongsTo
    {
        return $this->belongsTo(AnnualReport::class, 'report_id');
    }

    public function bank(): BelongsTo
    {
        return $this->belongsTo(Bank::class);
    }

    public function statements(): HasMany
    {
        return $this->hasMany(FinancialStatement::class, 'period_id');
    }

    public function metrics(): HasMany
    {
        return $this->hasMany(FinancialMetric::class, 'period_id');
    }

    public function documentChunks(): HasMany
    {
        return $this->hasMany(DocumentChunk::class, 'period_id');
    }
}
