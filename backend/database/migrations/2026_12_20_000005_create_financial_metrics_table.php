<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('financial_metrics', function (Blueprint $table) {
            $table->id();
            $table->foreignId('bank_id')->constrained()->cascadeOnDelete();
            $table->foreignId('report_id')->constrained('annual_reports')->cascadeOnDelete();
            $table->foreignId('period_id')->constrained('financial_periods')->cascadeOnDelete();
            $table->foreignId('statement_id')->nullable()->constrained('financial_statements')->nullOnDelete();
            $table->string('metric_name');
            $table->string('metric_code');
            $table->string('statement_type')->nullable();
            $table->string('statement_scope')->default('unknown');
            $table->decimal('original_value', 65, 30)->nullable();
            $table->string('original_unit')->nullable();
            $table->decimal('normalized_value', 65, 30)->nullable();
            $table->string('normalized_unit')->nullable();
            $table->string('display_unit')->nullable();
            $table->string('currency', 20)->nullable();
            $table->unsignedInteger('pdf_page')->nullable();
            $table->string('printed_page')->nullable();
            $table->boolean('is_comparative')->default(false);
            $table->unsignedSmallInteger('comparative_for_year')->nullable();
            $table->string('verification_status')->default('unavailable');
            $table->string('value_kind')->default('reported');
            $table->timestamps();

            $table->index(['bank_id', 'report_id', 'period_id']);
            $table->index(['metric_code', 'verification_status']);
        });

        DB::statement('ALTER TABLE financial_metrics ADD CONSTRAINT financial_metrics_comparative_for_year_check CHECK (comparative_for_year IS NULL OR comparative_for_year IN (2023, 2024, 2025))');
    }

    public function down(): void
    {
        Schema::dropIfExists('financial_metrics');
    }
};
