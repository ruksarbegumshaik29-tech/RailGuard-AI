import React, { useState } from "react";
import { AlertOctagon, Check, Loader2, ShieldOff } from "lucide-react";
import type { IncidentCreateRequest, IncidentRecord } from "../types";
import { SectionCard, StatusBadge } from "./ui/ControlPrimitives";

interface Props {
  incidents: IncidentRecord[];
  onCreateIncident: (payload: IncidentCreateRequest) => void;
  onResolveIncident: (id: number) => void;
  loading?: boolean;
}

export default function ConflictAndIncidentPanel({
  incidents,
  onCreateIncident,
  onResolveIncident,
  loading = false,
}: Props) {
  const [form, setForm] = useState<IncidentCreateRequest>({
    station_code: "TUNI",
    incident_type: "Track obstruction",
    severity: "HIGH",
    description: "Simulated track obstruction near Tuni outer signal.",
  });
  const [validationError, setValidationError] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (form.description.trim().length < 5) {
      setValidationError("Please enter a description of at least 5 characters.");
      return;
    }
    setValidationError("");
    onCreateIncident(form);
  };

  return (
    <SectionCard
      title="Incident Management (Outside ML Model)"
      subtitle="Simulated incidents only — human assessment is required and accidents are NEVER predicted by ML"
      icon={<AlertOctagon className="w-4 h-4 text-rose-600" />}
      accent="rose"
      actions={
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
          <ShieldOff className="w-3.5 h-3.5" /> ML Model Bypassed
        </span>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs">
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Station</label>
            <select
              value={form.station_code}
              onChange={(e) => setForm({ ...form, station_code: e.target.value })}
              className="w-full bg-[#F5F9FE] border border-[#CFE0F0] rounded-xl px-2.5 py-2 text-slate-900 outline-none"
            >
              {["VSKP", "DVD", "AKP", "YLM", "TUNI", "ANV", "SLO", "RJY"].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Incident Type</label>
            <select
              value={form.incident_type}
              onChange={(e) => setForm({ ...form, incident_type: e.target.value })}
              className="w-full bg-[#F5F9FE] border border-[#CFE0F0] rounded-xl px-2.5 py-2 text-slate-900 outline-none"
            >
              <option value="Track obstruction">Track obstruction</option>
              <option value="Technical failure">Technical failure</option>
              <option value="Weather disruption">Weather disruption</option>
              <option value="Emergency">Emergency</option>
              <option value="Other simulated incident">Other simulated incident</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Severity</label>
            <select
              value={form.severity}
              onChange={(e) => setForm({ ...form, severity: e.target.value })}
              className="w-full bg-[#F5F9FE] border border-[#CFE0F0] rounded-xl px-2.5 py-2 text-slate-900 outline-none"
            >
              <option value="CRITICAL">CRITICAL</option>
              <option value="HIGH">HIGH</option>
              <option value="MODERATE">MODERATE</option>
            </select>
          </div>
          <div className="sm:col-span-3">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Description (min 5 chars)
            </label>
            <input
              type="text"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full bg-[#F5F9FE] border border-[#CFE0F0] rounded-xl px-2.5 py-2 text-slate-900 outline-none"
            />
          </div>
          <div className="sm:col-span-2 flex items-end">
            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl font-semibold bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white shadow-sm transition"
            >
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Report Incident
            </button>
          </div>
        </div>
        {validationError && <p className="text-xs text-rose-600">{validationError}</p>}
      </form>

      <div className="space-y-2.5">
        {incidents.length === 0 ? (
          <div className="p-4 rounded-xl bg-[#F5F9FE] border border-[#DCE8F4] text-xs text-slate-500">
            No simulated incidents logged yet. Use the form above to test manual incident logging.
          </div>
        ) : (
          incidents.map((inc) => (
            <div
              key={inc.id}
              className="p-3.5 rounded-xl bg-[#F8FBFF] border border-[#DCE8F4] flex flex-wrap items-center justify-between gap-3 text-xs"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-slate-900">
                    [{inc.affected_segment}] {inc.incident_type}
                  </span>
                  <StatusBadge status={inc.severity} />
                  <StatusBadge status={inc.status} />
                  <span className="text-[10px] text-slate-500">ml_model_used: false</span>
                </div>
                <p className="text-slate-600">{inc.description}</p>
                {inc.suspends_recovery_suggestions && inc.status === "ACTIVE" && (
                  <p className="text-[11px] text-amber-700 font-medium">
                    Human assessment required: Automated recovery suggestions flagged for this segment.
                  </p>
                )}
              </div>
              {inc.status === "ACTIVE" && (
                <button
                  onClick={() => onResolveIncident(inc.id)}
                  disabled={loading}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 disabled:opacity-50 text-teal-800 border border-teal-200 font-medium transition"
                >
                  <Check className="w-3.5 h-3.5" /> Resolve
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </SectionCard>
  );
}
