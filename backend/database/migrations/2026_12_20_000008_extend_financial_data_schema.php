<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('extracted_tables', function (Blueprint $table) {
            $table->id();
            $table->foreignId('report_id')->constrained('annual_reports')->cascadeOnDelete();
            $table->unsignedInteger('pdf_page');
            $table->unsignedInteger('table_index');
            $table->text('table_heading')->nullable();
            $table->jsonb('original_units')->nullable();
            $table->jsonb('rows');
            $table->string('extraction_method')->nullable();
            $table->boolean('review_required')->default(false);
            $table->jsonb('review_reasons')->nullable();
            $table->timestamps();

            $table->unique(['report_id', 'pdf_page', 'table_index']);
            $table->index(['report_id', 'pdf_page']);
        });

        Schema::table('financial_statements', function (Blueprint $table) {
            $table->string('segment')->default('unspecified');
            $table->jsonb('original_units')->nullable();
            $table->jsonb('review_reasons')->nullable();
            $table->unique(
                ['report_id', 'period_id', 'statement_type', 'scope', 'segment'],
                'financial_statements_identity_unique',
            );
        });

        Schema::table('financial_metrics', function (Blueprint $table) {
            $table->foreignId('source_table_id')
                ->nullable()
                ->constrained('extracted_tables')
                ->nullOnDelete();
            $table->unsignedInteger('row_index')->nullable();
            $table->unsignedInteger('column_index')->nullable();
            $table->text('column_label')->nullable();
            $table->text('original_value_text')->nullable();
            $table->unique(
                ['statement_id', 'source_table_id', 'row_index', 'column_index'],
                'financial_metrics_statement_cell_unique',
            );
            $table->index(
                ['bank_id', 'metric_code', 'period_id'],
                'financial_metrics_bank_code_period_index',
            );
        });

        Schema::table('financial_periods', function (Blueprint $table) {
            $table->string('period_key')->nullable();
            $table->unique(
                ['report_id', 'period_key'],
                'financial_periods_report_year_unique',
            );
        });
        if (DB::getDriverName() === 'pgsql') {
            DB::statement(
                'UPDATE financial_periods SET period_key = '
                ."COALESCE('year:' || financial_year::text, 'unknown:' || id::text) "
                .'WHERE period_key IS NULL'
            );
        }

        Schema::table('source_references', function (Blueprint $table) {
            $table->unique(['metric_id', 'locator'], 'source_references_metric_locator_unique');
        });

        if (DB::getDriverName() === 'pgsql') {
            DB::statement('ALTER TABLE annual_reports DROP CONSTRAINT annual_reports_financial_year_check');
            DB::statement(
                'ALTER TABLE annual_reports ADD CONSTRAINT annual_reports_financial_year_check '
                .'CHECK (financial_year IS NULL OR financial_year BETWEEN 2022 AND 2025)'
            );

            DB::statement('ALTER TABLE financial_periods DROP CONSTRAINT financial_periods_financial_year_check');
            DB::statement(
                'ALTER TABLE financial_periods ADD CONSTRAINT financial_periods_financial_year_check '
                .'CHECK (financial_year IS NULL OR financial_year BETWEEN 2022 AND 2025)'
            );

            DB::statement(
                'ALTER TABLE financial_metrics DROP CONSTRAINT financial_metrics_comparative_for_year_check'
            );
            DB::statement(
                'ALTER TABLE financial_metrics ADD CONSTRAINT financial_metrics_comparative_for_year_check '
                .'CHECK (comparative_for_year IS NULL OR comparative_for_year BETWEEN 2022 AND 2025)'
            );
        }
    }

    public function down(): void
    {
        if (DB::getDriverName() === 'pgsql') {
            DB::statement('ALTER TABLE annual_reports DROP CONSTRAINT annual_reports_financial_year_check');
            DB::statement(
                'ALTER TABLE annual_reports ADD CONSTRAINT annual_reports_financial_year_check '
                .'CHECK (financial_year IS NULL OR financial_year IN (2023, 2024, 2025))'
            );

            DB::statement('ALTER TABLE financial_periods DROP CONSTRAINT financial_periods_financial_year_check');
            DB::statement(
                'ALTER TABLE financial_periods ADD CONSTRAINT financial_periods_financial_year_check '
                .'CHECK (financial_year IS NULL OR financial_year IN (2023, 2024, 2025))'
            );

            DB::statement(
                'ALTER TABLE financial_metrics DROP CONSTRAINT financial_metrics_comparative_for_year_check'
            );
            DB::statement(
                'ALTER TABLE financial_metrics ADD CONSTRAINT financial_metrics_comparative_for_year_check '
                .'CHECK (comparative_for_year IS NULL OR comparative_for_year IN (2023, 2024, 2025))'
            );
        }

        Schema::table('source_references', function (Blueprint $table) {
            $table->dropUnique('source_references_metric_locator_unique');
        });

        Schema::table('financial_periods', function (Blueprint $table) {
            $table->dropUnique('financial_periods_report_year_unique');
            $table->dropColumn('period_key');
        });

        Schema::table('financial_metrics', function (Blueprint $table) {
            $table->dropUnique('financial_metrics_statement_cell_unique');
            $table->dropIndex('financial_metrics_bank_code_period_index');
            $table->dropConstrainedForeignId('source_table_id');
            $table->dropColumn(['row_index', 'column_index', 'column_label', 'original_value_text']);
        });

        Schema::table('financial_statements', function (Blueprint $table) {
            $table->dropUnique('financial_statements_identity_unique');
            $table->dropColumn(['segment', 'original_units', 'review_reasons']);
        });

        Schema::dropIfExists('extracted_tables');
    }
};
