<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('source_references', function (Blueprint $table) {
            $table->id();
            $table->foreignId('report_id')->constrained('annual_reports')->cascadeOnDelete();
            $table->foreignId('statement_id')->nullable()->constrained('financial_statements')->nullOnDelete();
            $table->foreignId('metric_id')->nullable()->constrained('financial_metrics')->cascadeOnDelete();
            $table->unsignedInteger('pdf_page')->nullable();
            $table->string('printed_page')->nullable();
            $table->string('locator')->nullable();
            $table->text('excerpt')->nullable();
            $table->timestamps();

            $table->index(['report_id', 'statement_id', 'metric_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('source_references');
    }
};
