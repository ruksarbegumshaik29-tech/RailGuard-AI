import React, { useEffect, useMemo, useState } from "react";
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
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Info,
  Loader2,
  Play,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  Square,
  Train,
  Users,
} from "lucide-react";
import { api } from "../services/api";
import type {
  ApplyScheduleParams,
  MultiTrainConflictResponse,
  MultiTrainOptimizeResponse,
  MultiTrainRecord,
  MultiTrainResultRow,
  MultiTrainType,
  PriorityPolicy,
} from "../types";
import type { TwinFormState } from "./DigitalTwinPanel";
import { SectionCard } from "./ui/ControlPrimitives";

interface Props {
  form: TwinFormState;
  multiResult: MultiTrainOptimizeResponse | null;
  setMultiResult: (res: MultiTrainOptimizeResponse | null) => void;
  applied: boolean;
  onApplyToDigitalTwin: (res: MultiTrainOptimizeResponse, params: ApplyScheduleParams) => Promise<void> | void;
  onNavigateToDigitalTwin: () => void;
}

const TRAIN_TYPES: Array<"All" | MultiTrainType> = [
  "All",
  "Superfast",
  "Express",
  "Intercity",
  "Passenger",
  "Special",
];

const POLICY_OPTIONS: Array<{ value: PriorityPolicy; label: string }> = [
  { value: "BALANCED_FAIRNESS", label: "Balanced Fairness" },
  { value: "EXPRESS_FIRST", label: "Express First" },
  { value: "PASSENGER_FIRST", label: "Passenger First" },
  { value: "CONFLICT_FREE", label: "Conflict Free" },
];

const STATUS_BADGE_MAP: Record<string, string> = {
  "On Time": "bg-teal-50 border-teal-200 text-teal-800",
  Delayed: "bg-amber-50 border-amber-200 text-amber-800",
  "Severely Delayed": "bg-rose-50 border-rose-200 text-rose-800",
};

const TYPE_BADGE_MAP: Record<string, string> = {
  Superfast: "bg-blue-50 border-blue-200 text-blue-700",
  Express: "bg-sky-50 border-sky-200 text-sky-700",
  Intercity: "bg-indigo-50 border-indigo-200 text-indigo-700",
  Passenger: "bg-slate-100 border-slate-300 text-slate-700",
  Special: "bg-amber-50 border-amber-200 text-amber-700",
};

