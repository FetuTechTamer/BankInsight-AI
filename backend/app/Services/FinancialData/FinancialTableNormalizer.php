<?php

namespace App\Services\FinancialData;

use Illuminate\Support\Str;

class FinancialTableNormalizer
{
    private const STATEMENT_PATTERNS = [
        'financial_position' => '/\b(?:statements?\s+of\s+financial\s+position|balance\s+sheet)\b/i',
        'profit_or_loss' => '/\b(?:statements?\s+of\s+profit\s+or\s+loss|income\s+statement)\b/i',
        'comprehensive_income' => '/\bstatements?\s+of\s+comprehensive\s+income\b/i',
        'cash_flows' => '/\bstatements?\s+of\s+cash\s+flows\b/i',
        'changes_in_equity' => '/\bstatements?\s+of\s+changes\s+in\s+equity\b/i',
    ];

    /**
     * @param  array<string, mixed>  $page
     * @param  array<string, mixed>  $table
     * @return list<string>
     */
    public function statementTypes(array $page, array $table): array
    {
        $sources = [
            $this->firstLines((string) ($table['table_heading'] ?? ''), 8),
            $this->firstRowsText($table['rows'] ?? [], 8),
            $this->firstLines((string) ($page['text'] ?? ''), 20),
        ];
        $types = [];

        foreach ($sources as $sourceIndex => $source) {
            if ($source === '') {
                continue;
            }
            if ($sourceIndex === 2 && ! $this->hasStandaloneStatementTitle($source)) {
                continue;
            }
            if (preg_match('/\b(?:contents|independent auditor(?:\'|’)?s report|auditor(?:\'|’)?s report)\b/i', $source)) {
                continue;
            }

            $titlePosition = $this->firstStatementTitlePosition($source);
            $notesPosition = stripos($source, 'notes to the financial statements');
            if ($notesPosition !== false && ($titlePosition === null || $notesPosition < $titlePosition)) {
                continue;
            }

            $classificationSource = $sourceIndex === 2
                ? $this->standaloneStatementTitleLines($source)
                : $source;
            foreach (self::STATEMENT_PATTERNS as $type => $pattern) {
                if (preg_match($pattern, $classificationSource)) {
                    $types[$type] = true;
                }
            }
            if (preg_match(
                '/\bstatements?\s+of\s+profit\s+or\s+loss\s+and\s+(?:other\s+)?comprehensive\s+income\b/i',
                $classificationSource,
            )) {
                $types['profit_or_loss_comprehensive_income'] = true;
            }
            if (preg_match('/ytiuqE|latoT\s+ytiuqE/i', $source)) {
                $types['changes_in_equity'] = true;
            }
            if (preg_match('/cash flows from operating activities/i', $source)
                && preg_match('/cash generated from operations|cash and cash equivalents at the end/i', $source)) {
                $types['cash_flows'] = true;
            }

            if ($sourceIndex === 0 && $types) {
                break;
            }
        }
        $fullPageText = (string) ($page['text'] ?? '');
        if (($table['rows'] ?? []) === []
            && ! preg_match('/\b(?:contents|independent auditor(?:\'|’)?s report|auditor(?:\'|’)?s report)\b/i', $fullPageText)
            && preg_match('/cash flows from operating activities/i', $fullPageText)
            && preg_match('/cash generated from operations/i', $fullPageText)) {
            $types['cash_flows'] = true;
        }

        if (isset($types['profit_or_loss_comprehensive_income'])
            || (isset($types['profit_or_loss']) && isset($types['comprehensive_income']))) {
            return ['profit_or_loss_comprehensive_income'];
        }

        return array_keys($types);
    }

    public function statementExcerpt(array $page, string $statementType): string
    {
        $text = trim((string) ($page['text'] ?? ''));
        if ($text === '') {
            return '';
        }
        $pattern = match ($statementType) {
            'cash_flows' => '/cash flows from operating activities/i',
            'changes_in_equity' => '/(?:statement of changes in equity|ytiuqE)/i',
            'financial_position' => '/(?:statement of financial position|balance sheet)/i',
            'profit_or_loss' => '/(?:statement of profit or loss|income statement)/i',
            'comprehensive_income', 'profit_or_loss_comprehensive_income' => '/(?:statement of comprehensive income|other comprehensive income)/i',
            default => null,
        };
        $position = $pattern !== null && preg_match($pattern, $text, $match, PREG_OFFSET_CAPTURE)
            ? $match[0][1]
            : 0;

        return mb_substr($text, max(0, $position - 300), 4000);
    }

