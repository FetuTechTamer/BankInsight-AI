<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SourceReferenceResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'report_id' => $this->report_id,
            'statement_id' => $this->statement_id,
            'metric_id' => $this->metric_id,
            'pdf_page' => $this->pdf_page,
            'printed_page' => $this->printed_page,
            'locator' => $this->locator,
            'excerpt' => $this->excerpt,
        ];
    }
}
