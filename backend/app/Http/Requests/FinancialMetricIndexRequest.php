<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class FinancialMetricIndexRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'code' => ['sometimes', 'string', 'max:100'],
            'statement_type' => [
                'sometimes',
                'string',
                'in:financial_position,profit_or_loss,comprehensive_income,'
                    .'profit_or_loss_comprehensive_income,cash_flows,changes_in_equity,notes',
            ],
            'scope' => ['sometimes', 'string', 'max:40'],
            'verification_status' => ['sometimes', 'string', 'in:unavailable,pending,needs-review,verified'],
            'per_page' => ['sometimes', 'integer', 'between:1,100'],
        ];
    }
}
