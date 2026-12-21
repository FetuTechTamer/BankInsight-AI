<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ReportIndexRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'bank_id' => ['sometimes', 'integer', 'exists:banks,id'],
            'filename_year' => ['sometimes', 'integer', 'between:2023,2025'],
            'financial_year' => ['sometimes', 'integer', 'between:2022,2025'],
            'status' => ['sometimes', 'string', 'max:40'],
            'verification_status' => ['sometimes', 'string', 'in:unavailable,pending,needs-review,verified'],
            'per_page' => ['sometimes', 'integer', 'between:1,100'],
        ];
    }
}
