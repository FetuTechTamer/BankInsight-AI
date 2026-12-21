<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('financial_statements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('report_id')->constrained('annual_reports')->cascadeOnDelete();
            $table->foreignId('period_id')->constrained('financial_periods')->cascadeOnDelete();
            $table->foreignId('bank_id')->constrained()->cascadeOnDelete();
            $table->string('statement_type');
            $table->string('statement_name');
            $table->string('scope')->default('unknown');
            $table->unsignedInteger('pdf_page')->nullable();
            $table->string('printed_page')->nullable();
            $table->string('verification_status')->default('unavailable');
            $table->timestamps();

            $table->index(['report_id', 'period_id', 'bank_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('financial_statements');
    }
};
