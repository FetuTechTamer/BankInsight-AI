<?php

namespace Tests\Feature;

use App\Models\AnnualReport;
use App\Models\Bank;
use App\Models\FinancialMetric;
use App\Models\FinancialPeriod;
use App\Models\FinancialStatement;
use App\Models\SourceReference;
use Illuminate\Database\QueryException;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class FinancialApiTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->createSchema();
    }

    public function test_it_serves_registry_periods_statements_metrics_and_sources(): void
    {
        [$bank, $report, $period, $statement, $metric] = $this->createFinancialData();
        SourceReference::query()->create([
            'report_id' => $report->id,
            'statement_id' => $statement->id,
            'metric_id' => $metric->id,
            'pdf_page' => 12,
            'locator' => 'pdf:12/table:1/row:1/column:2',
            'excerpt' => 'Total assets 100',
        ]);

        $this->getJson('/api/v1/banks')
            ->assertOk()
            ->assertJsonPath('data.0.slug', 'awash');
        $this->getJson('/api/v1/reports?bank_id='.$bank->id)
            ->assertOk()
            ->assertJsonPath('data.0.filename', 'Awash_2024.pdf')
            ->assertJsonPath('data.0.statements_count', 1)
            ->assertJsonPath('data.0.metrics_count', 1);
        $this->getJson('/api/v1/reports/'.$report->id)
            ->assertOk()
            ->assertJsonPath('data.bank.slug', 'awash');
        $this->getJson('/api/v1/financial-years?bank_id='.$bank->id)
            ->assertOk()
            ->assertJsonPath('data.financial_years.0', 2024);
        $this->getJson('/api/v1/banks/awash/years/2024/statements/financial_position')
            ->assertOk()
            ->assertJsonPath('data.0.statement_type', 'financial_position')
            ->assertJsonPath('data.0.metrics.0.source_references.0.pdf_page', 12);
        $this->getJson('/api/v1/banks/awash/years/2024/metrics?code=total_assets')
            ->assertOk()
            ->assertJsonPath('data.0.original_value_text', '100')
            ->assertJsonPath('data.0.bank_id', $bank->id)
            ->assertJsonPath('data.0.report_id', $report->id)
            ->assertJsonPath('data.0.period.id', $period->id)
            ->assertJsonPath('data.0.statement_id', $statement->id);
        $this->getJson('/api/v1/metrics?bank_slugs[]=awash&filename_years[]=2024&codes[]=total_assets')
            ->assertOk()
            ->assertJsonPath('data.0.bank_slug', 'awash')
            ->assertJsonPath('data.0.filename_year', 2024);
        $this->getJson('/api/v1/metrics/'.$metric->id.'/sources')
            ->assertOk()
            ->assertJsonPath('data.0.pdf_page', 12);
        $this->getJson('/api/v1/banks/awash/metrics/comparative?metric_code=total_assets&from_year=2023&to_year=2024')
            ->assertOk()
            ->assertJsonPath('data.0.metric_code', 'total_assets');
        $this->getJson('/api/v1/verification?status=pending')
            ->assertOk()
            ->assertJsonPath('meta.counts.pending', 1);
        $this->getJson('/api/v1/dashboard/summary')
            ->assertOk()
            ->assertJsonPath('data.financial_metrics', 1)
            ->assertJsonPath('data.data_integrity.orphan_metrics', 0)
            ->assertJsonPath('data.data_integrity.metrics_without_source_references', 0)
            ->assertJsonPath('data.data_integrity.duplicate_source_cells', 0);
    }

    public function test_it_rejects_invalid_years_and_pagination_filters(): void
    {
        Bank::query()->create([
            'name' => 'Awash Bank',
            'initials' => 'AW',
            'slug' => 'awash',
        ]);

        $this->getJson('/api/v1/banks/awash/years/2021/indicators')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('year');
        $this->getJson('/api/v1/reports?per_page=0')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('per_page');
        $this->getJson('/api/v1/banks/awash/years/2024/statements/not-a-statement')
            ->assertUnprocessable()
            ->assertJsonValidationErrors('statement_type');
    }

    public function test_it_allows_cors_requests_from_the_local_frontend_origin(): void
    {
        config(['cors.allowed_origins' => ['http://localhost:3000']]);

        $this->withHeaders(['Origin' => 'http://localhost:3000'])
            ->getJson('/api/v1/banks')
            ->assertOk()
            ->assertHeader('Access-Control-Allow-Origin', 'http://localhost:3000');
    }

    public function test_it_calculates_only_supported_ratios_and_marks_unverified_inputs_for_review(): void
    {
        [$bank] = $this->createFinancialData();
        $this->createMetric($bank, 2023, 'total_assets', '80', 'needs-review');
        $this->createMetric($bank, 2023, 'total_equity', '40', 'needs-review');
        $this->createMetric($bank, 2023, 'profit_after_tax', '8', 'needs-review');
        $this->createMetric($bank, 2024, 'total_equity', '50', 'needs-review');
        $this->createMetric($bank, 2024, 'profit_after_tax', '10', 'needs-review');

        $this->getJson('/api/v1/banks/awash/years/2024/indicators')
            ->assertOk()
            ->assertJsonPath('data.indicators.0.value', 11.111111)
            ->assertJsonPath('data.indicators.0.verification_status', 'needs-review')
            ->assertJsonPath('data.indicators.2.value', null);
        $this->getJson('/api/v1/banks/awash/years/2024/metrics/total_assets/growth')
            ->assertOk()
            ->assertJsonPath('data.value', 25)
            ->assertJsonPath('data.verification_status', 'needs-review');
    }

    public function test_database_foreign_keys_reject_orphaned_metrics(): void
    {
        $this->expectException(QueryException::class);
        FinancialMetric::query()->create([
            'bank_id' => 999,
            'report_id' => 999,
            'period_id' => 999,
            'metric_name' => 'Total assets',
            'metric_code' => 'total_assets',
            'verification_status' => 'pending',
        ]);
    }

    private function createFinancialData(): array
    {
        $bank = Bank::query()->create([
            'name' => 'Awash Bank',
            'initials' => 'AW',
            'slug' => 'awash',
        ]);
        $report = AnnualReport::query()->create([
            'bank_id' => $bank->id,
            'filename' => 'Awash_2024.pdf',
            'filename_year' => 2024,
            'page_count' => 100,
            'file_path' => 'data/source-reports/Awash_2024.pdf',
            'status' => 'needs-review',
            'verification_status' => 'pending',
        ]);
        $period = FinancialPeriod::query()->create([
            'report_id' => $report->id,
            'bank_id' => $bank->id,
            'filename_year' => 2024,
            'financial_year' => 2024,
            'period_key' => 'year:2024',
            'verification_status' => 'pending',
        ]);
        $statement = FinancialStatement::query()->create([
            'report_id' => $report->id,
            'period_id' => $period->id,
            'bank_id' => $bank->id,
            'statement_type' => 'financial_position',
            'statement_name' => 'Statement of Financial Position',
            'scope' => 'consolidated',
            'verification_status' => 'needs-review',
        ]);
        $metric = FinancialMetric::query()->create([
            'bank_id' => $bank->id,
            'report_id' => $report->id,
            'period_id' => $period->id,
            'statement_id' => $statement->id,
            'metric_name' => 'Total assets',
            'metric_code' => 'total_assets',
            'statement_type' => 'financial_position',
            'statement_scope' => 'consolidated',
            'original_value' => '100',
            'original_value_text' => '100',
            'normalized_value' => '100',
            'normalized_unit' => 'ETB',
            'currency' => 'ETB',
            'value_kind' => 'reported',
            'verification_status' => 'pending',
        ]);

        return [$bank, $report, $period, $statement, $metric];
    }

    private function createMetric(
        Bank $bank,
        int $year,
        string $code,
        string $value,
        string $status,
    ): FinancialMetric {
        $report = AnnualReport::query()->firstOrCreate(
            ['bank_id' => $bank->id, 'filename_year' => $year],
            [
                'filename' => "Awash_{$year}.pdf",
                'status' => 'needs-review',
                'verification_status' => 'pending',
            ],
        );
        $period = FinancialPeriod::query()->firstOrCreate(
            ['report_id' => $report->id, 'period_key' => "year:{$year}"],
            [
                'bank_id' => $bank->id,
                'filename_year' => $year,
                'financial_year' => $year,
                'verification_status' => 'pending',
            ],
        );

        return FinancialMetric::query()->create([
            'bank_id' => $bank->id,
            'report_id' => $report->id,
            'period_id' => $period->id,
            'metric_name' => $code,
            'metric_code' => $code,
            'statement_type' => $code === 'total_assets' || $code === 'total_equity'
                ? 'financial_position'
                : 'profit_or_loss',
            'statement_scope' => 'consolidated',
            'normalized_value' => $value,
            'normalized_unit' => 'ETB',
            'currency' => 'ETB',
            'value_kind' => 'reported',
            'verification_status' => $status,
        ]);
    }

    private function createSchema(): void
    {
        Schema::create('banks', function (Blueprint $table): void {
            $table->id();
            $table->string('name')->unique();
            $table->string('initials')->unique();
            $table->string('slug')->unique();
            $table->string('color')->nullable();
            $table->timestamps();
        });
        Schema::create('annual_reports', function (Blueprint $table): void {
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
        Schema::create('financial_periods', function (Blueprint $table): void {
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
            $table->string('period_key')->nullable()->unique();
            $table->timestamps();
        });
        Schema::create('financial_statements', function (Blueprint $table): void {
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
            $table->string('segment')->default('unspecified');
            $table->json('original_units')->nullable();
            $table->json('review_reasons')->nullable();
            $table->timestamps();
        });
        Schema::create('extracted_tables', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('report_id')->constrained('annual_reports')->cascadeOnDelete();
            $table->unsignedInteger('pdf_page');
            $table->unsignedInteger('table_index');
            $table->text('table_heading')->nullable();
            $table->json('original_units')->nullable();
            $table->json('rows');
            $table->string('extraction_method')->nullable();
            $table->boolean('review_required')->default(false);
            $table->json('review_reasons')->nullable();
            $table->timestamps();
            $table->unique(['report_id', 'pdf_page', 'table_index']);
        });
        Schema::create('financial_metrics', function (Blueprint $table): void {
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
            $table->foreignId('source_table_id')->nullable()->constrained('extracted_tables')->nullOnDelete();
            $table->unsignedInteger('row_index')->nullable();
            $table->unsignedInteger('column_index')->nullable();
            $table->text('column_label')->nullable();
            $table->text('original_value_text')->nullable();
            $table->timestamps();
        });
        Schema::create('source_references', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('report_id')->constrained('annual_reports')->cascadeOnDelete();
            $table->foreignId('statement_id')->nullable()->constrained('financial_statements')->nullOnDelete();
            $table->foreignId('metric_id')->nullable()->constrained('financial_metrics')->cascadeOnDelete();
            $table->unsignedInteger('pdf_page')->nullable();
            $table->string('printed_page')->nullable();
            $table->string('locator')->nullable();
            $table->text('excerpt')->nullable();
            $table->timestamps();
        });
    }
}
