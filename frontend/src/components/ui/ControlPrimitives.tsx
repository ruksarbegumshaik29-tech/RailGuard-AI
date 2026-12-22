import React from "react";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";

export function SectionCard({
  title,
  subtitle,
  icon,
  actions,
  accent = "default",
  children,
}: {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
  accent?: "default" | "cyan" | "purple" | "rose" | "teal";
  children: React.ReactNode;
}) {
  const borderClass =
    accent === "rose"
      ? "border-rose-200/90"
      : accent === "purple"
      ? "border-blue-200/90"
      : accent === "teal"
      ? "border-teal-200/90"
      : accent === "cyan"
      ? "border-sky-200/90"
      : "border-[#D8E5F2]";

  const iconBgClass =
    accent === "rose"
      ? "bg-rose-50 border-rose-200"
      : accent === "teal"
      ? "bg-teal-50 border-teal-200"
      : accent === "purple"
      ? "bg-indigo-50 border-indigo-200"
      : "bg-sky-50 border-sky-200";

  return (
    <section
      className={`bg-white/92 backdrop-blur-md border ${borderClass} rounded-2xl p-5 shadow-[0_8px_28px_-14px_rgba(15,23,42,0.12),0_1px_2px_rgba(15,23,42,0.04)] space-y-4 transition-all`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          {icon && (
            <div className={`p-2 rounded-xl border shrink-0 mt-0.5 ${iconBgClass}`}>
              {icon}
            </div>
          )}
          <div>
            <h2 className="text-base font-semibold tracking-tight text-slate-900">{title}</h2>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
        </div>
        {actions && <div className="flex items-center gap-2 flex-wrap">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const normalized = status.toUpperCase();
  let classes = "bg-slate-100 text-slate-700 border-slate-200";

  if (
    normalized.includes("RECOVERED") ||
    normalized.includes("ON TIME") ||
    normalized === "RESOLVED" ||
    normalized === "LOW"
  ) {
    classes = "bg-teal-50 text-teal-700 border-teal-200";
  } else if (
    normalized.includes("MINOR") ||
    normalized.includes("MODERATE") ||
    normalized === "MEDIUM" ||
    normalized === "ACTIVE" ||
    normalized === "DELAYED"
  ) {
    classes = "bg-amber-50 text-amber-700 border-amber-200";
  } else if (
    normalized.includes("SEVERE") ||
    normalized === "HIGH" ||
    normalized === "CRITICAL"
  ) {
    classes = "bg-rose-50 text-rose-700 border-rose-200";
  }

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${classes}`}
    >
      {status}
    </span>
  );
}

export function MetricTile({
  label,
  value,
  sublabel,
  tone = "default",
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  tone?: "default" | "cyan" | "purple" | "emerald" | "amber" | "rose";
}) {
  const valColor =
    tone === "cyan"
      ? "text-sky-700"
      : tone === "purple"
      ? "text-blue-700"
      : tone === "emerald"
      ? "text-teal-700"
      : tone === "amber"
      ? "text-amber-700"
      : tone === "rose"
      ? "text-rose-700"
      : "text-slate-900";

  return (
    <div className="bg-[#F5F9FE] border border-[#DCE8F4] rounded-xl p-3.5 hover:border-sky-300 transition">
      <div className="text-[11px] font-medium text-slate-500">{label}</div>
      <div className={`text-xl font-bold mt-1 tabular-nums ${valColor}`}>{value}</div>
      {sublabel && <div className="text-[10px] text-slate-500 mt-0.5">{sublabel}</div>}
    </div>
  );
}

export function FeedbackBanner({
  type,
  message,
}: {
  type: "loading" | "success" | "error";
  message: string;
}) {
  if (!message) return null;

  const styles =
    type === "error"
      ? "bg-rose-50 border-rose-200 text-rose-700"
      : type === "success"
      ? "bg-teal-50 border-teal-200 text-teal-800"
      : "bg-sky-50 border-sky-200 text-sky-800";

  return (
    <div
      role="status"
      className={`px-3.5 py-2.5 rounded-xl border text-xs flex items-center gap-2 font-medium shadow-sm ${styles}`}
    >
      {type === "loading" && <Loader2 className="w-4 h-4 animate-spin shrink-0 text-sky-600" />}
      {type === "success" && <CheckCircle2 className="w-4 h-4 shrink-0 text-teal-600" />}
      {type === "error" && <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />}
      <span>{message}</span>
    </div>
  );
}
