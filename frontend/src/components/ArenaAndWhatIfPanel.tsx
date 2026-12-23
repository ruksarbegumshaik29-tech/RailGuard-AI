import React, { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CheckCircle2, GitCompare, Loader2, Play, RotateCcw, Sliders, Users } from "lucide-react";
import type {
  ObjectiveWeights,
  SimulateRequest,
  SimulateResponse,
  WeatherCategory,
} from "../types";
import type { TwinFormState } from "./DigitalTwinPanel";
import { MetricTile, SectionCard } from "./ui/ControlPrimitives";

interface Props {
  mode: "what-if" | "arena" | "passenger";
  simulation: SimulateResponse | null;
  form: TwinFormState;
  setForm: React.Dispatch<React.SetStateAction<TwinFormState>>;
  onRunCustom: (overrides?: Partial<SimulateRequest> & { objective_weights?: ObjectiveWeights }) => void;
  onReset: () => void;
  loading: boolean;
  smartScheduleSlot?: React.ReactNode;
}

const PRESETS: Array<{ label: string; patch: Partial<TwinFormState> }> = [
  {
    label: "Normal Conditions",
    patch: {
      scenario_name: "Normal Clear",
      weather_category: "Clear",
      rainfall_mm: 0,
      fog_severity: 0,
      train1_initial_delay_min: 0,
      recovery_buffer_multiplier: 1.0,
      halt_duration_delta_min: 0,
    },
  },
  {
    label: "Heavy Rain",
    patch: {
      scenario_name: "Heavy Rain",
      weather_category: "Rain",
      rainfall_mm: 65,
      fog_severity: 0.1,
      train1_initial_delay_min: 18,
    },
  },
  {
    label: "Morning Fog",
    patch: {
      scenario_name: "Morning Fog",
      weather_category: "Fog",
      rainfall_mm: 0,
      fog_severity: 0.85,
      train1_initial_delay_min: 25,
    },
  },
  {
    label: "Train Starting Late",
    patch: {
      scenario_name: "Late Origin",
      train1_start_station: "VSKP",
      train1_initial_delay_min: 35,
      weather_category: "Clear",
      fog_severity: 0,
    },
  },
  {
    label: "Increased Pax Demand",
    patch: {
      scenario_name: "High Demand",
      train1_passengers: 1800,
      train2_passengers: 1300,
      halt_duration_delta_min: 2,
    },
  },
  {
    label: "Reduced Buffer",
    patch: {
      scenario_name: "Reduced Buffer",
      recovery_buffer_multiplier: 0.5,
    },
  },
];

