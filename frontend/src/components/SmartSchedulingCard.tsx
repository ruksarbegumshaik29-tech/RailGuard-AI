import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  Loader2,
  RotateCcw,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import type {
  ApplyScheduleParams,
  PriorityPolicy,
  SmartScheduleResponse,
} from "../types";
import type { TwinFormState } from "./DigitalTwinPanel";
import { SectionCard } from "./ui/ControlPrimitives";

interface Props {
  contextLabel: string;
  form: TwinFormState;
  result: SmartScheduleResponse | null;
  loading: boolean;
  error: string | null;
  applied: boolean;
  onOptimize: (policyConfig: {
    priority_policy: PriorityPolicy;
    allow_departure_shift: boolean;
    max_departure_shift_min: number;
    allow_halt_optimization: boolean;
    allow_buffer_optimization: boolean;
    min_safe_headway_min: number;
  }) => void;
  onApplyToDigitalTwin: (params: ApplyScheduleParams) => void;
  onRevertOriginal: () => void;
  defaultExpandedTable?: boolean;
}

const POLICY_OPTIONS: Array<{ value: PriorityPolicy; label: string; desc: string }> = [
  { value: "BALANCED_FAIRNESS", label: "Balanced Fairness", desc: "Balances total delay, conflicts & passenger equity" },
  { value: "EXPRESS_FIRST", label: "Express First", desc: "Prioritizes 12727 Godavari Express recovery" },
  { value: "PASSENGER_FIRST", label: "Passenger First", desc: "Minimizes total passenger-minutes lost" },
  { value: "CONFLICT_FREE", label: "Conflict Free", desc: "Maximizes headway separation along the corridor" },
];

