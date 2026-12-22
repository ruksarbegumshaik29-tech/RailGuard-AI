import React, { useState } from "react";
import { AlertOctagon, Check, ShieldOff } from "lucide-react";

const STATIONS = ["VSKP", "DVD", "AKP", "YLM", "TUNI", "ANV", "SLO", "RJY"];
const INCIDENT_TYPES = [
  "Signal Failure",
  "Track Obstruction",
  "Rolling Stock Fault",
  "Level Crossing Incident",
  "Overhead Equipment (OHE) Trip",
];

export default function EmergencyPanel({
  incidents,
  onCreateIncident,
  onResolveIncident,
  disabled,
}) {
  const [form, setForm] = useState({
    station_code: "TUNI",
    incident_type: "Signal Failure",
    severity: "HIGH",
    description: "Simulated home signal failure at Tuni outer cabin.",
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.description.trim()) return;
    onCreateIncident(form);
  };

  return (
    <section className="bg-slate-900 border border-rose-900/50 rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <AlertOctagon className="w-5 h-5 text-rose-400" />
          <div>
            <h2 className="text-base font-semibold text-white">
              4. Separate Emergency Incident Management (Outside ML Model)
            </h2>
            <p className="text-xs text-slate-400">
              Accidents &amp; emergencies cannot be predicted by ML. Logged here as special cases for manual safety override.
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30">
          <ShieldOff className="w-3.5 h-3.5" /> ML Model Bypassed
        </span>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div className="sm:col-span-2">
          <label className="block text-[11px] text-slate-400 mb-1">Station</label>
          <select
            value={form.station_code}
            onChange={(e) => setForm({ ...form, station_code: e.target.value })}
            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
          >
            {STATIONS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-3">
          <label className="block text-[11px] text-slate-400 mb-1">Incident Type</label>
          <select
            value={form.incident_type}
            onChange={(e) => setForm({ ...form, incident_type: e.target.value })}
            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
          >
            {INCIDENT_TYPES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-2">
          <label className="block text-[11px] text-slate-400 mb-1">Severity</label>
          <select
            value={form.severity}
            onChange={(e) => setForm({ ...form, severity: e.target.value })}
            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
          >
            <option value="CRITICAL">CRITICAL</option>
            <option value="HIGH">HIGH</option>
            <option value="MODERATE">MODERATE</option>
          </select>
        </div>

        <div className="sm:col-span-3">
          <label className="block text-[11px] text-slate-400 mb-1">Description</label>
          <input
            type="text"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
          />
        </div>

        <div className="sm:col-span-2 flex items-end">
          <button
            type="submit"
            disabled={disabled}
            className="w-full px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white transition"
          >
            Log Special Case
          </button>
        </div>
      </form>

      <div className="space-y-2">
        {incidents.length === 0 ? (
          <p className="text-xs text-slate-500">No simulated emergency incidents logged yet.</p>
        ) : (
          incidents.map((inc) => (
            <div
              key={inc.id}
              className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-white">
                    [{inc.station_code}] {inc.incident_type}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 text-[10px] font-semibold">
                    {inc.severity}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                      inc.status === "ACTIVE"
                        ? "bg-amber-500/15 text-amber-300"
                        : "bg-emerald-500/15 text-emerald-300"
                    }`}
                  >
                    {inc.status}
                  </span>
                  <span className="text-[10px] text-slate-500">ml_model_used: false</span>
                </div>
                <p className="text-slate-300">{inc.description}</p>
                <p className="text-cyan-300/90 text-[11px]">
                  Manual Protocol: {inc.protocol_action}
                </p>
              </div>

              {inc.status === "ACTIVE" && (
                <button
                  onClick={() => onResolveIncident(inc.id)}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 text-xs"
                >
                  <Check className="w-3.5 h-3.5" /> Mark Resolved
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </section>
  );
}
