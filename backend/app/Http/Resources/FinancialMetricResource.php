<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class FinancialMetricResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'bank_id' => $this->bank_id,
            'bank_slug' => $this->whenLoaded('bank', fn () => $this->bank->slug),
            'report_id' => $this->report_id,
            'period_id' => $this->period_id,
            'statement_id' => $this->statement_id,
            'metric_name' => $this->metric_name,
            'metric_code' => $this->metric_code,
            'statement_type' => $this->statement_type,
            'statement_scope' => $this->statement_scope,
            'period_year' => $this->period?->financial_year,
            'filename_year' => $this->report?->filename_year ?? $this->period?->filename_year,
            'period' => $this->whenLoaded('period', fn () => [
                'id' => $this->period->id,
                'filename_year' => $this->period->filename_year,
                'financial_year' => $this->period->financial_year,
                'financial_year_label' => $this->period->financial_year_label,
                'period_start' => $this->period->period_start?->toDateString(),
                'period_end' => $this->period->period_end?->toDateString(),
                'reporting_date' => $this->period->reporting_date?->toDateString(),
                'verification_status' => $this->period->verification_status,
            ]),
            'original_value' => $this->original_value,
            'original_value_text' => $this->original_value_text,
            'original_unit' => $this->original_unit,
            'normalized_value' => $this->normalized_value,
            'normalized_unit' => $this->normalized_unit,
            'currency' => $this->currency,
            'value_kind' => $this->value_kind,
            'is_comparative' => $this->is_comparative,
            'comparative_for_year' => $this->comparative_for_year,
            'pdf_page' => $this->pdf_page,
            'printed_page' => $this->printed_page,
            'verification_status' => $this->verification_status,
            'source_references' => SourceReferenceResource::collection($this->whenLoaded('sourceReferences')),
        ];
    }
}