    /**
     * @param  array<string, mixed>  $page
     * @return list<array{
     *     statement_type: string,
     *     table_heading: string,
     *     original_units: list<string>,
     *     rows: list<list<string>>,
     *     extraction_method: string,
     *     review_required: bool,
     *     review_reasons: list<string>
     * }>
     */
    public function textFallbackTables(array $page, int $reportYear): array
    {
        $text = (string) ($page['text'] ?? '');
        if ($text === '') {
            return [];
        }

        $lines = preg_split('/\R/u', $text) ?: [];
        $years = null;
        foreach ($lines as $line) {
            if (preg_match('/^\s*(20\d{2})\s+(20\d{2})\s*$/', $line, $match)
                && (int) $match[1] === $reportYear
                && (int) $match[2] < $reportYear) {
                $years = [(int) $match[1], (int) $match[2]];
                break;
            }
        }
        if ($years === null || ! preg_match("~(ETB\\s*'\\s*000|ETB\\s*\\(\\s*000\\s*\\)|ETB|Birr)~i", $text, $unitMatch)) {
            return [];
        }

        $units = [trim($unitMatch[1])];
        $fallbacks = [];
        $profitRows = $this->textStatementRows($lines, 'profit_or_loss_comprehensive_income');
        if (count($profitRows) >= 12
            && preg_match('/\breport\s+on\s+the\s+financial\s+statements\b/i', $text)
            && ! preg_match('/\bnotes?\s+to\s+the\s+financial\s+statements\b/i', $text)) {
            $fallbacks[] = $this->textFallbackTable(
                'profit_or_loss_comprehensive_income',
                'Statement of Profit or Loss and Comprehensive Income',
                $years,
                $units,
                $profitRows,
            );
        }

        foreach ([
            'financial_position' => [
                '/^\s*(?:(?:consolidated|separate)\s+)?statement\s+of\s+financial\s+position\s*$/im',
                'Statement of Financial Position',
            ],
            'cash_flows' => [
                '/^\s*(?:(?:consolidated|separate)\s+)?statement\s+of\s+cash\s+flows\s*$/im',
                'Statement of Cash Flows',
            ],
        ] as $statementType => [$titlePattern, $title]) {
            if (! preg_match($titlePattern, $text)) {
                continue;
            }
            $rows = $this->textStatementRows($lines, $statementType);
            if (count($rows) >= 5) {
                $fallbacks[] = $this->textFallbackTable(
                    $statementType,
                    $title,
                    $years,
                    $units,
                    $rows,
                );
            }
        }

        return $fallbacks;
    }

    /**
     * @param  array<string, mixed>  $page
     * @param  array<string, mixed>  $table
     * @return array{
     *     scope: string,
     *     segment: string,
     *     column_years: array<int, int>,
     *     period_dates: array<int, string>,
     *     current_year: ?int,
     *     reporting_date: ?string,
     *     financial_year_label: ?string,
     *     unit: array{original_unit: ?string, currency: ?string, scale: ?int, normalized_unit: ?string},
     *     metrics: list<array<string, mixed>>,
     *     review_reasons: list<string>
     * }
     */
    public function normalize(array $page, array $table, int $reportYear): array
    {
        $rows = $table['rows'] ?? [];
        $rows = is_array($rows) ? $rows : [];
        $pageText = (string) ($page['text'] ?? '');
        $tableText = $this->firstLines((string) ($table['table_heading'] ?? ''), 12)
            ."\n".$this->firstRowsText($rows, 14);
        $evidenceText = $pageText."\n".$tableText;
        $columnYears = $this->columnYears($rows);
        $periodDates = $this->columnDates($rows, $columnYears);
        $currentYear = $this->explicitCurrentYear($evidenceText, $reportYear);
        $reportingDate = $this->explicitReportingDate($evidenceText);
        if ($currentYear !== null && $reportingDate !== null) {
            $periodDates[$currentYear] = $reportingDate;
        }
        $label = $this->explicitFinancialYearLabel($evidenceText);
        $unit = $this->unit(
            $tableText,
            $table['original_units'] ?? [],
            $this->firstLines($pageText, 6),
        );
        $scope = $this->scope($pageText."\n".$tableText);
        $segment = $this->segment($pageText."\n".$tableText);
        $reasons = array_values(array_filter(
            is_array($table['review_reasons'] ?? null) ? $table['review_reasons'] : [],
            'is_string',
        ));
        if (($table['review_required'] ?? false) === true && ! $reasons) {
            $reasons[] = 'extractor_marked_review_required';
        }
        if ($scope === 'unknown') {
            $reasons[] = 'statement_scope_not_explicit';
        }
        $reversedText = $this->hasReversedText($this->firstRowsText($rows, 14));
        if ($reversedText) {
            $reasons[] = 'reversed_text_layer_requires_review';
        }
        if (! $this->firstStatementTitlePosition($pageText."\n".$tableText)
            && preg_match('/cash flows from operating activities/i', $tableText)
            && preg_match('/cash generated from operations/i', $tableText)) {
            $reasons[] = 'statement_type_inferred_from_cashflow_rows';
        }

        $valueColumns = $reversedText
            ? $this->reversedValueColumns($rows)
            : $this->valueColumns($rows, $columnYears);
        $metrics = [];
        $lastLabel = null;
        foreach ($rows as $rowIndex => $row) {
            if (! is_array($row) || ! $valueColumns) {
                continue;
            }

            $cells = array_values($row);
            if ($this->isPeriodHeaderRow($cells, $valueColumns, $columnYears)) {
                continue;
            }
            $rawValues = [];
            foreach ($valueColumns as $columnIndex) {
                $rawValues[$columnIndex] = $cells[$columnIndex] ?? null;
            }
            $hasValue = false;
            foreach ($rawValues as $rawValue) {
                if ($this->valueKind($rawValue) !== 'blank') {
                    $hasValue = true;
                    break;
                }
            }
            if (! $hasValue) {
                continue;
            }

            $rowLabel = $this->rowLabel($cells, $valueColumns);
            $sourceLine = null;
            if ($rowLabel === '') {
                $sourceLine = $this->sourceLineForValues($pageText, $rawValues);
                $rowLabel = $sourceLine === null
                    ? ''
                    : $this->labelFromSourceLine($sourceLine, $rawValues);
            }
            if ($rowLabel !== '') {
                $lastLabel = $rowLabel;
            } elseif ($lastLabel !== null) {
                $rowLabel = $lastLabel.' (continued row '.($rowIndex + 1).')';
            } else {
                $rowLabel = 'Unlabeled row '.($rowIndex + 1);
            }
            $metricName = $rowLabel;
            if (mb_strlen($metricName) > 255) {
                $metricName = mb_substr($metricName, 0, 252).'...';
                $reasons[] = 'metric_label_exceeds_storage_length';
            }

            $rowReview = mb_strlen($rowLabel) > 255
                || $rowLabel === 'Unlabeled row '.($rowIndex + 1)
                || $this->looksLikeSectionHeading($rowLabel);
            foreach ($valueColumns as $columnIndex) {
                $rawValue = $cells[$columnIndex] ?? null;
                $kind = $this->valueKind($rawValue);
                if ($kind === 'blank' && ! $hasValue) {
                    continue;
                }

                $parsed = $this->parseNumber($rawValue);
                $periodYear = $columnYears[$columnIndex] ?? null;
                $metricReview = $rowReview
                    || $kind === 'text'
                    || $scope === 'unknown'
                    || $periodYear === null;
                $metrics[] = [
                    'row_index' => $rowIndex,
                    'column_index' => $columnIndex,
                    'column_label' => $this->columnLabel($rows, $columnIndex, $columnYears),
                    'metric_name' => $metricName,
                    'metric_code' => $this->metricCode($metricName),
                    'original_value_text' => is_scalar($rawValue) ? (string) $rawValue : null,
                    'original_value' => $parsed['value'],
                    'value_kind' => $kind,
                    'period_year' => $periodYear,
                    'is_comparative' => $periodYear !== null && $periodYear < $reportYear,
                    'unit' => $unit,
                    'normalized_value' => $parsed['value'] === null || $unit['scale'] === null
                        ? null
                        : $this->scaleDecimal($parsed['value'], $unit['scale']),
                    'normalized_unit' => $parsed['value'] === null ? null : $unit['normalized_unit'],
                    'currency' => $unit['currency'],
                    'verification_status' => $metricReview || $reasons ? 'needs-review' : 'pending',
                    'source_excerpt' => $sourceLine ?? implode(' | ', array_map(
                        static fn ($value): string => is_scalar($value) ? (string) $value : '',
                        $cells,
                    )),
                    'review_required' => $metricReview || (bool) $reasons,
                ];
            }
        }
        if ($reversedText) {
            foreach ($metrics as &$metric) {
                $metric['original_value'] = null;
                $metric['normalized_value'] = null;
                $metric['normalized_unit'] = null;
                $metric['value_kind'] = 'text';
                $metric['metric_code'] = 'unverified_reversed_source';
                $metric['verification_status'] = 'needs-review';
                $metric['review_required'] = true;
            }
            unset($metric);
        }

        return [
            'scope' => $scope,
            'segment' => $segment,
            'column_years' => $columnYears,
            'period_dates' => $periodDates,
            'current_year' => $currentYear,
            'reporting_date' => $reportingDate,
            'financial_year_label' => $label,
            'unit' => $unit,
            'metrics' => $metrics,
            'review_reasons' => array_values(array_unique($reasons)),
        ];
    }

