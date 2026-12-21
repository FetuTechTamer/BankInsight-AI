<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class BankResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'initials' => $this->initials,
            'slug' => $this->slug,
            'color' => $this->color,
            'reports_count' => $this->whenCounted('annualReports'),
            'annual_reports' => AnnualReportResource::collection($this->whenLoaded('annualReports')),
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}
