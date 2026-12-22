
"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  FileCheck2,
  Landmark,
  SearchCheck,
  ShieldCheck,
  Sun,
  Moon,
  TrendingUp,
} from "lucide-react";

import {
  fetchMetricBatch,
} from "@/services/financial-api";

import type {
  FinancialMetric,
  FinancialYear,
} from "@/types";

import { useFinancialData } from "@/components/layout/financial-data-provider";
import { ApiError, ApiLoading } from "@/components/ui/api-state";

const preferenceKey = "bankinsight-preferences";

type Theme = "light" | "dark";

const years: FinancialYear[] = [2023, 2024, 2025];

const chartOptions = [
  {
    label: "Total Assets",
    code: "total-assets",
    apiCode: "total_assets",
    unit: "ETB million",
  },
  {
    label: "Net Profit After Tax",
    code: "profit-after-tax",
    apiCode: "profit_after_tax",
    unit: "ETB million",
  },
  {
    label: "Customer Deposits",
    code: "customer-deposits",
    apiCode: "total_deposits",
    unit: "ETB million",
  },
  {
    label: "Loans and Advances",
    code: "loans-and-advances",
    apiCode: "gross_loans",
    unit: "ETB million",
  },
] as const;

type ChartMetricCode = (typeof chartOptions)[number]["code"];

const features = [
  {
    icon: FileCheck2,
    title: "Trace every figure",
    description:
      "Explore financial figures with their original report, statement, page, reporting period and unit.",
  },
  {
    icon: SearchCheck,
    title: "Compare banks accurately",
    description:
      "Analyze financial indicators across banks and years using consistent definitions and reporting periods.",
  },
  {
    icon: ShieldCheck,
    title: "Trust the evidence",
    description:
      "Every figure retains its source. Pending and unverified values remain clearly identified.",
  },
];

function formatValue(value: number): string {
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 2,
  }).format(value);
}

function getBestMetric(
  metrics: FinancialMetric[],
  bankId: string,
  metricCode: string,
  year: FinancialYear
): FinancialMetric | undefined {
  return metrics
    .filter(
      (metric) =>
        metric.bankId === bankId &&
        metric.metricCode === metricCode &&
        metric.periodYear === year &&
        !metric.isComparative &&
        metric.normalizedValue !== null &&
        metric.normalizedUnit === "ETB"
    )
    .sort((a, b) => {
      // Prefer consolidated figures.
      const scopeA = a.statementScope === "consolidated" ? 1 : 0;
      const scopeB = b.statementScope === "consolidated" ? 1 : 0;

      if (scopeA !== scopeB) return scopeB - scopeA;

      // Prefer verified figures.
      const statusA = a.verificationStatus === "verified" ? 1 : 0;
      const statusB = b.verificationStatus === "verified" ? 1 : 0;

      if (statusA !== statusB) return statusB - statusA;

      // Prefer figures with source references.
      return b.sourceReferenceIds.length - a.sourceReferenceIds.length;
    })[0];
}

