<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ComparativeMetricRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'metric_code' => ['required', 'string', 'max:100'],
            'from_year' => ['required', 'integer', 'between:2022,2025'],
            'to_year' => ['required', 'integer', 'between:2022,2025', 'after_or_equal:from_year'],
            'scope' => ['sometimes', 'string', 'max:40'],
        ];
    }
}
