<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\BankResource;
use App\Models\Bank;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class BankController extends Controller
{
    public function index(): AnonymousResourceCollection
    {
        return BankResource::collection(
            Bank::query()
                ->withCount('annualReports')
                ->orderBy('name')
                ->get(),
        );
    }

    public function show(Bank $bank): BankResource
    {
        $bank->load(['annualReports' => fn ($reports) => $reports
            ->orderBy('filename_year')]);

        return new BankResource($bank);
    }
}
