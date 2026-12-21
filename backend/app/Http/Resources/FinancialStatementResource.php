<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class FinancialStatementResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'report_id' => $this->report_id,
            'period_id' => $this->period_id,
            'statement_type' => $this->statement_type,
            'statement_name' => $this->statement_name,
            'scope' => $this->scope,
            'segment' => $this->segment,
            'pdf_page' => $this->pdf_page,
            'printed_page' => $this->printed_page,
            'original_units' => $this->original_units,
            'verification_status' => $this->verification_status,
            'review_reasons' => $this->review_reasons,
            'metrics' => FinancialMetricResource::collection($this->whenLoaded('metrics')),
        ];
    }
}