    /**
     * @param  array<mixed>  $rows
     * @return array<int, int>
     */
    private function columnYears(array $rows): array
    {
        $years = [];
        foreach (array_slice($rows, 0, 12) as $row) {
            if (! is_array($row)) {
                continue;
            }
            foreach ($row as $columnIndex => $cell) {
                if (! is_string($cell)) {
                    continue;
                }
                $rangeEndYear = $this->financialYearRangeEnd($cell);
                if ($rangeEndYear !== null) {
                    $years[$columnIndex] = $rangeEndYear;

                    continue;
                }
                if (! preg_match(
                    '/^\s*(?:(?:as\s+at|year\s+ended)\s+)?(?:\d{1,2}\s+[A-Za-z]+\s+)?'
                    .'(?:FY\s*)?(?:19|20)\d{2}\s*$/i',
                    $cell,
                )) {
                    continue;
                }
                preg_match_all('/\b(?:19|20)\d{2}\b/', $cell, $matches);
                $unique = array_values(array_unique(array_map('intval', $matches[0] ?? [])));
                if (count($unique) === 1 && $unique[0] >= 1900 && $unique[0] <= 2150) {
                    $years[$columnIndex] = $unique[0];
                }
            }
        }

        return $years;
    }

    /**
     * @param  array<mixed>  $rows
     * @param  array<int, int>  $columnYears
     * @return list<int>
     */
    private function valueColumns(array $rows, array $columnYears): array
    {
        $width = 0;
        foreach ($rows as $row) {
            if (is_array($row)) {
                $width = max($width, count($row));
            }
        }

        $notesColumns = [];
        foreach (array_slice($rows, 0, 10) as $row) {
            if (! is_array($row)) {
                continue;
            }
            foreach ($row as $index => $cell) {
                if (is_string($cell) && preg_match('/^\s*notes?\s*$/i', $cell)) {
                    $notesColumns[$index] = true;
                }
            }
        }

        $counts = [];
        for ($column = 0; $column < $width; $column++) {
            if (isset($notesColumns[$column])) {
                continue;
            }
            foreach ($rows as $row) {
                if (! is_array($row)) {
                    continue;
                }
                $kind = $this->valueKind($row[$column] ?? null);
                if ($kind === 'reported' || $kind === 'dash') {
                    $counts[$column] = ($counts[$column] ?? 0) + 1;
                }
            }
        }

        if ($columnYears) {
            return array_values(array_intersect(
                array_map('intval', array_keys($columnYears)),
                array_map('intval', array_keys($counts)),
            ));
        }

        return array_values(array_map(
            'intval',
            array_keys(array_filter($counts, static fn (int $count): bool => $count >= 2)),
        ));
    }

