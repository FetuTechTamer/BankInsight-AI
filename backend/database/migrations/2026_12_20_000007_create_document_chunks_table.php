<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('document_chunks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('report_id')->constrained('annual_reports')->cascadeOnDelete();
            $table->foreignId('period_id')->nullable()->constrained('financial_periods')->nullOnDelete();
            $table->foreignId('statement_id')->nullable()->constrained('financial_statements')->nullOnDelete();
            $table->foreignId('source_reference_id')->nullable()->constrained('source_references')->nullOnDelete();
            $table->unsignedInteger('chunk_index');
            $table->text('content');
            $table->unsignedInteger('pdf_page')->nullable();
            $table->string('printed_page')->nullable();
            $table->jsonb('metadata')->nullable();
            $table->timestamps();

            $table->unique(['report_id', 'chunk_index']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('document_chunks');
    }
};
