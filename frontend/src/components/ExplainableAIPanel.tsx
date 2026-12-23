import React, { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertCircle,
  Brain,
  Info,
  Loader2,
  ShieldCheck,
  Sparkles,
  Train,
} from "lucide-react";
import type {
  DayOfWeekType,
  PredictRequest,
  PredictResponse,
  PredictionHistoryRecord,
  TimeOfTravel,
  TrainRecord,
  WeatherCategory,
} from "../types";
import {
  getDelaySeverityLabel,
  parseTrainRecord,
  type TrainPositionSnapshot,
} from "../utils/trainHelpers";
import type { TwinFormState } from "./DigitalTwinPanel";
import { SectionCard, StatusBadge } from "./ui/ControlPrimitives";

interface Props {
  mode: "analysis" | "explainable";
  prediction: PredictResponse | null;
  onPredict: (payload: PredictRequest) => void;
  loading: boolean;
  trains: TrainRecord[];
  selectedTrainId: string;
  onSelectTrain: (trainId: string) => void;
  snapshot: TrainPositionSnapshot | null;
  twinForm: TwinFormState;
  predictionHistory?: PredictionHistoryRecord[];
  smartScheduleSlot?: React.ReactNode;
}

export default function ExplainableAIPanel({
  mode,
  prediction,
  onPredict,
  loading,
  trains,
  selectedTrainId,
  onSelectTrain,
  snapshot,
  twinForm,
  predictionHistory = [],
  smartScheduleSlot,
}: Props) {
  const [form, setForm] = useState<PredictRequest>({
    train_id: selectedTrainId || "12727_GODAVARI_EXP",
    station_code: snapshot?.currentStation.station_code || "DVD",
    previous_delay_min: snapshot?.currentDelayMin ?? 25,
    weather_category: twinForm.weather_category,
    rainfall_mm: twinForm.rainfall_mm,
    fog_severity: twinForm.fog_severity,
    scheduled_travel_time_min: snapshot?.nextStation?.scheduled_travel_time_min ?? 18,
    actual_simulated_travel_time_min: snapshot?.nextStation?.simulated_travel_time_min ?? 24,
    halt_duration_min: snapshot?.currentStation.halt_duration_min ?? 2,
    recovery_buffer_min: snapshot?.nextStation?.recovery_buffer_min ?? 1.8,
    time_of_travel: twinForm.time_of_travel,
    day_of_week: twinForm.day_of_week,
  });

  // Keep form synchronized when user selects a different train via Train Search
  useEffect(() => {
    setForm((prev) => ({
      ...prev,
      train_id: selectedTrainId,
      station_code: snapshot?.currentStation.station_code || prev.station_code,
      previous_delay_min: snapshot?.currentDelayMin ?? prev.previous_delay_min,
      weather_category: twinForm.weather_category,
      rainfall_mm: twinForm.rainfall_mm,
      fog_severity: twinForm.fog_severity,
      scheduled_travel_time_min:
        snapshot?.nextStation?.scheduled_travel_time_min ?? prev.scheduled_travel_time_min,
      actual_simulated_travel_time_min:
        snapshot?.nextStation?.simulated_travel_time_min ?? prev.actual_simulated_travel_time_min,
      halt_duration_min: snapshot?.currentStation.halt_duration_min ?? prev.halt_duration_min,
      recovery_buffer_min:
        snapshot?.nextStation?.recovery_buffer_min ?? prev.recovery_buffer_min,
      time_of_travel: twinForm.time_of_travel,
      day_of_week: twinForm.day_of_week,
    }));
  }, [selectedTrainId, snapshot, twinForm]);

  const parsedTrains = trains.map(parseTrainRecord);
  const selectedTrain = parsedTrains.find((t) => t.id === selectedTrainId) || parsedTrains[0] || null;

  const modelFactors =
    prediction?.contributing_factors.filter((f) => !f.attribution_type.includes("Rule-Based")) ?? [];
  const ruleFactors =
    prediction?.contributing_factors.filter((f) => f.attribution_type.includes("Rule-Based")) ?? [];

  const localBarData = modelFactors.slice(0, 7).map((f) => ({
    name: f.factor.replace("Scheduled ", "").replace("Simulated ", "Sim "),
    impact: f.local_impact_min,
  }));

  // Deterministic baseline formula matching corridor.py (no fabricated values)
  const travelOverrun = Math.max(
    0,
    form.actual_simulated_travel_time_min - form.scheduled_travel_time_min
  );
  const deterministicBaselineMin = Number(
    Math.max(0, form.previous_delay_min + travelOverrun - form.recovery_buffer_min).toFixed(1)
  );

  const baselineCompareData = prediction
    ? [
        {
          name: "Delay (min)",
          "ML Prediction (RF)": prediction.predicted_next_delay_min,
          "Deterministic Formula": deterministicBaselineMin,
          "Entering Delay": form.previous_delay_min,
        },
      ]
    : [];

  // Derive possible reasons honestly from actual simulation inputs & model context (no invented %)
  const derivedReasons: Array<{ title: string; detail: string; source: string }> = [];
  if (form.previous_delay_min > 0) {
    derivedReasons.push({
      title: "Inherited Upstream Delay",
      detail: `Train enters ${form.station_code} already delayed by ${form.previous_delay_min} min, which carries forward into downstream blocks.`,
      source: "Simulation Input",
    });
  }
  if (form.weather_category !== "Clear") {
    derivedReasons.push({
      title: `${form.weather_category} Weather Conditions`,
      detail: `Simulated ${form.weather_category.toLowerCase()} (rainfall=${form.rainfall_mm} mm, fog severity=${form.fog_severity}) extends block travel time.`,
      source: "Weather Input",
    });
  }
  if (twinForm.recovery_buffer_multiplier < 0.95) {
    derivedReasons.push({
      title: "Reduced Operational Recovery Buffer",
      detail: `Buffer multiplier is set to ${twinForm.recovery_buffer_multiplier}x, limiting the timetable's ability to absorb upstream delays.`,
      source: "What-If Parameter",
    });
  }
  const paxCount =
    selectedTrainId === "17240_VSKP_RJY_PASS"
      ? twinForm.train2_passengers
      : twinForm.train1_passengers;
  if (paxCount >= 1200 || twinForm.halt_duration_delta_min > 0) {
    derivedReasons.push({
      title: "Passenger & Halt Demand Pressure",
      detail: `Synthetic passenger load (${paxCount} pax) and halt delta (${twinForm.halt_duration_delta_min >= 0 ? "+" : ""}${twinForm.halt_duration_delta_min} min) influence station dwell.`,
      source: "Synthetic Assumption",
    });
  }
  if (derivedReasons.length === 0) {
    derivedReasons.push({
      title: "Nominal Clear-Weather Operations",
      detail: "No major upstream delay, adverse weather, or reduced buffer inputs are active in this scenario.",
      source: "Simulation Input",
    });
  }

  const severityLabel = prediction
    ? getDelaySeverityLabel(prediction.predicted_next_delay_min)
    : snapshot
    ? getDelaySeverityLabel(snapshot.predictedNextDelayMin)
    : "Low / On Time";

  return (
    <div className="space-y-5">
      {/* AI Delay Analysis Page ONLY */}
      {mode === "analysis" && (
        <SectionCard
          title="AI Delay Analysis — Selected Train Snapshot"
          subtitle="Derived strictly from active simulation inputs, journey propagation, and the simulation-trained RandomForestRegressor"
          icon={<Train className="w-4 h-4 text-sky-600" />}
          accent="cyan"
          actions={
            <button
              onClick={() => onPredict(form)}
              disabled={loading}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 disabled:opacity-50 text-white shadow-sm transition"
            >
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              {loading ? "Analyzing..." : "Run ML Prediction"}
            </button>
          }
        >
        {/* Train Selector Bar */}
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs">
          <div className="bg-[#F3F8FD] border border-[#D4E3F2] rounded-xl p-3">
            <div className="text-[10px] text-slate-500">Train Number</div>
            <div className="font-bold text-slate-900 mt-0.5 tabular-nums">
              {selectedTrain?.number ?? (selectedTrainId === "17240_VSKP_RJY_PASS" ? "17240" : "12727")}
            </div>
          </div>
          <div className="bg-[#F3F8FD] border border-[#D4E3F2] rounded-xl p-3">
            <div className="text-[10px] text-slate-500">Train Name</div>
            <div className="font-bold text-slate-900 mt-0.5 truncate">
              {selectedTrain?.shortName ?? "Godavari Express"}
            </div>
          </div>
          <div className="bg-[#F3F8FD] border border-[#D4E3F2] rounded-xl p-3">
            <div className="text-[10px] text-slate-500">Current Location</div>
            <div className="font-bold text-sky-700 mt-0.5">
              {snapshot ? `${snapshot.currentStation.station_name} (${snapshot.currentStation.station_code})` : form.station_code}
            </div>
          </div>
          <div className="bg-[#F3F8FD] border border-[#D4E3F2] rounded-xl p-3">
            <div className="text-[10px] text-slate-500">Current Delay</div>
            <div className="font-bold text-amber-700 mt-0.5 tabular-nums">
              {snapshot?.currentDelayMin ?? form.previous_delay_min} min
            </div>
          </div>
          <div className="bg-[#F3F8FD] border border-[#D4E3F2] rounded-xl p-3">
            <div className="text-[10px] text-slate-500">Predicted Next Delay</div>
            <div className="font-bold text-blue-700 mt-0.5 tabular-nums">
              {prediction?.predicted_next_delay_min ?? snapshot?.predictedNextDelayMin ?? "--"} min
            </div>
          </div>
          <div className="bg-[#F3F8FD] border border-[#D4E3F2] rounded-xl p-3">
            <div className="text-[10px] text-slate-500">Dest Delay (RJY)</div>
            <div className="font-bold text-slate-900 mt-0.5 tabular-nums flex items-center justify-between gap-1">
              <span>{snapshot ? `${snapshot.destinationDelayMin}m` : "--"}</span>
              <StatusBadge status={severityLabel} />
            </div>
          </div>
        </div>

        {/* Possible Reasons for Delay (no invented percentages) */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-slate-700">
            Possible Reasons for Delay (Simulation Inputs &amp; Model Context)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
            {derivedReasons.map((r) => (
              <div
                key={r.title}
                className="p-3 rounded-xl bg-white border border-[#DCE8F4] shadow-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-semibold text-slate-900">{r.title}</span>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">{r.detail}</p>
                <span className="inline-block text-[9px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200">
                  {r.source}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Model Feature Inputs */}
        <div className="pt-3 border-t border-[#E1ECF6] grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 text-xs">
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Train</label>
            <select
              value={form.train_id}
              onChange={(e) => {
                onSelectTrain(e.target.value);
                setForm({ ...form, train_id: e.target.value });
              }}
              className="w-full bg-[#F5F9FE] border border-[#CFE0F0] rounded-xl px-2 py-1.5 text-slate-900 outline-none"
            >
              <option value="12727_GODAVARI_EXP">12727 Godavari Exp</option>
              <option value="17240_VSKP_RJY_PASS">17240 VSKP-RJY Pass</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Station</label>
            <select
              value={form.station_code}
              onChange={(e) => setForm({ ...form, station_code: e.target.value })}
              className="w-full bg-[#F5F9FE] border border-[#CFE0F0] rounded-xl px-2 py-1.5 text-slate-900 outline-none"
            >
              {["VSKP", "DVD", "AKP", "YLM", "TUNI", "ANV", "SLO"].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Prev Delay (min)</label>
            <input
              type="number"
              min={0}
              max={240}
              value={form.previous_delay_min}
              onChange={(e) =>
                setForm({ ...form, previous_delay_min: Math.max(0, Number(e.target.value)) })
              }
              className="w-full bg-[#F5F9FE] border border-[#CFE0F0] rounded-xl px-2 py-1.5 text-slate-900 tabular-nums outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Weather</label>
            <select
              value={form.weather_category}
              onChange={(e) =>
                setForm({ ...form, weather_category: e.target.value as WeatherCategory })
              }
              className="w-full bg-[#F5F9FE] border border-[#CFE0F0] rounded-xl px-2 py-1.5 text-slate-900 outline-none"
            >
              <option value="Clear">Clear</option>
              <option value="Rain">Rain</option>
              <option value="Fog">Fog</option>
              <option value="Storm">Storm</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Fog Severity (0–1)</label>
            <input
              type="number"
              step="0.1"
              min="0"
              max="1"
              value={form.fog_severity}
              onChange={(e) => setForm({ ...form, fog_severity: Number(e.target.value) })}
              className="w-full bg-[#F5F9FE] border border-[#CFE0F0] rounded-xl px-2 py-1.5 text-slate-900 tabular-nums outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Rainfall (mm)</label>
            <input
              type="number"
              min="0"
              max="200"
              value={form.rainfall_mm}
              onChange={(e) => setForm({ ...form, rainfall_mm: Number(e.target.value) })}
              className="w-full bg-[#F5F9FE] border border-[#CFE0F0] rounded-xl px-2 py-1.5 text-slate-900 tabular-nums outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Sched Travel (m)</label>
            <input
              type="number"
              min={5}
              value={form.scheduled_travel_time_min}
              onChange={(e) =>
                setForm({ ...form, scheduled_travel_time_min: Number(e.target.value) })
              }
              className="w-full bg-[#F5F9FE] border border-[#CFE0F0] rounded-xl px-2 py-1.5 text-slate-900 tabular-nums outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Sim Travel (m)</label>
            <input
              type="number"
              min={5}
              value={form.actual_simulated_travel_time_min}
              onChange={(e) =>
                setForm({ ...form, actual_simulated_travel_time_min: Number(e.target.value) })
              }
              className="w-full bg-[#F5F9FE] border border-[#CFE0F0] rounded-xl px-2 py-1.5 text-slate-900 tabular-nums outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Halt (m)</label>
            <input
              type="number"
              min={0}
              value={form.halt_duration_min}
              onChange={(e) => setForm({ ...form, halt_duration_min: Number(e.target.value) })}
              className="w-full bg-[#F5F9FE] border border-[#CFE0F0] rounded-xl px-2 py-1.5 text-slate-900 tabular-nums outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Buffer (m)</label>
            <input
              type="number"
              step="0.2"
              min={0}
              value={form.recovery_buffer_min}
              onChange={(e) => setForm({ ...form, recovery_buffer_min: Number(e.target.value) })}
              className="w-full bg-[#F5F9FE] border border-[#CFE0F0] rounded-xl px-2 py-1.5 text-slate-900 tabular-nums outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Time of Travel</label>
            <select
              value={form.time_of_travel}
              onChange={(e) =>
                setForm({ ...form, time_of_travel: e.target.value as TimeOfTravel })
              }
              className="w-full bg-[#F5F9FE] border border-[#CFE0F0] rounded-xl px-2 py-1.5 text-slate-900 outline-none"
            >
              <option value="Morning">Morning</option>
              <option value="Afternoon">Afternoon</option>
              <option value="Evening">Evening</option>
              <option value="Night">Night</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Day of Week</label>
            <select
              value={form.day_of_week}
              onChange={(e) => setForm({ ...form, day_of_week: e.target.value as DayOfWeekType })}
              className="w-full bg-[#F5F9FE] border border-[#CFE0F0] rounded-xl px-2 py-1.5 text-slate-900 outline-none"
            >
              <option value="Weekday">Weekday</option>
              <option value="Weekend">Weekend</option>
            </select>
          </div>
        </div>

        {/* Focused Prediction Chart for AI Delay Analysis Page */}
        {prediction && (
          <div className="pt-3 border-t border-[#E1ECF6] h-56 bg-[#F8FBFF] border border-[#DCE8F4] rounded-2xl p-3">
            <div className="text-xs font-semibold text-slate-800 mb-1">
              Delay Prediction Overview — Entering vs Predicted Delay (Minutes)
            </div>
            <ResponsiveContainer width="100%" height="88%">
              <BarChart data={baselineCompareData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#dce8f4" />
                <XAxis dataKey="name" stroke="#475569" fontSize={11} />
                <YAxis stroke="#475569" fontSize={11} unit="m" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#ffffff",
                    borderColor: "#cbd5e1",
                    borderRadius: "10px",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Bar dataKey="Entering Delay" fill="#94a3b8" radius={[6, 6, 0, 0]} />
                <Bar dataKey="ML Prediction (RF)" fill="#2563eb" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Deterministic Formula" fill="#0d9488" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </SectionCard>
      )}

      {/* Explainable AI Page ONLY */}
      {mode === "explainable" && prediction && (
        <SectionCard
          title="Explainable AI-Based Delay Analysis"
          subtitle="SIMULATION-TRAINED ML MODEL • Transparent breakdown separating model sensitivity from rule-based domain context"
          icon={<Brain className="w-4 h-4 text-blue-600" />}
          accent="purple"
        >
          {/* 1. Prediction Summary + 4. Uncertainty Band */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 bg-gradient-to-br from-[#F4F8FF] to-white border border-blue-200 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-blue-700 uppercase tracking-wider">
                  1. Prediction Summary
                </span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                  From {prediction.station_code}
                </span>
              </div>
              <div className="flex items-baseline gap-3">
                <span className="text-4xl font-bold text-slate-900 tabular-nums">
                  {prediction.predicted_next_delay_min} min
                </span>
                <span
                  className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                    prediction.delay_change_min > 0
                      ? "bg-rose-50 text-rose-700 border-rose-200"
                      : "bg-teal-50 text-teal-700 border-teal-200"
                  }`}
                >
                  {prediction.delay_change_min > 0
                    ? `+${prediction.delay_change_min}m change`
                    : `${prediction.delay_change_min}m change`}
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {prediction.prediction_explanation}
              </p>

              {/* 4. Confidence / Uncertainty */}
              <div className="p-3 rounded-xl bg-white border border-[#DCE8F4] space-y-1">
                <div className="text-[11px] font-semibold text-slate-800 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-sky-600" />
                  4. Prediction Confidence / Uncertainty Band
                </div>
                <div className="text-xs font-bold text-sky-800 tabular-nums">
                  15–85% Tree Band: [{prediction.confidence_interval_min[0]}m,{" "}
                  {prediction.confidence_interval_min[1]}m] • Std: ±{prediction.uncertainty_std_min}m
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Predictions are not 100% accurate. This range shows disagreement among the 140 decision trees in the
                  synthetic RandomForest ensemble.
                </p>
              </div>
            </div>

            {/* 2. Main Delay Factors Chart */}
            <div className="lg:col-span-7 bg-[#F8FBFF] border border-[#DCE8F4] rounded-2xl p-4">
              <div className="text-xs font-semibold text-slate-800 mb-1">
                2. Main Delay Factors — Local Sensitivity (Minutes Shifted vs Neutral Baseline)
              </div>
              <p className="text-[11px] text-slate-500 mb-2">
                Positive values push predicted delay higher; negative values indicate recovery/reduction.
              </p>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={localBarData} layout="vertical" margin={{ left: 10, right: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#dce8f4" />
                    <XAxis type="number" stroke="#475569" fontSize={10} unit="m" />
                    <YAxis type="category" dataKey="name" stroke="#334155" fontSize={10} width={125} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#ffffff",
                        borderColor: "#cbd5e1",
                        borderRadius: "10px",
                        fontSize: "12px",
                      }}
                    />
                    <Bar dataKey="impact" name="Local Impact (m)" radius={[0, 6, 6, 0]}>
                      {localBarData.map((d, i) => (
                        <Cell key={i} fill={d.impact >= 0 ? "#0284c7" : "#0d9488"} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* 3. Explainable AI Insights (Model vs Rule-Based) + 5. Prediction vs Baseline */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 bg-[#F8FBFF] border border-[#DCE8F4] rounded-2xl p-4 space-y-2.5">
              <div className="text-xs font-semibold text-blue-800">
                3a. Model-Derived Feature Sensitivity
              </div>
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {modelFactors.map((f, i) => (
                  <div
                    key={i}
                    className="p-2.5 rounded-xl bg-white border border-[#DCE8F4] flex justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-slate-900">
                        {f.factor} <span className="text-sky-700">({f.input_value})</span>
                      </div>
                      <div className="text-slate-600 mt-0.5 text-[11px]">{f.explanation}</div>
                    </div>
                    <span
                      className={`shrink-0 h-fit px-2 py-0.5 rounded-md font-bold tabular-nums text-[11px] ${
                        f.local_impact_min > 0
                          ? "bg-amber-50 text-amber-700 border border-amber-200"
                          : f.local_impact_min < 0
                          ? "bg-teal-50 text-teal-700 border border-teal-200"
                          : "bg-slate-100 text-slate-600 border border-slate-200"
                      }`}
                    >
                      {f.local_impact_min > 0 ? `+${f.local_impact_min}m` : `${f.local_impact_min}m`}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-3 bg-[#F8FBFF] border border-[#DCE8F4] rounded-2xl p-4 space-y-2.5">
              <div className="text-xs font-semibold text-teal-800">
                3b. Rule-Based Domain Context
              </div>
              {ruleFactors.map((rf, i) => (
                <div key={i} className="p-3 rounded-xl bg-white border border-teal-200/80 text-xs">
                  <div className="font-semibold text-slate-900">
                    {rf.factor} ({rf.input_value})
                  </div>
                  <p className="text-slate-600 mt-1 text-[11px] leading-relaxed">{rf.explanation}</p>
                </div>
              ))}
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  Statistical sensitivity in a synthetic dataset—not live Indian Railways physical causation.
                </span>
              </div>
              <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-[11px] text-sky-900 flex items-start gap-2">
                <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                <span>
                  In simple terms: entering delay and weather push the predicted delay upward, while recovery buffer
                  helps reduce it.
                </span>
              </div>
            </div>

            <div className="lg:col-span-4 bg-[#F8FBFF] border border-[#DCE8F4] rounded-2xl p-4 space-y-2">
              <div className="text-xs font-semibold text-slate-800">
                5. ML Prediction vs Deterministic Baseline
              </div>
              <p className="text-[11px] text-slate-500">
                Compares RandomForest output against{" "}
                <code className="text-sky-700 font-semibold">MAX(0, delay + overrun − buffer)</code>.
              </p>
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={baselineCompareData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#dce8f4" />
                    <XAxis dataKey="name" stroke="#475569" fontSize={11} />
                    <YAxis stroke="#475569" fontSize={11} unit="m" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#ffffff",
                        borderColor: "#cbd5e1",
                        borderRadius: "10px",
                        fontSize: "12px",
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: "10px" }} />
                    <Bar dataKey="Entering Delay" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="ML Prediction (RF)" fill="#2563eb" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Deterministic Formula" fill="#0d9488" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </SectionCard>
      )}

      {mode === "explainable" && !prediction && (
        <SectionCard
          title="Explainable AI-Based Delay Analysis"
          subtitle="Run a prediction from AI Delay Analysis to inspect model sensitivity and uncertainty"
          icon={<Brain className="w-4 h-4 text-blue-600" />}
          accent="purple"
        >
          <p className="text-xs text-slate-500">
            No prediction result loaded yet. Open AI Delay Analysis and click Run ML Prediction.
          </p>
        </SectionCard>
      )}

      {predictionHistory.length > 0 && (
        <SectionCard
          title="Persisted ML Prediction History"
          subtitle="Latest predictions stored in the database via /api/predictions/history"
          icon={<Sparkles className="w-4 h-4 text-teal-600" />}
          accent="cyan"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-[11px] uppercase tracking-wider text-slate-500 border-b border-[#DCE8F4]">
                <tr>
                  <th className="py-2 pr-3">Train</th>
                  <th className="py-2 pr-3">Station</th>
                  <th className="py-2 pr-3">Weather</th>
                  <th className="py-2 pr-3 text-right">Prev Delay</th>
                  <th className="py-2 pr-3 text-right">Predicted</th>
                  <th className="py-2 pr-3 text-right">Uncertainty</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAF2FA] tabular-nums">
                {predictionHistory.slice(0, 6).map((row) => (
                  <tr key={row.id} className="hover:bg-[#F5F9FE]">
                    <td className="py-2 pr-3 font-medium text-slate-800">{row.train_id}</td>
                    <td className="py-2 pr-3 font-semibold text-sky-700">{row.station_code}</td>
                    <td className="py-2 pr-3 text-slate-600">{row.weather_category}</td>
                    <td className="py-2 pr-3 text-right text-slate-600">{row.previous_delay_min}m</td>
                    <td className="py-2 pr-3 text-right font-bold text-blue-700">
                      {row.predicted_next_delay_min}m
                    </td>
                    <td className="py-2 pr-3 text-right text-slate-500">±{row.uncertainty_std_min}m</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}
      {mode === "analysis" && smartScheduleSlot}
    </div>
  );
}
