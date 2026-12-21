<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('annual_reports', function (Blueprint $table) {
            $table->id();
            $table->foreignId('bank_id')->constrained()->cascadeOnDelete();
            $table->string('filename');
            $table->unsignedSmallInteger('filename_year');
            $table->unsignedSmallInteger('financial_year')->nullable();
            $table->string('financial_year_label')->nullable();
            $table->date('reporting_date')->nullable();
            $table->unsignedInteger('page_count')->nullable();
            $table->string('file_path')->nullable();
            $table->string('status')->default('awaiting-file');
            $table->string('verification_status')->default('unavailable');
            $table->timestamps();

            $table->unique(['bank_id', 'filename_year']);
        });

        DB::statement('ALTER TABLE annual_reports ADD CONSTRAINT annual_reports_filename_year_check CHECK (filename_year IN (2023, 2024, 2025))');
        DB::statement('ALTER TABLE annual_reports ADD CONSTRAINT annual_reports_financial_year_check CHECK (financial_year IS NULL OR financial_year IN (2023, 2024, 2025))');
    }

    public function down(): void
    {
        Schema::dropIfExists('annual_reports');
    }
};