export default function ArenaAndWhatIfPanel({
  mode,
  simulation,
  form,
  setForm,
  onRunCustom,
  onReset,
  loading,
  smartScheduleSlot,
}: Props) {
  const [weights, setWeights] = useState<ObjectiveWeights>({
    delay_weight: 0.35,
    passenger_weight: 0.35,
    conflict_weight: 0.2,
    buffer_weight: 0.1,
  });

  if (!simulation) return null;

  const strategyChart = simulation.strategies.map((s) => ({
    name: s.strategy_name.split(".")[0],
    Score: s.objective_score,
    "Total Delay (m)": s.total_propagated_delay_min,
  }));

  const paxChart = simulation.passenger_impact.per_station_impact;

  return (
    <div className="space-y-5">
      {mode === "what-if" && (
        <SectionCard
          title="What-If Counterfactual Scenario Arena"
          subtitle="Grouped scenario controls • Compare baseline vs counterfactual weather, buffer, halt, and passenger assumptions"
          icon={<Sliders className="w-4 h-4 text-sky-600" />}
          accent="cyan"
          actions={
            <>
              <button
                onClick={onReset}
                disabled={loading}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-[#F2F7FC] border border-[#CFE0F0] text-slate-700 hover:bg-[#E5EFF9] disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset
              </button>
              <button
                onClick={() => onRunCustom()}
                disabled={loading}
                className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 disabled:opacity-50 text-white shadow-sm"
              >
                {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                {loading ? "Simulating..." : "Run Simulation"}
              </button>
            </>
          }
        >
          {/* Presets */}
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                disabled={loading}
                onClick={() => {
                  setForm((prev) => ({ ...prev, ...p.patch }));
                  onRunCustom(p.patch);
                }}
                className="px-3 py-1.5 rounded-xl text-xs font-medium bg-[#F4F9FE] border border-[#D2E2F0] hover:border-sky-400 hover:text-sky-700 text-slate-700 disabled:opacity-50 transition"
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Grouped Controls */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="bg-[#F4F9FE] border border-[#DCE8F4] rounded-xl p-3.5 space-y-2.5">
              <div className="font-semibold text-sky-800">Train &amp; Initial Delay</div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-slate-500 block mb-1">Origin Stn</label>
                  <select
                    value={form.train1_start_station}
                    onChange={(e) => setForm({ ...form, train1_start_station: e.target.value })}
                    className="w-full bg-white border border-[#CFE0F0] rounded-lg px-2 py-1.5 text-slate-900 outline-none"
                  >
                    {["VSKP", "DVD", "AKP", "YLM", "TUNI", "ANV", "SLO", "RJY"].map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] text-slate-500 block mb-1">Exp Delay (m)</label>
                  <input
                    type="number"
                    min={0}
                    max={180}
                    value={form.train1_initial_delay_min}
                    onChange={(e) =>
                      setForm({ ...form, train1_initial_delay_min: Math.max(0, Number(e.target.value)) })
                    }
                    className="w-full bg-white border border-[#CFE0F0] rounded-lg px-2 py-1.5 text-slate-900 tabular-nums outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="bg-[#F4F9FE] border border-[#DCE8F4] rounded-xl p-3.5 space-y-2.5">
              <div className="font-semibold text-teal-800">Weather, Halt &amp; Buffer</div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-slate-500 block mb-1">Weather</label>
                  <select
                    value={form.weather_category}
                    onChange={(e) =>
                      setForm({ ...form, weather_category: e.target.value as WeatherCategory })
                    }
                    className="w-full bg-white border border-[#CFE0F0] rounded-lg px-2 py-1.5 text-slate-900 outline-none"
                  >
                    <option value="Clear">Clear</option>
                    <option value="Rain">Rain</option>
                    <option value="Fog">Fog</option>
                    <option value="Storm">Storm</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] text-slate-500 block mb-1">
                    Buffer ({form.recovery_buffer_multiplier}x)
                  </label>
                  <input
                    type="range"
                    min={0.4}
                    max={2.0}
                    step={0.1}
                    value={form.recovery_buffer_multiplier}
                    onChange={(e) =>
                      setForm({ ...form, recovery_buffer_multiplier: Number(e.target.value) })
                    }
                    className="w-full accent-sky-600 mt-2"
                  />
                </div>
              </div>
            </div>

            <div className="bg-[#F4F9FE] border border-[#DCE8F4] rounded-xl p-3.5 space-y-2.5">
              <div className="font-semibold text-amber-800">Passenger Assumptions (Synthetic)</div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-slate-500 block mb-1">Exp Pax</label>
                  <input
                    type="number"
                    min={50}
                    max={3000}
                    value={form.train1_passengers}
                    onChange={(e) =>
                      setForm({ ...form, train1_passengers: Math.max(50, Number(e.target.value)) })
                    }
                    className="w-full bg-white border border-[#CFE0F0] rounded-lg px-2 py-1.5 text-slate-900 tabular-nums outline-none"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-500 block mb-1">Pass Pax</label>
                  <input
                    type="number"
                    min={50}
                    max={3000}
                    value={form.train2_passengers}
                    onChange={(e) =>
                      setForm({ ...form, train2_passengers: Math.max(50, Number(e.target.value)) })
                    }
                    className="w-full bg-white border border-[#CFE0F0] rounded-lg px-2 py-1.5 text-slate-900 tabular-nums outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-[#F8FBFF] border border-[#DCE8F4] rounded-xl p-4 text-xs space-y-2.5 tabular-nums">
              <div className="font-semibold text-sky-800">
                Scenario Comparison: {simulation.scenario_name}
              </div>
              <div className="flex justify-between border-b border-[#E2ECF6] pb-1.5">
                <span className="text-slate-600">Simulated Final Delay (RJY):</span>
                <strong className="text-slate-900">
                  {simulation.train1_journey[simulation.train1_journey.length - 1]?.predicted_delay_min} min
                </strong>
              </div>
              <div className="flex justify-between border-b border-[#E2ECF6] pb-1.5">
                <span className="text-slate-600">Clear-Weather Baseline (RJY):</span>
                <strong className="text-teal-700">
                  {simulation.baseline_train1_journey[simulation.baseline_train1_journey.length - 1]?.predicted_delay_min} min
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Simulated Headway Overlaps:</span>
                <strong className="text-rose-600">{simulation.conflicts.length}</strong>
              </div>
            </div>

            <div className="h-48 bg-[#F8FBFF] border border-[#DCE8F4] rounded-xl p-3">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={strategyChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#dce8f4" />
                  <XAxis dataKey="name" stroke="#475569" fontSize={11} />
                  <YAxis stroke="#475569" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#ffffff",
                      borderColor: "#cbd5e1",
                      borderRadius: "10px",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Bar dataKey="Score" fill="#0284c7" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Total Delay (m)" fill="#0d9488" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </SectionCard>
      )}

      {mode === "arena" && (
        <SectionCard
          title="Recovery Decision Arena (5 Simulation-Only Strategies)"
          subtitle="Objective scores computed dynamically from simulation outputs & configurable weights — simulation guidance only, not live railway control"
          icon={<GitCompare className="w-4 h-4 text-sky-600" />}
          accent="cyan"
          actions={
            <button
              onClick={() => onRunCustom({ objective_weights: weights })}
              disabled={loading}
              className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-sky-600 to-teal-600 hover:from-sky-500 hover:to-teal-500 disabled:opacity-50 text-white shadow-sm transition"
            >
              {loading ? "Recalculating..." : "Recalculate Scores"}
            </button>
          }
        >
          {simulation.incident_warning && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              {simulation.incident_warning}
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#F4F9FE] border border-[#DCE8F4] rounded-xl p-3.5 text-xs">
            {(["delay_weight", "passenger_weight", "conflict_weight", "buffer_weight"] as const).map((k) => (
              <div key={k}>
                <label className="text-[11px] font-medium text-slate-600 block tabular-nums">
                  {k.replace("_weight", "").toUpperCase()} Weight ({weights[k].toFixed(2)})
                </label>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={weights[k]}
                  onChange={(e) => setWeights({ ...weights, [k]: Number(e.target.value) })}
                  className="w-full accent-sky-600 mt-1.5"
                />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3">
            {simulation.strategies.map((s) => (
              <div
                key={s.strategy_id}
                className={`p-4 rounded-xl border transition ${
                  s.recommended_in_simulation
                    ? "bg-teal-50/70 border-teal-300 shadow-sm"
                    : "bg-[#F8FBFF] border-[#DCE8F4]"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-slate-900">{s.strategy_name}</span>
                    {s.recommended_in_simulation && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-teal-100 text-teal-800 border border-teal-300">
                        <CheckCircle2 className="w-3 h-3" /> Top Simulated Score
                      </span>
                    )}
                    {s.flagged_by_incident && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] bg-amber-100 text-amber-800 border border-amber-200">
                        Flagged: Active Incident
                      </span>
                    )}
                  </div>
                  <span className="text-sm font-bold text-sky-700 tabular-nums">
                    Score: {s.objective_score} / 100
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1">{s.description}</p>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mt-3 text-xs tabular-nums">
                  <div className="bg-white border border-[#DCE8F4] p-2 rounded-lg">
                    <span className="text-[10px] text-slate-500 block">Final Delay (E/P)</span>
                    <strong className="text-slate-900">
                      {s.final_delay_train1_min}m / {s.final_delay_train2_min}m
                    </strong>
                  </div>
                  <div className="bg-white border border-[#DCE8F4] p-2 rounded-lg">
                    <span className="text-[10px] text-slate-500 block">Delay Saved</span>
                    <strong className="text-teal-700">{s.delay_reduction_min}m</strong>
                  </div>
                  <div className="bg-white border border-[#DCE8F4] p-2 rounded-lg">
                    <span className="text-[10px] text-slate-500 block">Pax-Min Lost</span>
                    <strong className="text-amber-700">
                      {s.passenger_minutes_lost.toLocaleString()}
                    </strong>
                  </div>
                  <div className="bg-white border border-[#DCE8F4] p-2 rounded-lg">
                    <span className="text-[10px] text-slate-500 block">Fairness Score</span>
                    <strong className="text-blue-700">{s.fairness_score}</strong>
                  </div>
                  <div className="bg-white border border-[#DCE8F4] p-2 rounded-lg">
                    <span className="text-[10px] text-slate-500 block">Conflicts</span>
                    <strong className="text-rose-600">{s.potential_conflicts_count}</strong>
                  </div>
                </div>
                <p className="text-[11px] text-slate-600 mt-2">
                  <strong className="text-slate-800">Simulated Trade-off:</strong> {s.trade_offs}
                </p>
                <div className="mt-3 flex justify-end">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      const patch: Partial<SimulateRequest> = {
                        scenario_name: s.strategy_name,
                        recovery_buffer_multiplier:
                          s.strategy_id === "TIMETABLE_ADJUST"
                            ? 1.5
                            : s.strategy_id === "PRIORITY_ADJUST"
                            ? 1.3
                            : s.strategy_id === "HOLDING_STRATEGY"
                            ? 1.2
                            : s.strategy_id === "CUSTOM_ASSUMPTION"
                            ? 1.25
                            : 1.0,
                      };
                      setForm((prev) => ({
                        ...prev,
                        scenario_name: s.strategy_name,
                        recovery_buffer_multiplier: patch.recovery_buffer_multiplier ?? prev.recovery_buffer_multiplier,
                      }));
                      onRunCustom(patch);
                    }}
                    className="px-3 py-1.5 rounded-xl text-[11px] font-semibold bg-white border border-sky-200 text-sky-700 hover:bg-sky-50 hover:border-sky-400 disabled:opacity-50 transition"
                  >
                    Apply Strategy in Simulation
                  </button>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      {mode === "passenger" && (
        <SectionCard
          title="Passenger Impact & Fairness Intelligence"
          subtitle={simulation.passenger_impact.assumption_label}
          icon={<Users className="w-4 h-4 text-blue-600" />}
          accent="purple"
        >
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <MetricTile
              label="Total Passenger-Min Lost"
              value={simulation.passenger_impact.total_passenger_minutes_lost.toLocaleString()}
              sublabel="Synthetic rider assumption"
              tone="amber"
            />
            <MetricTile
              label="Connecting Train Impact"
              value={`${simulation.passenger_impact.train2_passenger_minutes.toLocaleString()} pax-m`}
              sublabel={`17240 Pass (${simulation.passenger_impact.other_train_impact_pct}% share)`}
              tone="purple"
            />
            <MetricTile
              label="Corridor Fairness Score"
              value={`${simulation.passenger_impact.fairness_score} / 100`}
              tone="emerald"
            />
            <MetricTile
              label="Priority Train Impact Share"
              value={`${simulation.passenger_impact.priority_service_impact_pct}%`}
              sublabel={`12727 Exp (${simulation.passenger_impact.train1_passenger_minutes.toLocaleString()} pax-m)`}
              tone="cyan"
            />
          </div>

          <div className="h-52 bg-[#F8FBFF] border border-[#DCE8F4] rounded-xl p-3">
            <div className="text-xs font-semibold text-slate-700 mb-2">
              Estimated Station-Wise Passenger-Minutes Impact (Synthetic Assumptions)
            </div>
            <ResponsiveContainer width="100%" height="88%">
              <BarChart data={paxChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#dce8f4" />
                <XAxis dataKey="station" stroke="#475569" fontSize={11} />
                <YAxis stroke="#475569" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#ffffff",
                    borderColor: "#cbd5e1",
                    borderRadius: "10px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="passenger_minutes" name="Passenger-Min" fill="#0284c7" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      )}
      {smartScheduleSlot}
    </div>
  );
}
