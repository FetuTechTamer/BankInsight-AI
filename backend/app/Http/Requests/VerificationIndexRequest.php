<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class VerificationIndexRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'bank_id' => ['sometimes', 'integer', 'exists:banks,id'],
            'status' => ['sometimes', 'string', 'in:unavailable,pending,needs-review,verified'],
            'per_page' => ['sometimes', 'integer', 'between:1,100'],
        ];
    }
}