    /**
     * @param  list<string>  $lines
     * @return list<array{0: string, 1: string, 2: string}>
     */
    private function textStatementRows(array $lines, string $statementType): array
    {
        $rows = [];
        $collecting = false;
        $pendingLabel = null;

        foreach ($lines as $line) {
            if ($statementType === 'financial_position'
                && preg_match('/\bstatement\s+of\s+financial\s+position\b/i', $line)) {
                $collecting = true;
                continue;
            }
            if ($statementType === 'cash_flows'
                && preg_match('/\bstatement\s+of\s+cash\s+flows\b/i', $line)) {
                $collecting = true;
                continue;
            }
            if ($statementType !== 'profit_or_loss_comprehensive_income' && ! $collecting) {
                continue;
            }
            if ($collecting && preg_match('/^\s*(?:the financial statements on pages|the notes on pages)\b/i', $line)) {
                break;
            }

            $segments = preg_split(
                '/(?<=\))\s+(?=[A-Z][a-z])|(?<=\d{3})\s+(?=[A-Z][a-z])/u',
                trim($line),
                -1,
                PREG_SPLIT_NO_EMPTY,
            ) ?: [];
            if ($statementType === 'profit_or_loss_comprehensive_income') {
                $rowLabelPattern = '/(?=(?:net interest income|net fees and commission income|'
                    .'(?<!net )fees and commission income|fees and commission expense|'
                    .'(?<!net )interest income|interest expense|other operating income|'
                    .'\(loss\) on foreign exchange|'
                    .'total operating income|loans impairment charge|impairment charge on IFB '
                    .'financing|impairment losses on other financial assets|net operating income|'
                    .'employee benefits expenses|other operating expenses|profit before income tax|'
                    .'income tax expense|profit for the year|remeasurement gain|deferred tax'
                    .'(?: \(expense\))?|total comprehensive income|basic EPS|diluted EPS)\b)/i';
                $segments = array_merge(...array_map(
                    static fn (string $segment): array => preg_split(
                        $rowLabelPattern,
                        $segment,
                        -1,
                        PREG_SPLIT_NO_EMPTY,
                    ) ?: [],
                    $segments,
                ));
            }
            foreach ($segments as $segment) {
                $parsed = $this->parseTextFinancialRow($segment);
                if ($parsed === null) {
                    if ($statementType === 'profit_or_loss_comprehensive_income'
                        && $this->isProfitOrLossRowLabel($segment)) {
                        $pendingLabel = $this->cleanTextRowLabel($segment);
                    } elseif ($pendingLabel !== null
                        && preg_match('/^\s*[\d(–—−-]/u', $segment)) {
                        $parsed = $this->parseTextFinancialRow($pendingLabel.' '.$segment);
                        if ($parsed !== null) {
                            $pendingLabel = null;
                        }
                    }
                    if ($parsed === null) {
                        continue;
                    }
                }

                [$label, $currentValue, $comparativeValue] = $parsed;
                if (preg_match('/^(?:notes?|ETB|Birr)\b/i', $label)) {
                    continue;
                }
                if ($statementType === 'profit_or_loss_comprehensive_income'
                    && ! $this->isProfitOrLossRowLabel($label)) {
                    continue;
                }
                $rows[] = [$label, $currentValue, $comparativeValue];
            }
        }

        return $rows;
    }

    /**
     * @return array{0: string, 1: string, 2: string}|null
     */
    private function parseTextFinancialRow(string $line): ?array
    {
        $number = '(?:\(\s*[+-]?\s*(?:\d{1,3}(?:\s*,\s*\d{3})+|\d+)(?:\.\d+)?\s*\)'
            .'|[+-]?\s*(?:\d{1,3}(?:\s*,\s*\d{3})+|\d+)(?:\.\d+)?|[-–—−])';
        $line = trim($line);
        preg_match_all('/(?<![\w])'.$number.'(?![\w])/u', $line, $matches, PREG_OFFSET_CAPTURE);
        $tokens = $matches[0] ?? [];
        if (count($tokens) < 2) {
            return null;
        }

        $amountIndexes = [];
        foreach ($tokens as $index => $token) {
            $raw = $token[0];
            $digits = preg_replace('/\D/', '', $raw) ?? '';
            if (str_contains($raw, ',') || preg_match('/^[-–—−]$/u', trim($raw))
                || strlen($digits) >= 4) {
                $amountIndexes[] = $index;
            }
        }
        $indexes = count($amountIndexes) >= 2
            ? array_slice($amountIndexes, -2)
            : [count($tokens) - 2, count($tokens) - 1];
        [$firstIndex, $secondIndex] = $indexes;
        $firstToken = $tokens[$firstIndex];
        $secondToken = $tokens[$secondIndex];
        $labelEnd = $firstToken[1];
        $firstValue = trim($firstToken[0]);
        $secondValue = trim($secondToken[0]);

        $previousToken = $tokens[$firstIndex - 1] ?? null;
        if ($previousToken !== null
            && preg_match('/^[1-9]$/', trim($previousToken[0]))
            && trim(substr(
                $line,
                $previousToken[1] + strlen($previousToken[0]),
                $firstToken[1] - ($previousToken[1] + strlen($previousToken[0])),
            )) === ''
            && $this->startsWithTwoDigitGroup($firstValue)) {
            $labelBeforeSplit = trim(substr($line, 0, $previousToken[1]));
            if (in_array(
                Str::lower(trim(preg_replace('/\s+/u', ' ', $labelBeforeSplit) ?? $labelBeforeSplit)),
                ['total assets', 'total liabilities', 'total equity', 'total liabilities and equity'],
                true,
            )) {
                $firstValue = trim($previousToken[0]).' '.$firstValue;
                $labelEnd = $previousToken[1];
            }
        }

        $previousValueToken = $tokens[$secondIndex - 1] ?? null;
        if ($previousValueToken !== null
            && $secondIndex - 1 > $firstIndex
            && preg_match('/^[1-9]$/', trim($previousValueToken[0]))
            && trim(substr(
                $line,
                $previousValueToken[1] + strlen($previousValueToken[0]),
                $secondToken[1] - ($previousValueToken[1] + strlen($previousValueToken[0])),
            )) === ''
            && $this->startsWithTwoDigitGroup($secondValue)) {
            $secondValue = trim($previousValueToken[0]).' '.$secondValue;
        }

        $label = $this->cleanTextRowLabel(substr($line, 0, $labelEnd));
        if ($label === '') {
            return null;
        }

        return [$label, $firstValue, $secondValue];
    }

