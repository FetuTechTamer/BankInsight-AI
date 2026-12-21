"use client";

import { AlertCircle, LoaderCircle } from "lucide-react";

export function ApiLoading({ label = "Loading financial data…" }: { label?: string }) {
  return <div className="empty-evidence" role="status"><LoaderCircle size={19} /><b>{label}</b></div>;
}

export function ApiError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="data-integrity-banner" role="alert">
      <AlertCircle size={17} />
      <span><b>Backend connection error</b> — {message} <button type="button" className="button button-outline" onClick={onRetry}>Retry</button></span>
    </div>
  );
}
