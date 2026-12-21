<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Bank extends Model
{
    use HasFactory;

    protected $fillable = [
        'name',
        'initials',
        'slug',
        'color',
    ];

    public function annualReports(): HasMany
    {
        return $this->hasMany(AnnualReport::class);
    }

    public function financialPeriods(): HasMany
    {
        return $this->hasMany(FinancialPeriod::class);
    }

    public function financialStatements(): HasMany
    {
        return $this->hasMany(FinancialStatement::class);
    }

    public function financialMetrics(): HasMany
    {
        return $this->hasMany(FinancialMetric::class);
    }
}