    private function cleanTextRowLabel(string $label): string
    {
        $label = preg_replace(
            '/\s+\d{1,3}(?:\([a-z]\))?(?:\s*,\s*\d{1,3}(?:\([a-z]\))?)*\s*$/i',
            '',
            trim($label),
        ) ?? trim($label);

        return trim(preg_replace('/\s+/u', ' ', $label) ?? $label);
    }

    private function startsWithTwoDigitGroup(string $value): bool
    {
        $value = preg_replace('/\s+(?=,)/u', '', trim($value)) ?? trim($value);

        return preg_match('/^\(?\s*[+-]?\s*\d{2}\s*,/', $value) === 1;
    }

    private function isProfitOrLossRowLabel(string $label): bool
    {
        return preg_match(
            '/^(?:interest income|interest expense|net interest income|fees and commission '
                .'(?:income|expense)|net fees and commission income|other operating income|'
                .'(?:\(loss\)\s+on\s+)?foreign exchange|total operating income|loans impairment '
                .'charge|impairment charge on IFB financing|impairment losses on other financial '
                .'assets|net operating income|employee benefits expenses|other operating expenses|'
                .'profit before income tax|income tax expense|profit for the year|'
                .'remeasurement gain|deferred tax(?: \(expense\))?|total comprehensive income|'
                .'basic EPS|diluted EPS)(?:\b|\s|$)/i',
            trim($label),
        ) === 1;
    }

    /**
     * @param  array{0: int, 1: int}  $years
     * @param  list<string>  $units
     * @param  list<array{0: string, 1: string, 2: string}>  $rows
     * @return array<string, mixed>
     */
    private function textFallbackTable(
        string $statementType,
        string $heading,
        array $years,
        array $units,
        array $rows,
    ): array {
        return [
            'statement_type' => $statementType,
            'table_heading' => $heading.' (recovered from page text)',
            'original_units' => $units,
            'rows' => array_merge(
                [['Particulars', (string) $years[0], (string) $years[1]]],
                $rows,
            ),
            'extraction_method' => 'statement_text_fallback',
            'review_required' => true,
            'review_reasons' => ['pdfplumber_table_structure_incomplete', 'text_fallback_requires_review'],
        ];
    }

    /**
     * @param  array<mixed>  $rows
     * @return list<int>
     */
    private function reversedValueColumns(array $rows): array
    {
        $counts = [];
        $columnCount = 0;
        foreach ($rows as $row) {
            if (is_array($row)) {
                $columnCount = max($columnCount, count($row));
            }
        }

        for ($column = 0; $column < $columnCount; $column++) {
            foreach ($rows as $row) {
                if (! is_array($row) || ! is_scalar($row[$column] ?? null)) {
                    continue;
                }
                $reversed = strrev((string) $row[$column]);
                if (in_array($this->valueKind($reversed), ['reported', 'dash'], true)) {
                    $counts[$column] = ($counts[$column] ?? 0) + 1;
                }
            }
        }

        return array_values(array_map(
            'intval',
            array_keys(array_filter($counts, static fn (int $count): bool => $count >= 2)),
        ));
    }

    /**
     * @param  array<mixed>  $rows
     * @param  array<int, int>  $columnYears
     * @return array<int, string>
     */
    private function columnDates(array $rows, array $columnYears): array
    {
        $dates = [];
        foreach (array_slice($rows, 0, 12) as $row) {
            if (! is_array($row)) {
                continue;
            }
            foreach ($row as $columnIndex => $cell) {
                if (! isset($columnYears[$columnIndex]) || ! is_string($cell)) {
                    continue;
                }
                $date = $this->parseDate($cell);
                if ($date !== null && (int) substr($date, 0, 4) === $columnYears[$columnIndex]) {
                    $dates[$columnYears[$columnIndex]] = $date;
                }
            }
        }

        return $dates;
    }

    /**
     * @param  array<mixed>  $cells
     * @param  list<int>  $valueColumns
     */
    private function rowLabel(array $cells, array $valueColumns): string
    {
        $labels = [];
        foreach ($cells as $index => $cell) {
            if (in_array($index, $valueColumns, true) || ! is_scalar($cell)) {
                continue;
            }
            $text = trim((string) $cell);
            if ($text === '' || $this->valueKind($text) === 'reported' || $this->isHeaderCell($text)) {
                continue;
            }
            $labels[] = $text;
        }

        return trim(preg_replace('/\s+/u', ' ', implode(' ', $labels)) ?? implode(' ', $labels));
    }

    private function isHeaderCell(string $text): bool
    {
        return preg_match(
            '/^\s*(?:notes?|description|particulars|amount|item|etb|birr|'
            .'19\d{2}|20\d{2}|(?:as\s+at\s+)?\d{1,2}\s+[a-z]+\s+(?:19|20)\d{2})\s*$/i',
            $text,
        ) === 1;
    }

    /**
     * @param  array<int, mixed>  $values
     */
    private function sourceLineForValues(string $pageText, array $values): ?string
    {
        $tokens = [];
        foreach ($values as $value) {
            if ($this->valueKind($value) !== 'reported') {
                continue;
            }
            $parsed = $this->parseNumber($value);
            if ($parsed['value'] !== null) {
                $tokens[] = $parsed['value'];
            }
        }
        if (! $tokens) {
            return null;
        }

        foreach (preg_split('/\R/u', $pageText) ?: [] as $line) {
            $lineValues = [];
            preg_match_all(
                '/(?<![\w])(?:\(\s*[+-]?\s*\d[\d, ]*(?:\.\d+)?\s*\)|'
                .'[+-]?\s*\d[\d, ]*(?:\.\d+)?|[-–—−])(?![\w])/u',
                $line,
                $matches,
            );
            foreach ($matches[0] ?? [] as $match) {
                $parsed = $this->parseNumber($match);
                if ($parsed['value'] !== null) {
                    $lineValues[] = $parsed['value'];
                }
            }
            if ($lineValues && count(array_diff($tokens, $lineValues)) === 0) {
                return trim($line);
            }
        }

        return null;
    }

