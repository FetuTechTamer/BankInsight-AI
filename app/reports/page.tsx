
"use client";

import { useMemo, useState } from "react";
import {
  Download,
  Eye,
  FileText,
  Search,
} from "lucide-react";

import {
  PageIntro,
  Panel,
} from "@/components/ui/financial-data";
import { ApiLoading } from "@/components/ui/api-state";
import { useFinancialData } from "@/components/layout/financial-data-provider";

const apiBaseUrl = (
  process.env.NEXT_PUBLIC_API_BASE_URL ??
  "http://127.0.0.1:8000/api/v1"
).replace(/\/+$/, "");

export default function ReportsPage() {
  const [query, setQuery] = useState("");
  const [bankId, setBankId] = useState("all");
  const [selectedYear, setSelectedYear] = useState("all");

  const { banks, reports: allReports, loading } = useFinancialData();

  const filtered = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return allReports.filter((report) => {
      const bank = banks.find(
        (item) => item.id === report.bankId
      );

      const matchesBank =
        bankId === "all" || report.bankId === bankId;

      const matchesYear =
        selectedYear === "all" ||
        report.filenameYear === Number(selectedYear);

      const searchableText = [
        bank?.name ?? "",
        String(report.filenameYear),
      ]
        .join(" ")
        .toLowerCase();

      const matchesSearch =
        !normalizedQuery ||
        searchableText.includes(normalizedQuery);

      return matchesBank && matchesYear && matchesSearch;
    });
  }, [allReports, banks, bankId, selectedYear, query]);

  function getPdfUrl(reportId: string, download = false) {
    const endpoint = download
      ? `/reports/${encodeURIComponent(reportId)}/pdf/download`
      : `/reports/${encodeURIComponent(reportId)}/pdf`;

    return `${apiBaseUrl}${endpoint}`;
  }

  if (loading && !allReports.length) {
    return <ApiLoading label="Loading the report register…" />;
  }

  return (
    <div className="page-stack">
      <PageIntro
        eyebrow="DOCUMENT REGISTER"
        title="Reports library"
        description="Browse, view, and download original annual reports."
        action={
          <span className="count-badge">
            {allReports.length} reports registered
          </span>
        }
      />

      <section
        className="filter-toolbar dashboard-filters"
        aria-label="Report filters"
      >
        <div className="filter-label">FILTERS</div>

        <label>
          Bank
          <select
            value={bankId}
            onChange={(event) => setBankId(event.target.value)}
            aria-label="Filter reports by bank"
          >
            <option value="all">All banks</option>
            {banks.map((bank) => (
              <option key={bank.id} value={bank.id}>
                {bank.name}
              </option>
            ))}
          </select>
        </label>

        <label>
          Year
          <select
            value={selectedYear}
            onChange={(event) => setSelectedYear(event.target.value)}
            aria-label="Filter reports by year"
          >
            <option value="all">All years</option>
            {[2025, 2024, 2023].map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </select>
        </label>

        <label className="report-search-field">
          <Search size={15} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by bank or year"
            aria-label="Search reports by bank or year"
          />
        </label>
      </section>

      <Panel
        title="Annual reports"
        subtitle={`${filtered.length} matching reports`}
      >
        {filtered.length > 0 ? (
          <div className="table-scroll">
            <table className="data-table report-table">
              <thead>
                <tr>
                  <th aria-label="PDF file">PDF</th>
                  <th>Bank</th>
                  <th>Year</th>
                  <th>Pages</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {filtered.map((report) => {
                  const bank = banks.find(
                    (item) => item.id === report.bankId
                  );

                  return (
                    <tr key={report.id}>
                      <td>
                        <span
                          className="file-icon"
                          title="PDF document"
                          aria-label="PDF document"
                        >
                          <FileText size={19} />
                        </span>
                      </td>

                      <td>
                        <b>{bank?.name ?? "Unknown bank"}</b>
                      </td>

                      <td>{report.filenameYear}</td>

                      <td>
                        {report.pageCount ?? "—"}
                      </td>

                      <td>
                        <div className="report-actions">
                          <a
                            className="report-action-link"
                            href={getPdfUrl(report.id)}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="View PDF"
                            aria-label={`View ${bank?.name ?? "bank"} ${report.filenameYear} report`}
                          >
                            <Eye size={16} />
                            <span>View</span>
                          </a>

                          <a
                            className="report-action-link"
                            href={getPdfUrl(report.id, true)}
                            title="Download PDF"
                            aria-label={`Download ${bank?.name ?? "bank"} ${report.filenameYear} report`}
                          >
                            <Download size={16} />
                            <span>Download</span>
                          </a>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state">
            <Search size={20} />
            <b>No matching report records</b>
            <span>
              Adjust the bank, year, or search text.
            </span>
          </div>
        )}
      </Panel>

      <p className="footnote">
        Original annual reports are available for viewing and downloading.
      </p>
    </div>
  );
}