export default function LandingPage() {
  const { banks, reports, loading, error, reload } = useFinancialData();

  const [theme, setTheme] = useState<Theme>("light");

  const [selectedYear, setSelectedYear] =
    useState<FinancialYear>(2025);

  const [selectedMetric, setSelectedMetric] =
  useState<ChartMetricCode>("total-assets");

  const [financialMetrics, setFinancialMetrics] =
    useState<FinancialMetric[]>([]);

  const [chartLoading, setChartLoading] = useState(false);
  const [chartError, setChartError] = useState<string | null>(null);

  const activeMetric = chartOptions.find(
    (option) => option.code === selectedMetric
  )!;

  // Load actual financial metrics for all participating banks.
  useEffect(() => {
    if (!banks.length) {
      setFinancialMetrics([]);
      return;
    }

    let active = true;

    async function loadComparison() {
      setChartLoading(true);
      setChartError(null);

      try {
        const results = await fetchMetricBatch({
          bankSlugs: banks.map((bank) => bank.id),
          filenameYears: [selectedYear],
          codes: [activeMetric.apiCode],
        });

        if (active) {
          setFinancialMetrics(results);
        }
      } catch (cause) {
        if (active) {
          setChartError(
            cause instanceof Error
              ? cause.message
              : "Could not load financial comparison data."
          );
          setFinancialMetrics([]);
        }
      } finally {
        if (active) {
          setChartLoading(false);
        }
      }
    }

    loadComparison();

    return () => {
      active = false;
    };
  }, [banks, selectedYear, activeMetric.apiCode]);

  // Restore saved theme.
  useEffect(() => {
    try {
      const stored = localStorage.getItem(preferenceKey);

      if (stored) {
        const preferences = JSON.parse(stored);
        const restoredTheme: Theme =
          preferences.theme === "dark" ? "dark" : "light";

        setTheme(restoredTheme);
        document.documentElement.dataset.theme = restoredTheme;
      }
    } catch {
      document.documentElement.dataset.theme = "light";
    }
  }, []);

  function toggleTheme() {
    const nextTheme: Theme =
      theme === "light" ? "dark" : "light";

    setTheme(nextTheme);
    document.documentElement.dataset.theme = nextTheme;

    try {
      const existing = localStorage.getItem(preferenceKey);
      const preferences = existing ? JSON.parse(existing) : {};

      localStorage.setItem(
        preferenceKey,
        JSON.stringify({
          ...preferences,
          theme: nextTheme,
        })
      );
    } catch {
      // Theme still changes for the current session.
    }
  }

  // Prepare one comparable value for each bank.
  const chartData = useMemo(() => {
    return banks.map((bank) => {
      const metric = getBestMetric(
        financialMetrics,
        bank.id,
        selectedMetric,
        selectedYear
      );

      const rawValue = metric?.normalizedValue ?? null;

      return {
        bank,
        metric,
        value:
          rawValue === null
            ? null
            : rawValue / 1_000_000,
      };
    });
  }, [banks, financialMetrics, selectedMetric, selectedYear]);

  const availableValues = chartData
    .map((item) => item.value)
    .filter((value): value is number => value !== null);

  const maxValue = Math.max(
    0,
    ...availableValues.map((value) => Math.abs(value))
  );

  const hasChartData = availableValues.length > 0;

  const verifiedCount = chartData.filter(
    (item) => item.metric?.verificationStatus === "verified"
  ).length;

  const totalCoverage = banks.length
    ? Math.round(
        (banks.reduce(
          (total, bank) =>
            total +
            (reports.some((report) => report.bankId === bank.id) ? 1 : 0),
          0
        ) /
          banks.length) *
          100
      )
    : 0;

  return (
    <main className="landing-page">
      {loading && !banks.length && (
        <ApiLoading label="Loading Ethiopian bank data..." />
      )}

      {error && <ApiError message={error} onRetry={reload} />}

      <header className="landing-nav">
        <Link
          href="/"
          className="landing-brand"
          aria-label="BankInsight AI home"
        >
          <span className="landing-brand-mark">
            <BarChart3 size={21} strokeWidth={2.5} />
          </span>
          <span>
            BankInsight <b>AI</b>
          </span>
        </Link>

        <nav className="landing-nav-links" aria-label="Main navigation">
          <a href="#features">Features</a>
          <Link href="/banks">Banks</Link>
          <Link href="/reports">Reports</Link>
        </nav>

        <div className="landing-nav-actions">
          <button
            type="button"
            className="landing-theme-toggle"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
            aria-pressed={theme === "dark"}
            title={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
          >
            {theme === "light" ? (
              <Moon size={17} />
            ) : (
              <Sun size={17} />
            )}
            <span>
              {theme === "light" ? "Dark mode" : "Light mode"}
            </span>
          </button>

          <Link
            className="button button-primary landing-nav-cta"
            href="/dashboard"
          >
            Explore platform <ArrowRight size={15} />
          </Link>
        </div>
      </header>

      <section className="landing-hero">
        <div className="landing-hero-copy">
          <div className="landing-eyebrow">
            <span />
            AI-POWERED FINANCIAL INTELLIGENCE
          </div>

          <h1>
            See beyond the numbers.
            <span> Understand the banks.</span>
          </h1>

          <p>
            Analyze, explore and compare financial performance across
            Ethiopia&apos;s leading banks. BankInsight AI transforms annual
            reports into accessible financial insights backed by source
            documents.
          </p>

          <div className="landing-hero-actions">
            <Link
              href="/dashboard"
              className="button button-primary landing-primary-cta"
            >
              Explore financial insights <ArrowRight size={16} />
            </Link>

            <Link href="/banks" className="landing-secondary-cta">
              Discover the banks <ArrowRight size={15} />
            </Link>
          </div>

          <div className="landing-trust">
            <ShieldCheck size={15} />
            Source-backed analysis with transparent verification status
          </div>
        </div>

        <div className="landing-preview-wrap">
          <div className="landing-preview-glow" />

          <div className="landing-preview">
            <div className="preview-topline">
              <div>
                <span className="preview-mark">
                  <Landmark size={15} />
                </span>
                <b>Banking sector overview</b>
              </div>

              <span className="preview-period">
                ETHIOPIA
              </span>
            </div>

            <div className="preview-greeting">
              Financial performance
            </div>

            <div className="preview-summary">
              Compare key financial indicators across participating banks.
            </div>

            <div className="preview-metrics">
              <div>
                <span>Participating banks</span>
                <b>{loading ? "…" : banks.length}</b>
                <small>Financial institutions</small>
              </div>

              <div>
                <span>Registered reports</span>
                <b>{loading ? "…" : reports.length}</b>
                <small>Annual report records</small>
              </div>
            </div>

            {/* Financial comparison chart */}
            <div className="preview-chart-heading">
              <b>Bank comparison</b>
              <span>
                <TrendingUp size={13} />
                Financial indicators
              </span>
            </div>

            <div className="financial-chart-controls">
              <label>
                <span>Indicator</span>
                <select
                  value={selectedMetric}
                  onChange={(event) =>
                    setSelectedMetric(
                      event.target.value as ChartMetricCode
                    )
                  }
                >
                  {chartOptions.map((option) => (
                    <option key={option.code} value={option.code}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                <span>Financial year</span>
                <select
                  value={selectedYear}
                  onChange={(event) =>
                    setSelectedYear(
                      Number(event.target.value) as FinancialYear
                    )
                  }
                >
                  {years.map((year) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="financial-chart-unit">
              {activeMetric.label}
              <span>{activeMetric.unit}</span>
            </div>

            {chartLoading ? (
              <div className="financial-chart-message">
                Loading financial comparison...
              </div>
            ) : chartError ? (
              <div className="financial-chart-message financial-chart-error">
                {chartError}
              </div>
            ) : !hasChartData ? (
              <div className="financial-chart-message">
                No comparable {activeMetric.label.toLowerCase()} figures
                are available for {selectedYear}.
              </div>
            ) : (
              <div className="financial-bar-chart">
                <div className="financial-chart-grid">
                  {[100, 75, 50, 25, 0].map((tick) => (
                    <div className="financial-chart-gridline" key={tick}>
                      <span>{formatValue((maxValue * tick) / 100)}</span>
                      <i />
                    </div>
                  ))}
                </div>

                <div className="financial-chart-bars">
                  {chartData.map(({ bank, metric, value }) => {
                    const height =
                      value === null || maxValue === 0
                        ? 0
                        : (Math.max(0, value) / maxValue) * 100;

                    return (
                      <div className="financial-chart-column" key={bank.id}>
                        <div className="financial-chart-value">
                          {value === null
                            ? "N/A"
                            : formatValue(value)}
                        </div>

                        <div className="financial-chart-bar-area">
                          {value !== null && value > 0 && (
                            <div
                              className="financial-chart-bar"
                              style={{
                                height: `${height}%`,
                                backgroundColor: bank.color,
                              }}
                              title={`${bank.name}: ${formatValue(value)} ETB million`}
                            />
                          )}
                        </div>

                        <b>{bank.initials}</b>

                        <span className="financial-chart-bank-name">
                          {bank.name}
                        </span>

                        {metric && (
                          <span
                            className={`financial-chart-status status-${metric.verificationStatus}`}
                            title={`Verification status: ${metric.verificationStatus}`}
                          >
                            {metric.verificationStatus === "verified"
                              ? "Verified"
                              : metric.verificationStatus === "needs-review"
                                ? "Needs review"
                                : metric.verificationStatus}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="financial-chart-footer">
              <span>
                <i className="financial-status-dot" />
                {verifiedCount} of {chartData.length} figures verified
              </span>

              <span>
                {totalCoverage}% report coverage
              </span>
            </div>

            <div className="preview-disclaimer">
              <ShieldCheck size={14} />
              Figures are sourced from extracted annual reports. Verification
              status is shown separately.
            </div>
          </div>
        </div>
      </section>

      <section className="landing-features" id="features">
        <div className="landing-section-heading">
          <div className="landing-eyebrow">
            DESIGNED FOR FINANCIAL ANALYSIS
          </div>

          <h2>
            From annual reports to meaningful insights.
          </h2>

          <p>
            Bring financial information together, understand performance
            and make comparisons using traceable evidence.
          </p>
        </div>

        <div className="landing-feature-grid">
          {features.map(
            ({ icon: Icon, title, description }, index) => (
              <article
                className="landing-feature-card"
                key={title}
              >
                <span className={`feature-icon feature-icon-${index}`}>
                  <Icon size={20} />
                </span>

                <h3>{title}</h3>
                <p>{description}</p>

                <Link href="/dashboard">
                  Explore insights <ArrowRight size={14} />
                </Link>
              </article>
            )
          )}
        </div>
      </section>

      <footer className="landing-footer">
        <Link href="/" className="landing-brand">
          <span className="landing-brand-mark">
            <BarChart3 size={18} />
          </span>

          <span>
            BankInsight <b>AI</b>
          </span>
        </Link>

        <span>
          Financial intelligence for Ethiopian banking.
        </span>

        <small>
          Built around transparent, source-backed financial data.
        </small>
      </footer>
    </main>
  );
}