    /**
     * @param  array<int, mixed>  $values
     */
    private function labelFromSourceLine(string $line, array $values): string
    {
        $positions = [];
        foreach ($values as $value) {
            if ($this->valueKind($value) !== 'reported' || ! is_scalar($value)) {
                continue;
            }
            $raw = preg_quote(trim((string) $value), '/');
            if ($raw !== '' && preg_match('/'.$raw.'/', $line, $match, PREG_OFFSET_CAPTURE)) {
                $positions[] = $match[0][1];
            }
        }
        if (! $positions) {
            return '';
        }

        $label = trim(substr($line, 0, min($positions)));
        $label = preg_replace(
            '/\s+\d+(?:\([a-z]\))?(?:\s*[,;]\s*\d+(?:\([a-z]\))?)*\s*$/i',
            '',
            $label,
        ) ?? $label;

        return trim(preg_replace('/\s+/u', ' ', $label) ?? $label);
    }

    /**
     * @param  array<mixed>  $rows
     * @param  array<int, int>  $columnYears
     */
    private function columnLabel(array $rows, int $columnIndex, array $columnYears): string
    {
        foreach (array_slice($rows, 0, 12) as $row) {
            $cell = is_array($row) ? trim((string) ($row[$columnIndex] ?? '')) : '';
            if ($cell !== '' && ($this->isHeaderCell($cell)
                || $this->financialYearRangeEnd($cell) !== null
                || preg_match('/\b(?:19|20)\d{2}\b/', $cell))) {
                return $cell;
            }
        }
        if (isset($columnYears[$columnIndex])) {
            return (string) $columnYears[$columnIndex];
        }

        return 'Column '.($columnIndex + 1);
    }

    private function valueKind(mixed $value): string
    {
        if ($value === null || (is_string($value) && trim($value) === '')) {
            return 'blank';
        }
        if (! is_scalar($value)) {
            return 'text';
        }
        $text = trim(str_replace(["\u{00A0}", "\u{2009}", "\u{202F}"], ' ', (string) $value));
        if (preg_match('/^(?:-|–|—|−)$/u', $text)) {
            return 'dash';
        }

        return $this->parseNumber($text)['value'] !== null ? 'reported' : 'text';
    }

    /**
     * @param  array<mixed>  $cells
     * @param  list<int>  $valueColumns
     * @param  array<int, int>  $columnYears
     */
    private function isPeriodHeaderRow(array $cells, array $valueColumns, array $columnYears): bool
    {
        if (! $valueColumns) {
            return false;
        }

        foreach ($valueColumns as $columnIndex) {
            $cell = trim((string) ($cells[$columnIndex] ?? ''));
            $date = $this->parseDate($cell);
            $cellYear = $this->financialYearRangeEnd($cell)
                ?? (preg_match('/^(?:FY\s*)?(19|20)\d{2}$/i', $cell)
                    ? (int) preg_replace('/\D/', '', $cell)
                    : ($date === null ? null : (int) substr($date, 0, 4)));
            if (! isset($columnYears[$columnIndex])
                || $cellYear !== $columnYears[$columnIndex]) {
                return false;
            }
        }

        return true;
    }

    private function financialYearRangeEnd(string $cell): ?int
    {
        if (! preg_match(
            '~^\s*(?:FY\s*)?((?:19|20)\d{2})\s*[/\-]\s*((?:19|20)?\d{2})'
                .'(?:\s*(?:FY|financial\s+year))?(?:\s*\([^)]*\))?\s*$~i',
            $cell,
            $range,
        )) {
            return null;
        }

        $startYear = (int) $range[1];
        $endLabel = $range[2];
        $endYear = strlen($endLabel) === 2
            ? (int) (substr((string) $startYear, 0, 2).$endLabel)
            : (int) $endLabel;

        return $endYear >= 1900 && $endYear <= 2150 && $endYear > $startYear
            ? $endYear
            : null;
    }

    /**
     * @return array{value: ?string}
     */
    private function parseNumber(mixed $value): array
    {
        if (! is_scalar($value)) {
            return ['value' => null];
        }
        $text = trim(str_replace(["\u{00A0}", "\u{2009}", "\u{202F}"], ' ', (string) $value));
        $negative = str_starts_with($text, '(') && str_ends_with($text, ')');
        if ($negative) {
            $text = trim(substr($text, 1, -1));
        }
        $text = preg_replace('/\s+(?=,)/u', '', $text) ?? $text;
        if (preg_match('/^([+-]?\d)\s+(\d{2,3}(?:,\d{3})+(?:\.\d+)?)$/', $text, $splitGroup)) {
            $text = $splitGroup[1].$splitGroup[2];
        }
        if (! preg_match('/^[+-]?\d+(?:[ ,]\d{3})*(?:\.\d+)?$/', $text)) {
            return ['value' => null];
        }

        $number = str_replace([' ', ','], '', $text);
        if ($negative && ! str_starts_with($number, '-')) {
            $number = '-'.$number;
        }

        return ['value' => $number];
    }

