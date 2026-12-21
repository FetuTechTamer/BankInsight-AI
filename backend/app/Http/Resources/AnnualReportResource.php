<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AnnualReportResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'filename' => $this->filename,
            'filename_year' => $this->filename_year,
            'financial_year' => $this->financial_year,
            'financial_year_label' => $this->financial_year_label,
            'reporting_date' => $this->reporting_date?->toDateString(),
            'page_count' => $this->page_count,
            'file_path' => $this->file_path,
            'status' => $this->status,
            'verification_status' => $this->verification_status,
            'bank' => new BankResource($this->whenLoaded('bank')),
            'periods' => $this->whenLoaded('periods'),
            'statements' => FinancialStatementResource::collection($this->whenLoaded('statements')),
            'statements_count' => $this->whenCounted('statements'),
            'metrics_count' => $this->whenCounted('metrics'),
            'extracted_tables_count' => $this->whenCounted('extractedTables'),
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}
