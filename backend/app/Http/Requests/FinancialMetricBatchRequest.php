<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class FinancialMetricBatchRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'bank_slugs' => ['sometimes', 'array', 'min:1', 'max:3'],
            'bank_slugs.*' => ['string', 'exists:banks,slug'],
            'filename_years' => ['sometimes', 'array', 'min:1', 'max:4'],
            'filename_years.*' => ['integer', 'between:2023,2025'],
            'codes' => ['required', 'array', 'min:1', 'max:50'],
            'codes.*' => ['string', 'max:100'],
            'per_page' => ['sometimes', 'integer', 'between:1,500'],
        ];
    }
}