    /**
     * @param  array<mixed>  $originalUnits
     * @return array{original_unit: ?string, currency: ?string, scale: ?int, normalized_unit: ?string}
     */
    private function unit(string $tableText, array $originalUnits, string $pageHeading): array
    {
        $tableUnit = $this->parseUnitEvidence($tableText);
        if ($tableUnit['scale'] > 1 || $tableUnit['normalized_unit'] === '%') {
            return $tableUnit;
        }

        $headingUnit = $this->parseUnitEvidence($pageHeading);
        if ($headingUnit['scale'] > 1 || $headingUnit['normalized_unit'] === '%') {
            return $headingUnit;
        }
        if ($tableUnit['original_unit'] !== null) {
            return $tableUnit;
        }

        $uniqueOriginalUnits = array_values(array_unique(array_map('strval', $originalUnits)));
        if (count($uniqueOriginalUnits) === 1) {
            $originalUnit = $this->parseUnitEvidence($uniqueOriginalUnits[0]);
            if ($originalUnit['original_unit'] !== null) {
                return $originalUnit;
            }
        }

        if ($headingUnit['original_unit'] !== null) {
            return $headingUnit;
        }
        if (preg_match('/\b(ETB|Birr|USD|EUR)\b/i', $pageHeading, $match)) {
            $currency = strtoupper($match[1]) === 'BIRR' ? 'ETB' : strtoupper($match[1]);

            return [
                'original_unit' => $match[1],
                'currency' => $currency,
                'scale' => 1,
                'normalized_unit' => $currency,
            ];
        }

        return [
            'original_unit' => $uniqueOriginalUnits
                ? implode(', ', $uniqueOriginalUnits)
                : $tableUnit['original_unit'],
            'currency' => $tableUnit['currency'],
            'scale' => null,
            'normalized_unit' => $tableUnit['normalized_unit'],
        ];
    }

    /**
     * @return array{original_unit: ?string, currency: ?string, scale: ?int, normalized_unit: ?string}
     */
    private function parseUnitEvidence(string $text): array
    {
        $explicit = null;
        $currency = null;
        $scale = null;
        $normalizedUnit = null;

        if (preg_match('/\b(ETB|Birr|USD|EUR)\s*[\'’]?\s*000s?\b/i', $text, $match)) {
            $explicit = trim($match[0]);
            $currency = strtoupper($match[1]) === 'BIRR' ? 'ETB' : strtoupper($match[1]);
            $scale = 1000;
        } elseif (preg_match('/\b(?:in\s+)?thousands?\s+(?:of\s+)?(ETB|Birr|USD|EUR)\b/i', $text, $match)) {
            $explicit = trim($match[0]);
            $currency = strtoupper($match[1]) === 'BIRR' ? 'ETB' : strtoupper($match[1]);
            $scale = 1000;
        } elseif (preg_match(
            '/\b(?:Mn|M)\.?\s*(ETB|Birr|USD|EUR)\b|\b(ETB|Birr|USD|EUR)\s*(?:in\s+)?(?:Mn|M)\.?\b/i',
            $text,
            $match,
        )) {
            $explicit = trim($match[0]);
            $unitCurrency = $match[1] ?: $match[2];
            $currency = strtoupper($unitCurrency) === 'BIRR' ? 'ETB' : strtoupper($unitCurrency);
            $scale = 1000000;
        } elseif (preg_match('/\b(ETB|Birr|USD|EUR)\s*(?:in\s+)?millions?\b|\bin\s+millions?\s+(?:of\s+)?(ETB|Birr|USD|EUR)\b/i', $text, $match)) {
            $explicit = trim($match[0]);
            $unitCurrency = $match[1] ?: $match[2];
            $currency = strtoupper($unitCurrency) === 'BIRR' ? 'ETB' : strtoupper($unitCurrency);
            $scale = 1000000;
        } elseif (preg_match('/\b(ETB|Birr|USD|EUR)\s*(?:in\s+)?billions?\b|\bin\s+billions?\s+(?:of\s+)?(ETB|Birr|USD|EUR)\b/i', $text, $match)) {
            $explicit = trim($match[0]);
            $unitCurrency = $match[1] ?: $match[2];
            $currency = strtoupper($unitCurrency) === 'BIRR' ? 'ETB' : strtoupper($unitCurrency);
            $scale = 1000000000;
        } elseif (preg_match('/\b(ETB|Birr|USD|EUR)\b/i', $text, $match)) {
            $explicit = $match[1];
            $currency = strtoupper($match[1]) === 'BIRR' ? 'ETB' : strtoupper($match[1]);
            $scale = 1;
        } elseif (preg_match('/(?:percent|percentage|%)/i', $text)) {
            $explicit = '%';
            $scale = 1;
            $normalizedUnit = '%';
        }

        if ($currency !== null) {
            $normalizedUnit = $currency;
        }

        return [
            'original_unit' => $explicit,
            'currency' => $currency,
            'scale' => $scale,
            'normalized_unit' => $normalizedUnit,
        ];
    }

    private function scope(string $text): string
    {
        if (preg_match('/\bconsolidated\b|detadilosnoc/i', $text)) {
            return 'consolidated';
        }
        if (preg_match('/\bseparate\b|etarapes/i', $text)) {
            return 'separate';
        }

        return 'unknown';
    }

    private function hasReversedText(string $text): bool
    {
        return preg_match('/ytiuqE|AIPOIHTE/i', $text) === 1;
    }

    private function hasStandaloneStatementTitle(string $text): bool
    {
        return $this->standaloneStatementTitleLines($text) !== '';
    }

    private function standaloneStatementTitleLines(string $text): string
    {
        $matches = [];
        foreach (array_slice(preg_split('/\R/u', $text) ?: [], 0, 12) as $line) {
            if (preg_match(
                '/^\s*(?:(?:consolidated|separate)\s+)?'
                    .'(?:statements?\s+of\s+(?:financial\s+position|profit\s+or\s+loss|'
                    .'comprehensive\s+income|cash\s+flows|changes\s+in\s+equity)|'
                    .'balance\s+sheet|income\s+statement)\b/i',
                $line,
            )) {
                $matches[] = $line;
            }
        }

        return implode("\n", $matches);
    }

