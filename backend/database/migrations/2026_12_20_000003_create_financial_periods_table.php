<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('financial_periods', function (Blueprint $table) {
            $table->id();
            $table->foreignId('report_id')->constrained('annual_reports')->cascadeOnDelete();
            $table->foreignId('bank_id')->constrained()->cascadeOnDelete();
            $table->unsignedSmallInteger('filename_year');
            $table->unsignedSmallInteger('financial_year')->nullable();
            $table->string('financial_year_label')->nullable();
            $table->date('period_start')->nullable();
            $table->date('period_end')->nullable();
            $table->date('reporting_date')->nullable();
            $table->string('verification_status')->default('unavailable');
            $table->timestamps();
        });

        DB::statement('ALTER TABLE financial_periods ADD CONSTRAINT financial_periods_filename_year_check CHECK (filename_year IN (2023, 2024, 2025))');
        DB::statement('ALTER TABLE financial_periods ADD CONSTRAINT financial_periods_financial_year_check CHECK (financial_year IS NULL OR financial_year IN (2023, 2024, 2025))');
    }

    public function down(): void
    {
        Schema::dropIfExists('financial_periods');
    }
};