export default function SmartSchedulingCard({
  contextLabel,
  form,
  result,
  loading,
  error,
  applied,
  onOptimize,
  onApplyToDigitalTwin,
  onRevertOriginal,
  defaultExpandedTable = false,
}: Props) {
  const [policy, setPolicy] = useState<PriorityPolicy>("BALANCED_FAIRNESS");
  const [allowShift, setAllowShift] = useState(true);
  const [maxShift, setMaxShift] = useState(10);
  const [allowHalt, setAllowHalt] = useState(true);
  const [allowBuffer, setAllowBuffer] = useState(true);
  const [minHeadway, setMinHeadway] = useState(10);
  const [showTable, setShowTable] = useState(defaultExpandedTable);

  const handleRun = () => {
    onOptimize({
      priority_policy: policy,
      allow_departure_shift: allowShift,
      max_departure_shift_min: maxShift,
      allow_halt_optimization: allowHalt,
      allow_buffer_optimization: allowBuffer,
      min_safe_headway_min: minHeadway,
    });
  };

  return (
    <SectionCard
      title={`Smart Scheduling Optimizer — ${contextLabel}`}
      subtitle={`SIMULATION MODE • Delay-aware & weather-bounded (${form.weather_category}) timetable optimization for 12727 & 17240`}
      icon={<CalendarClock className="w-4 h-4 text-sky-600" />}
      accent="teal"
      actions={
        <div className="flex items-center gap-2 flex-wrap">
          {applied && (
            <button
              type="button"
              onClick={onRevertOriginal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Revert Original
            </button>
          )}
          {result && result.optimization_applied && (
            <button
              type="button"
              onClick={() => onApplyToDigitalTwin(result.recommended_apply_params)}
              disabled={loading || applied}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                applied
                  ? "bg-teal-100 border border-teal-300 text-teal-800 cursor-default"
                  : "bg-teal-600 hover:bg-teal-500 text-white shadow-sm"
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {applied ? "Applied to Digital Twin" : "Apply to Digital Twin"}
            </button>
          )}
          <button
            type="button"
            onClick={handleRun}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 disabled:opacity-50 text-white shadow-sm transition"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            {loading ? "Optimizing..." : "Optimize Schedule"}
          </button>
        </div>
      }
    >
      {/* Controls */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
        <div className="md:col-span-4">
          <label className="block text-[11px] font-medium text-slate-600 mb-1">Priority Policy</label>
          <select
            value={policy}
            onChange={(e) => setPolicy(e.target.value as PriorityPolicy)}
            className="w-full bg-[#F5F9FE] border border-[#CFE0F0] focus:border-sky-500 rounded-xl px-2.5 py-1.5 text-slate-900 outline-none"
          >
            {POLICY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <label className="block text-[11px] font-medium text-slate-600 mb-1">Max Dep Shift (m)</label>
          <input
            type="number"
            min={0}
            max={30}
            value={maxShift}
            disabled={!allowShift}
            onChange={(e) => setMaxShift(Math.max(0, Math.min(30, Number(e.target.value))))}
            className="w-full bg-[#F5F9FE] border border-[#CFE0F0] focus:border-sky-500 rounded-xl px-2.5 py-1.5 text-slate-900 tabular-nums disabled:opacity-50 outline-none"
          />
        </div>

        <div className="md:col-span-2">
          <label className="block text-[11px] font-medium text-slate-600 mb-1">Safe Headway (m)</label>
          <input
            type="number"
            min={5}
            max={25}
            value={minHeadway}
            onChange={(e) => setMinHeadway(Math.max(5, Math.min(25, Number(e.target.value))))}
            className="w-full bg-[#F5F9FE] border border-[#CFE0F0] focus:border-sky-500 rounded-xl px-2.5 py-1.5 text-slate-900 tabular-nums outline-none"
          />
        </div>

        <div className="md:col-span-4 flex flex-wrap items-center gap-3 pt-4">
          <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={allowShift}
              onChange={(e) => setAllowShift(e.target.checked)}
              className="accent-sky-600"
            />
            Departure Shift
          </label>
          <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={allowHalt}
              onChange={(e) => setAllowHalt(e.target.checked)}
              className="accent-sky-600"
            />
            Optimize Halts
          </label>
          <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={allowBuffer}
              onChange={(e) => setAllowBuffer(e.target.checked)}
              className="accent-sky-600"
            />
            Optimize Buffers
          </label>
        </div>
      </div>

      {/* Graceful Error Banner */}
      {error && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center justify-between gap-2"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>Smart Scheduling error: {error}. Existing RailGuard AI features remain unaffected.</span>
          </div>
          <button
            type="button"
            onClick={handleRun}
            className="shrink-0 px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 font-semibold text-[11px] hover:bg-amber-100"
          >
            Retry
          </button>
        </div>
      )}

      {/* Results */}
      {result && (
        <div className="space-y-4">
          {/* Status line */}
          <div
            className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
              result.optimization_applied
                ? "bg-teal-50 border-teal-200 text-teal-900"
                : "bg-slate-50 border-slate-200 text-slate-700"
            }`}
          >
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-teal-600" />
            <div>
              <strong>{result.status_message}</strong>{" "}
              <span className="text-[11px] opacity-80">
                (Score {result.score_original} → {result.score_optimized} • Policy: {result.priority_policy})
              </span>
            </div>
          </div>

          {/* Original vs Optimized KPI Comparison */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs tabular-nums">
            <div className="bg-[#F6FAFF] border border-[#D8E5F2] rounded-xl p-3">
              <div className="text-[10px] text-slate-500">Combined Dest Delay</div>
              <div className="text-base font-bold text-slate-900 mt-1 flex items-center gap-1.5">
                <span className="text-slate-500 font-medium">{result.total_delay_original_min}m</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                <span className="text-sky-700">{result.total_delay_optimized_min}m</span>
              </div>
              <div className="text-[10px] text-teal-700 font-semibold">
                {result.total_delay_saved_min > 0
                  ? `Saved ${result.total_delay_saved_min}m`
                  : "No additional reduction"}
              </div>
            </div>

            <div className="bg-[#F6FAFF] border border-[#D8E5F2] rounded-xl p-3">
              <div className="text-[10px] text-slate-500">Corridor Conflicts</div>
              <div className="text-base font-bold text-slate-900 mt-1 flex items-center gap-1.5">
                <span className="text-slate-500 font-medium">{result.conflicts_original_count}</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                <span className={result.conflicts_optimized_count > 0 ? "text-amber-700" : "text-teal-700"}>
                  {result.conflicts_optimized_count}
                </span>
              </div>
              <div className="text-[10px] text-slate-600">
                {result.conflicts_resolved_count} resolved ({minHeadway}m threshold)
              </div>
            </div>

            <div className="bg-[#F6FAFF] border border-[#D8E5F2] rounded-xl p-3">
              <div className="text-[10px] text-slate-500">Passenger-Minutes Lost</div>
              <div className="text-base font-bold text-slate-900 mt-1 flex items-center gap-1.5">
                <span className="text-slate-500 font-medium">
                  {result.passenger_minutes_original.toLocaleString()}
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                <span className="text-teal-700">
                  {result.passenger_minutes_optimized.toLocaleString()}
                </span>
              </div>
              <div className="text-[10px] text-teal-700 font-semibold">
                {result.passenger_minutes_saved > 0
                  ? `Saved ${result.passenger_minutes_saved.toLocaleString()} pax-min`
                  : "0 pax-min saved"}
              </div>
            </div>

            <div className="bg-[#F6FAFF] border border-[#D8E5F2] rounded-xl p-3">
              <div className="text-[10px] text-slate-500">12727 ETA (RJY)</div>
              <div className="text-base font-bold text-slate-900 mt-1 flex items-center gap-1.5">
                <span className="text-slate-500 font-medium">{result.train1_summary.original_dest_eta}</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                <span className="text-blue-700">{result.train1_summary.optimized_dest_eta}</span>
              </div>
              <div className="text-[10px] text-slate-600">
                Sched {result.train1_summary.scheduled_dest_eta} • Fairness {result.fairness_original}→{result.fairness_optimized}
              </div>
            </div>
          </div>

          {/* Per-train ETA & Recovery Summary */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs tabular-nums">
            {[result.train1_summary, result.train2_summary].map((tr) => (
              <div key={tr.train_id} className="p-3 rounded-xl bg-white border border-[#DCE8F4]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">{tr.train_name}</span>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-700">
                    P{tr.priority} • {tr.passengers} pax
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2 text-[11px] text-slate-600">
                  <div>
                    <div className="text-[10px] text-slate-400">Dest Delay</div>
                    <strong className="text-slate-900">
                      {tr.original_dest_delay_min}m → {tr.optimized_dest_delay_min}m
                    </strong>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">Absorbed</div>
                    <strong className="text-teal-700">
                      {tr.original_absorbed_min}m → {tr.optimized_absorbed_min}m
                    </strong>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">Dep Shift</div>
                    <strong className="text-sky-700">
                      {tr.departure_shift_min > 0 ? `+${tr.departure_shift_min}m` : "0m"}
                    </strong>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Recommendations */}
          <div className="space-y-2">
            <div className="text-[11px] font-bold text-slate-700">Recommendations &amp; Explanations</div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
              {result.recommendations.map((rec) => (
                <div
                  key={rec.id}
                  className="p-3 rounded-xl bg-[#F8FBFF] border border-[#DCE8F4] space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{rec.title}</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600">
                      {rec.category}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600">{rec.explanation}</p>
                  <p className="text-[11px] text-teal-700 font-medium">{rec.expected_impact}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Collapsible Original vs Optimized Station Comparison Table */}
          <div>
            <button
              type="button"
              onClick={() => setShowTable((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 hover:text-sky-800"
            >
              {showTable ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              {showTable ? "Hide" : "Show"} Original vs Optimized Timetable Comparison (12727)
            </button>

            {showTable && (
              <div className="mt-2 overflow-x-auto max-h-[340px] rounded-xl border border-[#D8E5F2]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-[#EDF5FC] border-b border-[#D8E5F2] text-slate-600">
                    <tr>
                      <th className="py-2 px-3 font-semibold">Station</th>
                      <th className="py-2 px-3 font-semibold">Sched Arr</th>
                      <th className="py-2 px-3 font-semibold">Orig → Opt Arr</th>
                      <th className="py-2 px-3 font-semibold">Delay (Orig → Opt)</th>
                      <th className="py-2 px-3 font-semibold">Halt / Buffer</th>
                      <th className="py-2 px-3 font-semibold">Headway Gap</th>
                      <th className="py-2 px-3 font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4EEF7] bg-white tabular-nums">
                    {result.station_comparison.map((row) => (
                      <tr key={row.station_code} className="hover:bg-[#F5F9FE]">
                        <td className="py-2 px-3 font-semibold text-slate-900">
                          {row.station_name} <span className="text-slate-400 font-normal">({row.station_code})</span>
                        </td>
                        <td className="py-2 px-3 text-slate-600">{row.scheduled_arrival}</td>
                        <td className="py-2 px-3 text-sky-700 font-medium">
                          {row.original_pred_arrival} → {row.optimized_pred_arrival}
                        </td>
                        <td className="py-2 px-3">
                          <span className="text-slate-500">{row.original_delay_min}m → </span>
                          <strong className={row.delay_saved_min > 0 ? "text-teal-700" : "text-slate-900"}>
                            {row.optimized_delay_min}m
                          </strong>
                        </td>
                        <td className="py-2 px-3 text-slate-600">
                          {row.optimized_halt_min}m / {row.optimized_buffer_min}m
                        </td>
                        <td className="py-2 px-3">
                          <span
                            className={
                              row.conflict_optimized
                                ? "text-amber-700 font-semibold"
                                : "text-teal-700 font-medium"
                            }
                          >
                            {row.headway_gap_original_min}m → {row.headway_gap_optimized_min}m
                          </span>
                        </td>
                        <td className="py-2 px-3 text-[11px] text-slate-600">{row.action_note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Limitations */}
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
            <ul className="list-disc list-inside space-y-0.5">
              {result.limitations.map((lim, i) => (
                <li key={i}>{lim}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </SectionCard>
  );
}