    private function segment(string $text): string
    {
        if (preg_match('/\bsegment\s*[:\-]\s*([A-Za-z][A-Za-z0-9 &\/-]{1,60})/i', $text, $match)) {
            return Str::limit(trim($match[1]), 80, '');
        }

        return 'unspecified';
    }

    private function explicitCurrentYear(string $text, int $reportYear): ?int
    {
        if (preg_match(
            '/\b(?:as\s+at|year\s+ended|year\s+ending|ended)\s+\d{1,2}\s+[A-Za-z]+\s+(20\d{2})\b/i',
            $text,
            $match,
        )) {
            return (int) $match[1];
        }
        if (preg_match('/\b(?:as\s+at|year\s+ended)[^\r\n]{0,80}\b(20\d{2})\b/i', $text, $match)) {
            return (int) $match[1];
        }

        return null;
    }

    private function explicitReportingDate(string $text): ?string
    {
        if (! preg_match(
            '/\b(?:as\s+at|year\s+ended|ended)\s+(\d{1,2}\s+[A-Za-z]+\s+\d{4})\b/i',
            $text,
            $match,
        )) {
            return null;
        }

        return $this->parseDate($match[1]);
    }

    private function parseDate(string $text): ?string
    {
        foreach (['!j F Y', '!j M Y'] as $format) {
            $date = \DateTimeImmutable::createFromFormat($format, trim($text));
            if ($date !== false) {
                return $date->format('Y-m-d');
            }
        }

        return null;
    }

    private function explicitFinancialYearLabel(string $text): ?string
    {
        if (preg_match('~\b((?:19|20)\d{2}\s*[/\-]\s*\d{2,4})\b~', $text, $match)) {
            return preg_replace('/\s+/', '', $match[1]);
        }

        return null;
    }

    private function metricCode(string $label): string
    {
        $normalized = Str::lower(preg_replace('/[^a-z0-9]+/i', ' ', $label) ?? $label);

        $known = [
            'total_assets' => '/\btotal assets?\b/',
            'total_liabilities' => '/\btotal liabilities\b/',
            'total_equity' => '/\btotal equity\b/',
            'profit_after_tax' => '/\b(?:profit after tax|profit for (?:the )?(?:year|period)|net profit)\b/',
            'profit_before_tax' => '/\bprofit before tax\b/',
            'net_interest_income' => '/\bnet interest income\b/',
            'interest_earning_assets' => '/\binterest[- ]earning assets?\b/',
            'non_interest_income' => '/\bnon[- ]interest income\b/',
            'non_interest_expense' => '/\bnon[- ]interest expenses?\b/',
            'interest_income' => '/\binterest income\b/',
            'interest_expense' => '/\binterest expense\b/',
            'total_deposits' => '/\b(?:customer )?deposits\b/',
            'gross_loans' => '/\b(?:gross )?loans and advances\b/',
            'non_performing_loans' => '/\bnon[- ]performing loans?\b|\bnpl\b/',
            'total_capital' => '/\btotal capital\b/',
            'risk_weighted_assets' => '/\brisk weighted assets?\b/',
            'liquid_assets' => '/\bliquid assets?\b/',
            'operating_income' => '/\boperating income\b/',
            'operating_expenses' => '/\boperating expenses?\b/',
        ];
        foreach ($known as $code => $pattern) {
            if (preg_match($pattern, $normalized)) {
                return $code;
            }
        }

        return Str::limit(Str::slug($normalized, '_'), 180, '');
    }

    private function looksLikeSectionHeading(string $label): bool
    {
        return preg_match('/^(?:assets?|liabilities|equity|income|expenses?|cash flows?)$/i', trim($label)) === 1;
    }

    private function scaleDecimal(string $value, int $scale): string
    {
        if ($scale === 1) {
            return $value;
        }

        $negative = str_starts_with($value, '-');
        $unsigned = ltrim($value, '+-');
        [$integer, $fraction] = array_pad(explode('.', $unsigned, 2), 2, '');
        $digits = $integer.$fraction;
        $point = strlen($integer);
        while ($digits !== '' && $digits[0] === '0') {
            $digits = substr($digits, 1);
            $point--;
        }
        if ($digits === '') {
            return '0';
        }
        $point += (int) log10($scale);
        if ($point >= strlen($digits)) {
            $scaled = $digits.str_repeat('0', $point - strlen($digits));
        } elseif ($point <= 0) {
            $scaled = '0.'.str_repeat('0', -$point).$digits;
        } else {
            $scaled = substr($digits, 0, $point).'.'.substr($digits, $point);
        }
        if (str_contains($scaled, '.')) {
            $scaled = rtrim(rtrim($scaled, '0'), '.');
        }

        return ($negative ? '-' : '').$scaled;
    }

    private function firstLines(string $text, int $limit): string
    {
        return implode("\n", array_slice(preg_split('/\R/u', $text) ?: [], 0, $limit));
    }

    /**
     * @param  array<mixed>  $rows
     */
    private function firstRowsText(array $rows, int $limit): string
    {
        $lines = [];
        foreach (array_slice($rows, 0, $limit) as $row) {
            if (is_array($row)) {
                $lines[] = implode(' ', array_map(
                    static fn ($cell): string => is_scalar($cell) ? (string) $cell : '',
                    $row,
                ));
            }
        }

        return implode("\n", $lines);
    }

    private function firstStatementTitlePosition(string $text): ?int
    {
        $positions = [];
        foreach (self::STATEMENT_PATTERNS as $pattern) {
            if (preg_match($pattern, $text, $match, PREG_OFFSET_CAPTURE)) {
                $positions[] = $match[0][1];
            }
        }

        return $positions ? min($positions) : null;
    }
}
