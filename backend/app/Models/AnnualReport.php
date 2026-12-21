<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class AnnualReport extends Model
{
    use HasFactory;

    protected $fillable = [
        'bank_id',
        'filename',
        'filename_year',
        'financial_year',
        'financial_year_label',
        'reporting_date',
        'page_count',
        'file_path',
        'status',
        'verification_status',
    ];

    protected function casts(): array
    {
        return [
            'filename_year' => 'integer',
            'financial_year' => 'integer',
            'reporting_date' => 'date',
            'page_count' => 'integer',
        ];
    }

    public function bank(): BelongsTo
    {
        return $this->belongsTo(Bank::class);
    }

    public function periods(): HasMany
    {
        return $this->hasMany(FinancialPeriod::class, 'report_id');
    }

    public function statements(): HasMany
    {
        return $this->hasMany(FinancialStatement::class, 'report_id');
    }

    public function metrics(): HasMany
    {
        return $this->hasMany(FinancialMetric::class, 'report_id');
    }

    public function sourceReferences(): HasMany
    {
        return $this->hasMany(SourceReference::class, 'report_id');
    }

    public function documentChunks(): HasMany
    {
        return $this->hasMany(DocumentChunk::class, 'report_id');
    }

    public function extractedTables(): HasMany
    {
        return $this->hasMany(ExtractedTable::class, 'report_id');
    }
}