export default function MultiTrainSmartSchedulingPanel({
  form,
  multiResult,
  setMultiResult,
  applied,
  onApplyToDigitalTwin,
  onNavigateToDigitalTwin,
}: Props) {
  const [trains, setTrains] = useState<MultiTrainRecord[]>([]);
  const [loadingTrains, setLoadingTrains] = useState(false);
  const [trainsError, setTrainsError] = useState<string | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"All" | MultiTrainType>("All");
  const [priorityFilter, setPriorityFilter] = useState<string>("All");
  const [statusFilter, setStatusFilter] = useState<string>("All");

  // Optimizer controls
  const [policy, setPolicy] = useState<PriorityPolicy>("BALANCED_FAIRNESS");
  const [maxShift, setMaxShift] = useState(14);
  const [minHeadway, setMinHeadway] = useState(10);
  const [allowShift, setAllowShift] = useState(true);
  const [allowHalt, setAllowHalt] = useState(true);
  const [allowBuffer, setAllowBuffer] = useState(true);

  const [conflictsPreview, setConflictsPreview] = useState<MultiTrainConflictResponse | null>(null);
  const [loadingConflicts, setLoadingConflicts] = useState(false);
  const [loadingOptimize, setLoadingOptimize] = useState(false);
  const [applyingTwin, setApplyingTwin] = useState(false);
  const [optError, setOptError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<"compare" | "original" | "optimized" | "conflicts">("compare");
  const [expandedTrainId, setExpandedTrainId] = useState<string | null>(null);

  const loadTrains = async () => {
    setLoadingTrains(true);
    setTrainsError(null);
    try {
      const res = await api.multiTrains({
        weather_category: form.weather_category,
        rainfall_mm: form.rainfall_mm,
        fog_severity: form.fog_severity,
      });
      setTrains(res.trains);
      setSelectedIds(new Set(res.trains.map((t) => t.id)));
    } catch (err) {
      setTrainsError(err instanceof Error ? err.message : "Failed to load simulated multi-train dataset.");
    } finally {
      setLoadingTrains(false);
    }
  };

  useEffect(() => {
    void loadTrains();
    // Load dataset when weather context changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.weather_category, form.rainfall_mm, form.fog_severity]);

  const filteredTrains = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return trains.filter((t) => {
      if (q && !t.number.toLowerCase().includes(q) && !t.name.toLowerCase().includes(q)) {
        return false;
      }
      if (typeFilter !== "All" && t.type !== typeFilter) return false;
      if (priorityFilter !== "All" && String(t.priority) !== priorityFilter) return false;
      if (statusFilter !== "All" && t.status !== statusFilter) return false;
      return true;
    });
  }, [trains, searchQuery, typeFilter, priorityFilter, statusFilter]);

  const resultById = useMemo(() => {
    const map = new Map<string, MultiTrainResultRow>();
    if (multiResult) {
      for (const r of multiResult.trains) map.set(r.id, r);
    }
    return map;
  }, [multiResult]);

  const toggleTrain = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllVisible = () => {
    setSelectedIds(new Set(trains.map((t) => t.id)));
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
  };

  const buildPayload = (ids: string[]) => ({
    train_ids: ids,
    priority_policy: policy,
    weather_category: form.weather_category,
    rainfall_mm: form.rainfall_mm,
    fog_severity: form.fog_severity,
    recovery_buffer_multiplier: form.recovery_buffer_multiplier,
    halt_duration_delta_min: form.halt_duration_delta_min,
    time_of_travel: form.time_of_travel,
    day_of_week: form.day_of_week,
    allow_departure_shift: allowShift,
    max_departure_shift_min: maxShift,
    allow_halt_optimization: allowHalt,
    allow_buffer_optimization: allowBuffer,
    min_safe_headway_min: minHeadway,
  });

  const handleDetectConflicts = async (overrideAll = false) => {
    const ids = overrideAll ? [] : Array.from(selectedIds);
    if (!overrideAll && ids.length < 2) {
      setOptError("Select at least 2 trains to detect corridor conflicts.");
      return;
    }
    setLoadingConflicts(true);
    setOptError(null);
    try {
      const res = await api.detectMultiConflicts(buildPayload(ids));
      setConflictsPreview(res);
    } catch (err) {
      setOptError(err instanceof Error ? err.message : "Conflict detection failed.");
    } finally {
      setLoadingConflicts(false);
    }
  };

  const handleOptimize = async (optimizeAll: boolean) => {
    const ids = optimizeAll ? [] : Array.from(selectedIds);
    if (!optimizeAll && ids.length < 2) {
      setOptError("Select at least 2 trains to run multi-train optimization.");
      return;
    }
    if (optimizeAll && trains.length > 0) {
      setSelectedIds(new Set(trains.map((t) => t.id)));
    }
    setLoadingOptimize(true);
    setOptError(null);
    try {
      const res = await api.optimizeMultiSchedule(buildPayload(ids));
      setMultiResult(res);
      setActiveTab("compare");
    } catch (err) {
      setOptError(err instanceof Error ? err.message : "Multi-train optimization failed.");
    } finally {
      setLoadingOptimize(false);
    }
  };

  const handleApply = async () => {
    if (!multiResult) return;
    setApplyingTwin(true);
    setOptError(null);
    try {
      await api.applyMultiSchedule();
      await onApplyToDigitalTwin(multiResult, multiResult.recommended_apply_params);
    } catch (err) {
      setOptError(err instanceof Error ? err.message : "Failed to apply optimized schedule to Digital Twin.");
    } finally {
      setApplyingTwin(false);
    }
  };

  const chartData = useMemo(() => {
    if (!multiResult) return [];
    return multiResult.trains.map((t) => ({
      name: t.number,
      fullName: `${t.number} ${t.name}`,
      "Original Delay (m)": t.original_dest_delay_min,
      "Optimized Delay (m)": t.optimized_dest_delay_min,
    }));
  }, [multiResult]);

  const demoStep = applied
    ? 5
    : multiResult
      ? 4
      : conflictsPreview
        ? 2
        : trains.length > 0
          ? 1
          : 0;

  return (
    <div className="space-y-4">
      {/* Simulation Disclaimer & Hackathon Demo Flow Banner */}
      <div className="bg-white/95 border border-[#D8E5F2] rounded-2xl p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
              <ShieldAlert className="w-3.5 h-3.5" />
              SIMULATION DATA — NOT OFFICIAL LIVE RAILWAY DATA
            </span>
            <span className="text-xs text-slate-600">
              Corridor: <strong className="text-slate-900">VSKP → RJY (201 km)</strong> •{" "}
              <strong className="text-sky-700">{trains.length}</strong> configurable trains
            </span>
          </div>
          <button
            type="button"
            onClick={onNavigateToDigitalTwin}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#F2F7FC] hover:bg-sky-50 border border-[#CFE0F0] text-sky-700 transition"
          >
            <Train className="w-3.5 h-3.5" />
            Open Digital Twin
          </button>
        </div>

        {/* Hackathon Demo Mode Stepper */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          {[
            { n: 1, label: "Load 20 Trains" },
            { n: 2, label: "Detect Conflicts" },
            { n: 3, label: "Optimize All Trains" },
            { n: 4, label: "Review Comparison" },
            { n: 5, label: "Apply to Digital Twin" },
          ].map((step) => {
            const done = demoStep >= step.n;
            return (
              <span
                key={step.n}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-medium ${
                  done
                    ? "bg-teal-50 border-teal-200 text-teal-800"
                    : "bg-slate-50 border-slate-200 text-slate-500"
                }`}
              >
                <span className="font-bold">{step.n}.</span> {step.label}
              </span>
            );
          })}
        </div>
      </div>

      {/* Main Control & Configuration Card */}
      <SectionCard
        title="Multi-Train Smart Scheduling Control Room"
        subtitle={`Weather: ${form.weather_category} (fog ${form.fog_severity.toFixed(2)}, rain ${form.rainfall_mm}mm) • Priority-aware optimization across ${selectedIds.size} selected of ${trains.length} trains`}
        icon={<CalendarClock className="w-4 h-4 text-sky-600" />}
        accent="teal"
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => void handleDetectConflicts(false)}
              disabled={loadingConflicts || loadingOptimize || selectedIds.size < 2}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 disabled:opacity-50 transition"
            >
              {loadingConflicts ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <AlertTriangle className="w-3.5 h-3.5" />}
              Detect Conflicts
            </button>
            <button
              type="button"
              onClick={() => void handleOptimize(false)}
              disabled={loadingOptimize || selectedIds.size < 2}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white shadow-sm transition"
            >
              {loadingOptimize ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              Optimize Selected ({selectedIds.size})
            </button>
            <button
              type="button"
              onClick={() => void handleOptimize(true)}
              disabled={loadingOptimize || trains.length < 2}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-sky-600 to-teal-600 hover:from-sky-500 hover:to-teal-500 disabled:opacity-50 text-white shadow-sm transition"
            >
              {loadingOptimize ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              Optimize All {trains.length} Trains
            </button>
            {multiResult && (
              <button
                type="button"
                onClick={() => void handleApply()}
                disabled={applyingTwin || loadingOptimize}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition ${
                  applied
                    ? "bg-teal-100 border border-teal-300 text-teal-800"
                    : "bg-teal-600 hover:bg-teal-500 text-white shadow-sm"
                }`}
              >
                {applyingTwin ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                {applied ? "Applied to Digital Twin" : "Apply Optimized Schedule"}
              </button>
            )}
          </div>
        }
      >
        {/* Optimization Parameters Row */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
          <div className="md:col-span-3">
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
              max={35}
              value={maxShift}
              disabled={!allowShift}
              onChange={(e) => setMaxShift(Math.max(0, Math.min(35, Number(e.target.value))))}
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
          <div className="md:col-span-5 flex flex-wrap items-center gap-3 pt-4">
            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
              <input type="checkbox" checked={allowShift} onChange={(e) => setAllowShift(e.target.checked)} className="accent-sky-600" />
              Departure Shift
            </label>
            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
              <input type="checkbox" checked={allowHalt} onChange={(e) => setAllowHalt(e.target.checked)} className="accent-sky-600" />
              Optimize Halts
            </label>
            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
              <input type="checkbox" checked={allowBuffer} onChange={(e) => setAllowBuffer(e.target.checked)} className="accent-sky-600" />
              Optimize Buffers
            </label>
          </div>
        </div>

        {/* Search, Filter & Selection Controls */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 pt-2 border-t border-[#E4EEF7] text-xs">
          <div className="md:col-span-4 relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search train number or name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-[#F5F9FE] border border-[#CFE0F0] focus:border-sky-500 rounded-xl pl-8 pr-3 py-1.5 text-slate-900 outline-none"
            />
          </div>
          <div className="md:col-span-2">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as "All" | MultiTrainType)}
              className="w-full bg-[#F5F9FE] border border-[#CFE0F0] rounded-xl px-2.5 py-1.5 text-slate-900 outline-none"
            >
              {TRAIN_TYPES.map((t) => (
                <option key={t} value={t}>
                  Type: {t}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="w-full bg-[#F5F9FE] border border-[#CFE0F0] rounded-xl px-2.5 py-1.5 text-slate-900 outline-none"
            >
              <option value="All">Priority: All</option>
              <option value="1">Priority: P1 (Highest)</option>
              <option value="2">Priority: P2</option>
              <option value="3">Priority: P3</option>
              <option value="4">Priority: P4</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full bg-[#F5F9FE] border border-[#CFE0F0] rounded-xl px-2.5 py-1.5 text-slate-900 outline-none"
            >
              <option value="All">Status: All</option>
              <option value="On Time">On Time</option>
              <option value="Delayed">Delayed</option>
              <option value="Severely Delayed">Severely Delayed</option>
            </select>
          </div>
          <div className="md:col-span-2 flex items-center gap-1.5 justify-end">
            <button
              type="button"
              onClick={selectAllVisible}
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-[#EDF5FC] hover:bg-sky-100 text-sky-800 font-semibold text-[11px]"
              title="Select all trains"
            >
              <CheckSquare className="w-3.5 h-3.5" /> All
            </button>
            <button
              type="button"
              onClick={clearSelection}
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px]"
              title="Clear selection"
            >
              <Square className="w-3.5 h-3.5" /> Clear
            </button>
            <button
              type="button"
              onClick={() => void loadTrains()}
              className="inline-flex items-center p-1.5 rounded-lg bg-white border border-[#CFE0F0] hover:bg-sky-50 text-sky-700"
              title="Reload simulated trains"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingTrains ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* Error Messages */}
        {(trainsError || optError) && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2"
          >
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>{trainsError || optError}</span>
          </div>
        )}

        {/* Conflict Preview Banner */}
        {conflictsPreview && !multiResult && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                Detected <strong>{conflictsPreview.conflicts_count}</strong> corridor conflict(s) across{" "}
                <strong>{conflictsPreview.trains_evaluated}</strong> trains ({conflictsPreview.high_severity_count} HIGH,{" "}
                {conflictsPreview.medium_severity_count} MEDIUM) at {conflictsPreview.min_safe_headway_min}m safe headway.
              </span>
            </div>
            <button
              type="button"
              onClick={() => void handleOptimize(false)}
              className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold text-[11px]"
            >
              Resolve & Optimize
            </button>
          </div>
        )}

        {/* All 20 Trains Table */}
        <div className="overflow-x-auto max-h-[380px] rounded-xl border border-[#D8E5F2]">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-[#EDF5FC] border-b border-[#D8E5F2] text-slate-600 z-10">
              <tr>
                <th className="py-2 px-3 w-10">Sel</th>
                <th className="py-2 px-3 font-semibold">Train No.</th>
                <th className="py-2 px-3 font-semibold">Train Name</th>
                <th className="py-2 px-3 font-semibold">Type</th>
                <th className="py-2 px-3 font-semibold">Current Delay</th>
                <th className="py-2 px-3 font-semibold">Priority</th>
                <th className="py-2 px-3 font-semibold">Passengers</th>
                <th className="py-2 px-3 font-semibold">Sched Arr</th>
                <th className="py-2 px-3 font-semibold">Predicted Arr</th>
                <th className="py-2 px-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4EEF7] bg-white tabular-nums">
              {loadingTrains && trains.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-slate-500">
                    <Loader2 className="w-5 h-5 animate-spin inline mr-2 text-sky-600" />
                    Loading 20 simulated corridor trains...
                  </td>
                </tr>
              ) : filteredTrains.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-slate-500">
                    No trains match the current search/filter criteria.
                  </td>
                </tr>
              ) : (
                filteredTrains.map((tr) => {
                  const checked = selectedIds.has(tr.id);
                  const optRow = resultById.get(tr.id);
                  const displayPredArr = optRow ? optRow.optimized_dest_eta : tr.predicted_arrival;
                  const displayStatus = optRow ? optRow.status_optimized : tr.status;
                  return (
                    <tr
                      key={tr.id}
                      onClick={() => toggleTrain(tr.id)}
                      className={`cursor-pointer transition ${checked ? "bg-sky-50/60 hover:bg-sky-50" : "hover:bg-[#F5F9FE]"}`}
                    >
                      <td className="py-2 px-3" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleTrain(tr.id)}
                          className="accent-sky-600 cursor-pointer"
                          aria-label={`Select train ${tr.number} ${tr.name}`}
                        />
                      </td>
                      <td className="py-2 px-3 font-bold text-slate-900">{tr.number}</td>
                      <td className="py-2 px-3">
                        <div className="font-semibold text-slate-900">{tr.name}</div>
                        <div className="text-[10px] text-slate-500">
                          {tr.route} • Dep {tr.scheduled_departure} • Buf {tr.available_recovery_buffer_min}m
                        </div>
                      </td>
                      <td className="py-2 px-3">
                        <span className={`inline-flex px-2 py-0.5 rounded-full border text-[10px] font-semibold ${TYPE_BADGE_MAP[tr.type] || TYPE_BADGE_MAP.Express}`}>
                          {tr.type}
                        </span>
                      </td>
                      <td className="py-2 px-3 font-semibold text-slate-800">
                        {tr.initial_delay_min.toFixed(1)}m
                        <span className="text-[10px] text-slate-400 font-normal"> @ {tr.start_delay_station}</span>
                      </td>
                      <td className="py-2 px-3 font-bold text-slate-700">P{tr.priority}</td>
                      <td className="py-2 px-3 text-slate-700">
                        {tr.passengers.toLocaleString()}
                        <span className="text-[10px] text-slate-400"> / {tr.passenger_capacity.toLocaleString()}</span>
                      </td>
                      <td className="py-2 px-3 text-slate-600">{tr.scheduled_arrival}</td>
                      <td className="py-2 px-3 font-semibold text-sky-700">
                        {displayPredArr}
                        {optRow && optRow.delay_saved_min > 0 && (
                          <span className="ml-1 text-[10px] text-teal-700">(-{optRow.delay_saved_min}m)</span>
                        )}
                      </td>
                      <td className="py-2 px-3">
                        <span className={`inline-flex px-2 py-0.5 rounded-full border text-[10px] font-semibold ${STATUS_BADGE_MAP[displayStatus] || STATUS_BADGE_MAP.Delayed}`}>
                          {displayStatus}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {/* Optimization Results Section */}
      {multiResult && (
        <div className="space-y-4">
          {/* Status Banner */}
          <div className="p-3.5 rounded-2xl bg-teal-50 border border-teal-200 text-xs text-teal-900 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-start gap-2">
              <Info className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
              <div>
                <strong>{multiResult.status_message}</strong>{" "}
                <span className="text-[11px] opacity-80">
                  (Policy: {multiResult.priority_policy} • Buffer {multiResult.applied_buffer_multiplier}× • Halt {multiResult.applied_halt_delta_min}m)
                </span>
              </div>
            </div>
            <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-white border border-teal-200 text-teal-800">
              {multiResult.total_trains_optimized}/{multiResult.trains_evaluated} Trains Adjusted
            </span>
          </div>

          {/* Summary KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 text-xs tabular-nums">
            <div className="bg-white border border-[#D8E5F2] rounded-2xl p-3 shadow-sm">
              <div className="text-[10px] font-medium text-slate-500">Trains Analyzed</div>
              <div className="text-lg font-bold text-slate-900 mt-1">{multiResult.trains_evaluated}</div>
              <div className="text-[10px] text-sky-700 font-semibold">{multiResult.total_trains_optimized} optimized</div>
            </div>

            <div className="bg-white border border-[#D8E5F2] rounded-2xl p-3 shadow-sm">
              <div className="text-[10px] font-medium text-slate-500">Original Total Delay</div>
              <div className="text-lg font-bold text-slate-800 mt-1">{multiResult.total_delay_original_min}m</div>
              <div className="text-[10px] text-slate-500">Across corridor</div>
            </div>

            <div className="bg-white border border-[#D8E5F2] rounded-2xl p-3 shadow-sm">
              <div className="text-[10px] font-medium text-slate-500">Optimized Total Delay</div>
              <div className="text-lg font-bold text-sky-700 mt-1">{multiResult.total_delay_optimized_min}m</div>
              <div className="text-[10px] text-teal-700 font-semibold">
                Saved {multiResult.total_delay_saved_min}m ({multiResult.delay_reduction_pct}%)
              </div>
            </div>

            <div className="bg-white border border-[#D8E5F2] rounded-2xl p-3 shadow-sm">
              <div className="text-[10px] font-medium text-slate-500">Conflicts Resolved</div>
              <div className="text-lg font-bold text-slate-900 mt-1 flex items-center gap-1">
                <span className="text-slate-400 font-medium">{multiResult.conflicts_original_count}</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                <span className={multiResult.conflicts_optimized_count > 0 ? "text-amber-700" : "text-teal-700"}>
                  {multiResult.conflicts_optimized_count}
                </span>
              </div>
              <div className="text-[10px] text-teal-700 font-semibold">
                {multiResult.conflicts_resolved_count} cleared
              </div>
            </div>

            <div className="bg-white border border-[#D8E5F2] rounded-2xl p-3 shadow-sm">
              <div className="text-[10px] font-medium text-slate-500">Pax Delay Reduction</div>
              <div className="text-lg font-bold text-teal-700 mt-1 flex items-center gap-1">
                <Users className="w-4 h-4 text-teal-600" />
                {multiResult.passenger_minutes_saved.toLocaleString()}
              </div>
              <div className="text-[10px] text-slate-500">pax-min saved</div>
            </div>

            <div className="bg-white border border-[#D8E5F2] rounded-2xl p-3 shadow-sm">
              <div className="text-[10px] font-medium text-slate-500">Recovery Opps</div>
              <div className="text-lg font-bold text-blue-700 mt-1">{multiResult.total_recovery_opportunities}</div>
              <div className="text-[10px] text-slate-600">{multiResult.total_delay_absorbed_min}m absorbed</div>
            </div>
          </div>

          {/* Original vs Optimized Chart */}
          <SectionCard
            title="Original vs Optimized Destination Delay (Minutes)"
            subtitle="SIMULATION DATA • Computed using RailGuard Random Forest + deterministic recovery engine"
            accent="teal"
          >
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2ECF5" />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#475569" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#475569" }} unit="m" />
                  <Tooltip
                    formatter={(val: number) => [`${val} min`, ""]}
                    labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName || ""}
                    contentStyle={{
                      backgroundColor: "#ffffff",
                      borderColor: "#cbd5e1",
                      borderRadius: "10px",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Bar dataKey="Original Delay (m)" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Optimized Delay (m)" fill="#0d9488" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>

          {/* Tabbed Original vs Optimized Views */}
          <SectionCard
            title="Original vs Optimized Schedule Comparison"
            subtitle="Click any train row to expand its 8-station propagation & recovery breakdown"
            actions={
              <div className="flex items-center gap-1 bg-[#F2F7FC] p-1 rounded-xl border border-[#D8E5F2] text-[11px] font-semibold">
                {[
                  { id: "compare", label: "Side-by-Side" },
                  { id: "original", label: "Original Schedule" },
                  { id: "optimized", label: "Optimized Schedule" },
                  { id: "conflicts", label: `Conflicts (${multiResult.original_conflicts.length} → ${multiResult.optimized_conflicts.length})` },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id as typeof activeTab)}
                    className={`px-2.5 py-1 rounded-lg transition ${
                      activeTab === tab.id ? "bg-white text-sky-700 shadow-sm" : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            }
          >
            {activeTab === "conflicts" ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="space-y-2">
                  <div className="font-bold text-slate-800">
                    Original Conflicts ({multiResult.original_conflicts.length})
                  </div>
                  <div className="max-h-[300px] overflow-y-auto space-y-2 pr-1">
                    {multiResult.original_conflicts.length === 0 ? (
                      <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-teal-800">
                        No conflicts detected in baseline schedule.
                      </div>
                    ) : (
                      multiResult.original_conflicts.map((c) => (
                        <div key={c.conflict_id} className="p-2.5 rounded-xl bg-rose-50/70 border border-rose-200">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-900">{c.station_name} ({c.station_code})</span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-rose-200 text-rose-700">
                              {c.severity} • {c.gap_min}m gap
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-700 mt-1">
                            {c.train_a} ↔ {c.train_b}
                          </div>
                          <div className="text-[10px] text-slate-500">{c.conflict_type} • {c.station_platforms} platforms</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="font-bold text-slate-800">
                    Remaining Conflicts After Optimization ({multiResult.optimized_conflicts.length})
                  </div>
                  <div className="max-h-[300px] overflow-y-auto space-y-2 pr-1">
                    {multiResult.optimized_conflicts.length === 0 ? (
                      <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-teal-800">
                        All corridor conflicts resolved!
                      </div>
                    ) : (
                      multiResult.optimized_conflicts.map((c) => (
                        <div key={c.conflict_id} className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-200">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-900">{c.station_name} ({c.station_code})</span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-amber-200 text-amber-800">
                              {c.severity} • {c.gap_min}m gap
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-700 mt-1">
                            {c.train_a} ↔ {c.train_b}
                          </div>
                          <div className="text-[10px] text-slate-500">{c.conflict_type} • {c.station_platforms} platforms</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto max-h-[420px] rounded-xl border border-[#D8E5F2]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-[#EDF5FC] border-b border-[#D8E5F2] text-slate-600 z-10">
                    <tr>
                      <th className="py-2 px-3 font-semibold">Train</th>
                      {activeTab === "original" && (
                        <>
                          <th className="py-2 px-3 font-semibold">Orig Dep</th>
                          <th className="py-2 px-3 font-semibold">Orig Arr</th>
                          <th className="py-2 px-3 font-semibold">Predicted Delay</th>
                          <th className="py-2 px-3 font-semibold">Conflicts</th>
                          <th className="py-2 px-3 font-semibold">Passenger Impact</th>
                        </>
                      )}
                      {activeTab === "optimized" && (
                        <>
                          <th className="py-2 px-3 font-semibold">Revised Dep</th>
                          <th className="py-2 px-3 font-semibold">Revised Arr</th>
                          <th className="py-2 px-3 font-semibold">Opt Delay</th>
                          <th className="py-2 px-3 font-semibold">Conflicts</th>
                          <th className="py-2 px-3 font-semibold">Pax Impact</th>
                          <th className="py-2 px-3 font-semibold">Recovery Opps</th>
                          <th className="py-2 px-3 font-semibold">Decision Rationale</th>
                        </>
                      )}
                      {activeTab === "compare" && (
                        <>
                          <th className="py-2 px-3 font-semibold">Dep (Orig → Rev)</th>
                          <th className="py-2 px-3 font-semibold">Arr (Orig → Opt)</th>
                          <th className="py-2 px-3 font-semibold">Delay (Orig → Opt)</th>
                          <th className="py-2 px-3 font-semibold">Conflicts</th>
                          <th className="py-2 px-3 font-semibold">Pax-Min Saved</th>
                          <th className="py-2 px-3 font-semibold">Action Summary</th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4EEF7] bg-white tabular-nums">
                    {multiResult.trains.map((r) => {
                      const isExpanded = expandedTrainId === r.id;
                      return (
                        <React.Fragment key={r.id}>
                          <tr
                            onClick={() => setExpandedTrainId(isExpanded ? null : r.id)}
                            className="cursor-pointer hover:bg-[#F5F9FE] transition"
                          >
                            <td className="py-2 px-3">
                              <div className="flex items-center gap-1.5">
                                {isExpanded ? (
                                  <ChevronUp className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                )}
                                <div>
                                  <div className="font-bold text-slate-900">
                                    {r.number} {r.name}
                                  </div>
                                  <div className="text-[10px] text-slate-500">
                                    P{r.priority} • {r.type} • {r.passengers} pax
                                  </div>
                                </div>
                              </div>
                            </td>

                            {activeTab === "original" && (
                              <>
                                <td className="py-2 px-3 text-slate-700">{r.scheduled_departure}</td>
                                <td className="py-2 px-3 text-slate-700">{r.original_dest_eta}</td>
                                <td className="py-2 px-3 font-semibold text-rose-700">{r.original_dest_delay_min}m</td>
                                <td className="py-2 px-3 text-slate-700">{r.conflicts_original_count}</td>
                                <td className="py-2 px-3 text-slate-700">{r.original_passenger_impact.toLocaleString()} pax-min</td>
                              </>
                            )}

                            {activeTab === "optimized" && (
                              <>
                                <td className="py-2 px-3 text-sky-700 font-medium">
                                  {r.revised_departure}
                                  {r.departure_shift_min > 0 && <span className="text-[10px] text-amber-700"> (+{r.departure_shift_min}m)</span>}
                                </td>
                                <td className="py-2 px-3 text-teal-700 font-semibold">{r.optimized_dest_eta}</td>
                                <td className="py-2 px-3 font-semibold text-teal-700">
                                  {r.optimized_dest_delay_min}m{" "}
                                  {r.delay_saved_min > 0 && <span className="text-[10px]">(-{r.delay_saved_min}m)</span>}
                                </td>
                                <td className="py-2 px-3 text-slate-700">{r.conflicts_optimized_count}</td>
                                <td className="py-2 px-3 text-slate-700">{r.optimized_passenger_impact.toLocaleString()} pax-min</td>
                                <td className="py-2 px-3 text-blue-700 font-medium">
                                  {r.recovery_stations_count} stns ({r.optimized_absorbed_min}m)
                                </td>
                                <td className="py-2 px-3 text-[11px] text-slate-600 max-w-[260px]">
                                  {r.decision_reasons[0]}
                                </td>
                              </>
                            )}

                            {activeTab === "compare" && (
                              <>
                                <td className="py-2 px-3 text-slate-700">
                                  {r.scheduled_departure} → <strong className="text-sky-700">{r.revised_departure}</strong>
                                </td>
                                <td className="py-2 px-3 text-slate-700">
                                  {r.original_dest_eta} → <strong className="text-teal-700">{r.optimized_dest_eta}</strong>
                                </td>
                                <td className="py-2 px-3">
                                  <span className="text-slate-500">{r.original_dest_delay_min}m → </span>
                                  <strong className={r.delay_saved_min > 0 ? "text-teal-700" : "text-slate-900"}>
                                    {r.optimized_dest_delay_min}m
                                  </strong>
                                </td>
                                <td className="py-2 px-3">
                                  <span className="text-slate-500">{r.conflicts_original_count} → </span>
                                  <strong className={r.conflicts_optimized_count < r.conflicts_original_count ? "text-teal-700" : "text-slate-700"}>
                                    {r.conflicts_optimized_count}
                                  </strong>
                                </td>
                                <td className="py-2 px-3 font-semibold text-teal-700">
                                  {r.passenger_impact_saved > 0 ? `+${r.passenger_impact_saved.toLocaleString()}` : "0"}
                                </td>
                                <td className="py-2 px-3 text-[11px] text-slate-600">{r.action_summary}</td>
                              </>
                            )}
                          </tr>

                          {/* Expanded Station-by-Station Journey Drilldown */}
                          {isExpanded && (
                            <tr className="bg-[#F8FBFF]">
                              <td colSpan={8} className="p-3">
                                <div className="text-[11px] font-bold text-slate-700 mb-2">
                                  Station-wise Propagation for {r.number} {r.name} ({r.route})
                                </div>
                                <div className="overflow-x-auto rounded-lg border border-[#DCE8F4]">
                                  <table className="w-full text-[11px] bg-white tabular-nums">
                                    <thead className="bg-[#EDF5FC] text-slate-600">
                                      <tr>
                                        <th className="py-1.5 px-2.5">Station</th>
                                        <th className="py-1.5 px-2.5">Sched Arr</th>
                                        <th className="py-1.5 px-2.5">Orig → Opt Arr</th>
                                        <th className="py-1.5 px-2.5">Delay (Orig → Opt)</th>
                                        <th className="py-1.5 px-2.5">Buffer / Halt</th>
                                        <th className="py-1.5 px-2.5">Recovered</th>
                                        <th className="py-1.5 px-2.5">Status</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#E4EEF7]">
                                      {r.station_journey.map((pt) => (
                                        <tr key={pt.station_code}>
                                          <td className="py-1.5 px-2.5 font-semibold text-slate-900">
                                            {pt.station_name} ({pt.station_code})
                                          </td>
                                          <td className="py-1.5 px-2.5 text-slate-600">{pt.scheduled_arrival}</td>
                                          <td className="py-1.5 px-2.5 text-sky-700">
                                            {pt.original_pred_arrival} → {pt.optimized_pred_arrival}
                                          </td>
                                          <td className="py-1.5 px-2.5">
                                            {pt.original_delay_min}m → <strong>{pt.optimized_delay_min}m</strong>
                                          </td>
                                          <td className="py-1.5 px-2.5 text-slate-600">
                                            {pt.recovery_buffer_min}m / {pt.halt_duration_min}m
                                          </td>
                                          <td className="py-1.5 px-2.5 text-teal-700 font-semibold">
                                            {pt.recovery_amount_min > 0 ? `-${pt.recovery_amount_min}m` : "0m"}
                                          </td>
                                          <td className="py-1.5 px-2.5">{pt.status}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                                <ul className="mt-2 list-disc list-inside text-[11px] text-slate-600 space-y-0.5">
                                  {r.decision_reasons.map((reason, idx) => (
                                    <li key={idx}>{reason}</li>
                                  ))}
                                </ul>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>

          {/* Explainable Scheduling Decisions */}
          <SectionCard
            title="Optimization Decision Explanations"
            subtitle="Transparent rationale behind every multi-train scheduling adjustment"
            accent="teal"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {multiResult.decision_explanations.map((dec) => (
                <div key={dec.id} className="p-3 rounded-xl bg-[#F8FBFF] border border-[#DCE8F4] space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">{dec.title}</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-sky-200 text-sky-700">
                      {dec.category}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600">{dec.explanation}</p>
                  <p className="text-[11px] text-teal-700 font-semibold">{dec.expected_impact}</p>
                </div>
              ))}
            </div>
          </SectionCard>

          {/* Limitations */}
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
            <ul className="list-disc list-inside space-y-0.5">
              {multiResult.limitations.map((lim, idx) => (
                <li key={idx}>{lim}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
