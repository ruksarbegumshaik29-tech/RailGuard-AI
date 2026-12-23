import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowRight,
  CloudRain,
  Info,
  Loader2,
  MapPin,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Route,
  Train,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import type {
  DayOfWeekType,
  SimulateResponse,
  StationJourneyPoint,
  StationRecord,
  TimeOfTravel,
  TrackedRouteStation,
  TrainRecord,
  WeatherCategory,
} from "../types";
import { api } from "../services/api";
import {
  getTrainPositionSnapshot,
  parseTrainRecord,
} from "../utils/trainHelpers";
import CorridorLeafletMap from "./CorridorLeafletMap";
import { SectionCard, StatusBadge } from "./ui/ControlPrimitives";

const STATIONS = ["VSKP", "DVD", "AKP", "YLM", "TUNI", "ANV", "SLO", "RJY"];
const TWIN_SPEED_OPTIONS = [
  { label: "0.5×", value: 0.5, tickMs: 520 },
  { label: "1×", value: 1, tickMs: 280 },
  { label: "2×", value: 2, tickMs: 150 },
  { label: "4×", value: 4, tickMs: 85 },
] as const;

export interface TwinFormState {
  scenario_name: string;
  train1_start_station: string;
  train1_initial_delay_min: number;
  train1_passengers: number;
  train2_start_station: string;
  train2_initial_delay_min: number;
  train2_passengers: number;
  weather_category: WeatherCategory;
  rainfall_mm: number;
  fog_severity: number;
  recovery_buffer_multiplier: number;
  halt_duration_delta_min: number;
  time_of_travel: TimeOfTravel;
  day_of_week: DayOfWeekType;
}

interface Props {
  mode: "twin" | "multi-station" | "recovery";
  form: TwinFormState;
  setForm: React.Dispatch<React.SetStateAction<TwinFormState>>;
  onRunSimulation: () => void;
  onReset: () => void;
  simulation: SimulateResponse | null;
  trains: TrainRecord[];
  selectedTrainId: string;
  onSelectTrain: (trainId: string) => void;
  selectedTrainJourney?: StationJourneyPoint[] | null;
  loading: boolean;
  simStepIndex?: number | null;
  simSegmentProgress?: number;
  onPositionChange?: (stepIndex: number, segmentProgress: number) => void;
  totalDelayAbsorbedMin?: number;
  recoveryStationsCount?: number;
  recoveryStationsTotal?: number;
  smartScheduleSlot?: React.ReactNode;
  multiTrainSyncSlot?: React.ReactNode;
}

export default function DigitalTwinPanel({
  mode,
  form,
  setForm,
  onRunSimulation,
  onReset,
  simulation,
  trains,
  selectedTrainId,
  onSelectTrain,
  selectedTrainJourney,
  loading,
  simStepIndex = null,
  simSegmentProgress = 0,
  onPositionChange,
  totalDelayAbsorbedMin,
  recoveryStationsCount,
  recoveryStationsTotal,
  smartScheduleSlot,
  multiTrainSyncSlot,
}: Props) {
  const isTrain2 = selectedTrainId === "17240_VSKP_RJY_PASS";
  const activeOrigin = isTrain2 ? form.train2_start_station : form.train1_start_station;
  const [selectedStationCode, setSelectedStationCode] = useState<string>(activeOrigin);
  const [animState, setAnimState] = useState<"idle" | "running" | "paused" | "completed">("idle");
  const [animSpeed, setAnimSpeed] = useState<number>(1);
  const [localStep, setLocalStep] = useState<number | null>(simStepIndex);
  const [localSegProg, setLocalSegProg] = useState<number>(simSegmentProgress);
  const [stationsMeta, setStationsMeta] = useState<Record<string, StationRecord>>({});

  useEffect(() => {
    setLocalStep(simStepIndex);
  }, [simStepIndex]);

  useEffect(() => {
    setLocalSegProg(simSegmentProgress);
  }, [simSegmentProgress]);

  useEffect(() => {
    if (mode !== "twin" || Object.keys(stationsMeta).length > 0) return;
    let active = true;
    api
      .stations()
      .then((res) => {
        if (!active) return;
        const map: Record<string, StationRecord> = {};
        for (const s of res.stations) map[s.code] = s;
        setStationsMeta(map);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [mode, stationsMeta]);

  const parsedTrains = trains.map(parseTrainRecord);
  const activeTrainInfo =
    parsedTrains.find((t) => t.id === selectedTrainId) ||
    ({
      id: selectedTrainId,
      number: isTrain2 ? "17240" : "12727",
      shortName: isTrain2 ? "VSKP-RJY Passenger" : "Godavari Express",
      displayName: isTrain2 ? "17240 VSKP-RJY Passenger" : "12727 Godavari Express",
    } as const);

  const points: StationJourneyPoint[] =
    selectedTrainJourney && selectedTrainJourney.length > 0
      ? selectedTrainJourney
      : simulation
      ? isTrain2
        ? simulation.train2_journey
        : simulation.train1_journey
      : [];

  useEffect(() => {
    setSelectedStationCode(activeOrigin);
    setAnimState("idle");
  }, [activeOrigin, selectedTrainId]);

  const snapshot = getTrainPositionSnapshot(points, activeOrigin, localStep);
  const trainMarkerIndex = localStep !== null ? localStep : snapshot?.currentIndex ?? 0;

  // Smoothly advance train along the actual corridor route when running
  useEffect(() => {
    if (animState !== "running" || !points.length) return;
    if (trainMarkerIndex >= points.length - 1) {
      setAnimState("completed");
      setLocalSegProg(0);
      onPositionChange?.(points.length - 1, 0);
      return;
    }

    const activeSpeed = TWIN_SPEED_OPTIONS.find((s) => s.value === animSpeed) || TWIN_SPEED_OPTIONS[1];
    const timer = window.setTimeout(() => {
      const nextSeg = Math.round((localSegProg + 0.1) * 10) / 10;
      if (nextSeg < 1.0) {
        setLocalSegProg(nextSeg);
        onPositionChange?.(trainMarkerIndex, nextSeg);
      } else {
        const nextIdx = Math.min(points.length - 1, trainMarkerIndex + 1);
        setLocalStep(nextIdx);
        setLocalSegProg(0);
        setSelectedStationCode(points[nextIdx].station_code);
        onPositionChange?.(nextIdx, 0);
        if (nextIdx >= points.length - 1) {
          setAnimState("completed");
        }
      }
    }, activeSpeed.tickMs);

    return () => window.clearTimeout(timer);
  }, [animState, animSpeed, localSegProg, trainMarkerIndex, points, onPositionChange]);

  const inspectedStation =
    points.find((p) => p.station_code === selectedStationCode) ||
    points[trainMarkerIndex] ||
    null;

  const mapRoute: TrackedRouteStation[] = points.map((pt) => {
    const meta = stationsMeta[pt.station_code];
    return {
      ...pt,
      latitude: meta?.latitude ?? null,
      longitude: meta?.longitude ?? null,
      platforms: meta?.platforms,
      has_loop: meta?.has_loop,
    };
  });

  const comparisonData = points.map((pt, i) => ({
    station: pt.station_code,
    "Simulated Delay (m)": pt.predicted_delay_min,
    "Clear Baseline (m)":
      !isTrain2 && simulation?.baseline_train1_journey[i]
        ? simulation.baseline_train1_journey[i].predicted_delay_min
        : Math.max(0, Number((pt.predicted_delay_min * 0.6).toFixed(1))),
  }));

  const handleStartOrResume = () => {
    if (!points.length) return;
    if (trainMarkerIndex >= points.length - 1) {
      setLocalStep(0);
      setLocalSegProg(0);
      setSelectedStationCode(points[0].station_code);
      onPositionChange?.(0, 0);
    } else if (localStep === null) {
      const startIdx = Math.max(0, snapshot?.currentIndex ?? 0);
      setLocalStep(startIdx);
      setLocalSegProg(0);
      onPositionChange?.(startIdx, 0);
    }
    setAnimState("running");
  };

  const handlePause = () => {
    if (animState === "running") {
      setAnimState("paused");
    }
  };

  const handleResetAnim = () => {
    setAnimState("idle");
    const originIdx = Math.max(0, points.findIndex((p) => p.station_code === activeOrigin));
    setLocalStep(originIdx);
    setLocalSegProg(0);
    if (points[originIdx]) setSelectedStationCode(points[originIdx].station_code);
    onPositionChange?.(originIdx, 0);
  };

  const displayAbsorbed =
    typeof totalDelayAbsorbedMin === "number"
      ? totalDelayAbsorbedMin
      : snapshot?.totalDelayAbsorbedMin ?? 0;
  const displayRecCount =
    typeof recoveryStationsCount === "number"
      ? recoveryStationsCount
      : snapshot?.recoveryStationsCount ?? 0;
  const displayRecTotal =
    typeof recoveryStationsTotal === "number"
      ? recoveryStationsTotal
      : snapshot?.recoveryStationsTotal ?? points.length;

  const title =
    mode === "twin"
      ? "Railway Digital Twin — Live Simulated Corridor Schematic"
      : mode === "multi-station"
      ? "Multi-Station Delay Propagation Prediction"
      : "Delay Recovery Prediction & Window Intelligence";

  const subtitle =
    mode === "twin"
      ? "VSKP → DVD → AKP → YLM → TUNI → ANV → SLO → RJY (201 km) • Exact backend station sequence"
      : mode === "multi-station"
      ? "Station-by-station predicted arrival times and cascading delay progression"
      : "Highlights stations where runtime slack and scheduled halts can absorb upstream delay";

  return (
    <div className="space-y-5">
      {/* Controls */}
      <SectionCard
        title={title}
        subtitle={subtitle}
        icon={<Train className="w-4 h-4 text-sky-600" />}
        accent="cyan"
        actions={
          <>
            {animState === "running" ? (
              <button
                type="button"
                onClick={handlePause}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100 transition"
              >
                <Pause className="w-3.5 h-3.5" /> Pause
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStartOrResume}
                disabled={!points.length}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-teal-50 border border-teal-200 text-teal-700 hover:bg-teal-100 disabled:opacity-50 transition"
              >
                <Play className="w-3.5 h-3.5" />
                {animState === "paused" ? "Resume" : animState === "completed" ? "Replay" : "Start"}
              </button>
            )}
            <div className="flex items-center bg-[#F2F7FC] border border-[#CFE0F0] rounded-xl p-0.5 text-[10px] font-semibold">
              {TWIN_SPEED_OPTIONS.map((sp) => (
                <button
                  key={sp.value}
                  type="button"
                  onClick={() => setAnimSpeed(sp.value)}
                  className={`px-2 py-1 rounded-lg transition ${
                    animSpeed === sp.value
                      ? "bg-white text-sky-700 shadow-sm"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {sp.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                handleResetAnim();
                onReset();
              }}
              disabled={loading}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-[#F2F7FC] border border-[#CFE0F0] text-slate-700 hover:bg-[#E5EFF9] disabled:opacity-50 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </button>
            <button
              type="button"
              onClick={onRunSimulation}
              disabled={loading}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 disabled:opacity-50 text-white shadow-sm transition"
            >
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              {loading ? "Simulating..." : "Run Digital Twin"}
            </button>
          </>
        }
      >
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              {isTrain2 ? "17240 Pass Origin" : "12727 Exp Origin"}
            </label>
            <select
              value={isTrain2 ? form.train2_start_station : form.train1_start_station}
              onChange={(e) =>
                setForm(
                  isTrain2
                    ? { ...form, train2_start_station: e.target.value }
                    : { ...form, train1_start_station: e.target.value }
                )
              }
              className="w-full bg-[#F5F9FE] border border-[#CFE0F0] focus:border-sky-500 rounded-xl px-2.5 py-1.5 text-slate-900 outline-none"
            >
              {STATIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Initial Delay (min)</label>
            <input
              type="number"
              min={0}
              max={180}
              value={isTrain2 ? form.train2_initial_delay_min : form.train1_initial_delay_min}
              onChange={(e) => {
                const val = Math.max(0, Number(e.target.value));
                setForm(
                  isTrain2
                    ? { ...form, train2_initial_delay_min: val }
                    : { ...form, train1_initial_delay_min: val }
                );
              }}
              className="w-full bg-[#F5F9FE] border border-[#CFE0F0] focus:border-sky-500 rounded-xl px-2.5 py-1.5 text-slate-900 tabular-nums outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Simulated Weather</label>
            <select
              value={form.weather_category}
              onChange={(e) =>
                setForm({ ...form, weather_category: e.target.value as WeatherCategory })
              }
              className="w-full bg-[#F5F9FE] border border-[#CFE0F0] focus:border-sky-500 rounded-xl px-2.5 py-1.5 text-slate-900 outline-none"
            >
              <option value="Clear">Clear</option>
              <option value="Rain">Rain</option>
              <option value="Fog">Fog</option>
              <option value="Storm">Storm</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Recovery Buffer ({form.recovery_buffer_multiplier}x)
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
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Halt Delta (min)</label>
            <input
              type="number"
              min={-3}
              max={15}
              value={form.halt_duration_delta_min}
              onChange={(e) =>
                setForm({ ...form, halt_duration_delta_min: Number(e.target.value) })
              }
              className="w-full bg-[#F5F9FE] border border-[#CFE0F0] focus:border-sky-500 rounded-xl px-2.5 py-1.5 text-slate-900 tabular-nums outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              {isTrain2 ? "Assumed Pass Pax" : "Assumed Exp Pax"}
            </label>
            <input
              type="number"
              min={50}
              max={3000}
              step={50}
              value={isTrain2 ? form.train2_passengers : form.train1_passengers}
              onChange={(e) => {
                const val = Math.max(50, Number(e.target.value));
                setForm(
                  isTrain2
                    ? { ...form, train2_passengers: val }
                    : { ...form, train1_passengers: val }
                );
              }}
              className="w-full bg-[#F5F9FE] border border-[#CFE0F0] focus:border-sky-500 rounded-xl px-2.5 py-1.5 text-slate-900 tabular-nums outline-none"
            />
          </div>
        </div>
      </SectionCard>

      {mode === "recovery" && (
        <>
          <div className="p-4 rounded-2xl bg-teal-50 border border-teal-200 text-xs text-teal-900 flex items-start gap-2.5">
            <Info className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
            <div>
              <strong>Recovery Formula (Simulation):</strong> For each upcoming station block, the backend evaluates{" "}
              <code className="px-1.5 py-0.5 rounded bg-white border border-teal-200 text-sky-700 font-semibold">
                Next Delay = MAX(0, Current Delay + Segment Delay − Recovery Buffer)
              </code>{" "}
              and blends it with the simulation-trained RandomForestRegressor output. Junctions with larger buffers and
              halts (<strong>TUNI</strong>, <strong>SLO</strong>, <strong>RJY</strong>) provide the strongest recovery windows.
            </div>
          </div>

          {snapshot && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="bg-white border border-[#D8E5F2] rounded-xl p-3.5">
                <div className="text-[11px] text-slate-500">Current Delay</div>
                <div className="text-xl font-bold text-amber-700 mt-1 tabular-nums">
                  {snapshot.currentDelayMin} min
                </div>
                <div className="text-[10px] text-slate-500">At {snapshot.currentStation.station_code}</div>
              </div>
              <div className="bg-white border border-[#D8E5F2] rounded-xl p-3.5">
                <div className="text-[11px] text-slate-500">Predicted Dest Delay (RJY)</div>
                <div className="text-xl font-bold text-blue-700 mt-1 tabular-nums">
                  {snapshot.destinationDelayMin} min
                </div>
                <div className="text-[10px] text-slate-500">
                  ETA {snapshot.destinationStation.predicted_arrival}
                </div>
              </div>
              <div className="bg-white border border-[#D8E5F2] rounded-xl p-3.5">
                <div className="text-[11px] text-slate-500">Total Delay Absorbed</div>
                <div className="text-xl font-bold text-teal-700 mt-1 tabular-nums">
                  {displayAbsorbed.toFixed(1)} min
                </div>
                <div className="text-[10px] text-slate-500">
                  {displayAbsorbed > 0 ? "Actual recovery applied" : "Buffers exceeded by segment penalty"}
                </div>
              </div>
              <div className="bg-white border border-[#D8E5F2] rounded-xl p-3.5">
                <div className="text-[11px] text-slate-500">Recovery Stations</div>
                <div className="text-xl font-bold text-sky-700 mt-1 tabular-nums">
                  {displayRecCount} / {displayRecTotal}
                </div>
                <div className="text-[10px] text-slate-500">Stations with actual recovery</div>
              </div>
            </div>
          )}
        </>
      )}

      {points.length > 0 && (
        <>
          {/* Live Simulated Corridor Schematic (Twin page only) */}
          {mode === "twin" && (
          <SectionCard
            title={`Live Simulated Corridor — ${activeTrainInfo.displayName}`}
            subtitle={`Visakhapatnam (0 km) → Rajahmundry (201 km) • Simulated Weather: ${form.weather_category}`}
            icon={<Route className="w-4 h-4 text-teal-600" />}
            accent="teal"
            actions={
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-bold px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                  <Radio className="w-3 h-3 text-amber-600 animate-pulse" />
                  LIVE SIMULATED CORRIDOR — NOT LIVE RAILWAY DATA
                </span>
                <div className="flex bg-[#EEF5FC] p-1 rounded-xl border border-[#D4E2F0] text-xs">
                  {parsedTrains.map((t) => {
                    const active = t.id === selectedTrainId;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onSelectTrain(t.id)}
                        className={`px-3 py-1 rounded-lg font-semibold transition ${
                          active
                            ? "bg-white text-sky-700 shadow-sm border border-sky-200"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {t.number} {t.shortName.includes("Passenger") ? "Pass" : "Exp"}
                      </button>
                    );
                  })}
                </div>
              </div>
            }
          >
            {/* Legend & Train Position Chips */}
            <div className="flex flex-wrap items-center justify-between gap-3 text-[11px]">
              <div className="flex flex-wrap items-center gap-4 text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-teal-500" /> On Time / Recovered (&le;2m)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Delayed (3–19m)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> Severely Delayed (&ge;20m)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CloudRain className="w-3.5 h-3.5 text-sky-600" /> {form.weather_category}
                </span>
              </div>

              {snapshot && (
                <div className="flex items-center gap-2 text-[11px] font-semibold">
                  <span className="px-2.5 py-1 rounded-lg bg-sky-50 border border-sky-200 text-sky-800">
                    Current: {points[trainMarkerIndex]?.station_code ?? snapshot.currentStation.station_code}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                  <span className="px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-200 text-teal-800">
                    Next:{" "}
                    {trainMarkerIndex < points.length - 1
                      ? points[trainMarkerIndex + 1].station_code
                      : "Terminal"}
                  </span>
                </div>
              )}
            </div>

            {/* Interactive Corridor Track */}
            <div className="overflow-x-auto pb-2">
              <div className="min-w-[820px] px-4 py-6 bg-gradient-to-b from-[#F4F9FE] to-[#EAF3FC] rounded-2xl border border-[#D4E3F2] flex items-center justify-between relative">
                {points.map((pt, idx) => {
                  const isSelected = pt.station_code === selectedStationCode;
                  const isTrainHere = idx === trainMarkerIndex;
                  const isNextStation = idx === trainMarkerIndex + 1;
                  const delay = pt.predicted_delay_min;

                  const nodeColor =
                    delay >= 20
                      ? "border-rose-400 bg-rose-50 text-rose-800"
                      : delay > 2
                      ? "border-amber-400 bg-amber-50 text-amber-800"
                      : "border-teal-400 bg-teal-50 text-teal-800";

                  const segmentClass =
                    delay >= 20
                      ? "rail-flow-line-severe"
                      : delay > 2
                      ? "rail-flow-line-delayed"
                      : "rail-flow-line";

                  return (
                    <React.Fragment key={pt.station_code}>
                      <button
                        type="button"
                        onClick={() => setSelectedStationCode(pt.station_code)}
                        aria-label={`Inspect ${pt.station_name} (${pt.station_code})`}
                        className={`relative flex flex-col items-center text-center min-w-[84px] p-2 rounded-xl transition ${
                          isSelected
                            ? "bg-white ring-2 ring-sky-500 shadow-md"
                            : "hover:bg-white/75"
                        }`}
                      >
                        {/* Animated Train Position Marker */}
                        <div className="h-6 flex items-center justify-center mb-1">
                          {isTrainHere ? (
                            <motion.div
                              layoutId={`train-marker-${selectedTrainId}`}
                              transition={{ type: "spring", stiffness: 260, damping: 24 }}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gradient-to-r from-sky-600 to-blue-600 text-white text-[9px] font-bold shadow-md train-pulse"
                            >
                              <Train className="w-3 h-3" />
                              {activeTrainInfo.number}
                            </motion.div>
                          ) : isNextStation ? (
                            <span className="px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 border border-teal-200 text-[9px] font-bold">
                              NEXT
                            </span>
                          ) : null}
                        </div>

                        <span className="text-[10px] font-medium text-slate-500 tabular-nums">
                          {pt.distance_km} km
                        </span>

                        <div
                          className={`mt-1 px-3 py-1.5 rounded-xl border-2 text-xs font-bold shadow-sm ${nodeColor}`}
                        >
                          {pt.station_code}
                        </div>

                        <span className="text-[10px] font-semibold text-slate-700 mt-1 truncate max-w-[82px]">
                          {pt.station_name}
                        </span>

                        <span
                          className={`text-[11px] font-bold mt-0.5 tabular-nums ${
                            delay >= 20
                              ? "text-rose-600"
                              : delay > 2
                              ? "text-amber-600"
                              : "text-teal-600"
                          }`}
                        >
                          {delay > 0 ? `+${delay}m` : "0m"}
                        </span>

                        <span className="text-[10px] text-sky-700 font-medium tabular-nums">
                          ETA {pt.predicted_arrival}
                        </span>
                      </button>

                      {idx < points.length - 1 && (
                        <div className={`flex-1 h-1.5 mx-1 rounded-full min-w-[20px] ${segmentClass}`} />
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>

            {/* Selected Station Inspector */}
            {inspectedStation && (
              <div className="p-3.5 rounded-xl bg-[#F4F9FE] border border-[#CFE0F0] flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-lg bg-white border border-[#D4E3F2]">
                    <MapPin className="w-4 h-4 text-sky-600" />
                  </div>
                  <div>
                    <div className="font-bold text-slate-900">
                      {inspectedStation.station_name} ({inspectedStation.station_code}) •{" "}
                      {inspectedStation.distance_km} km
                    </div>
                    <div className="text-slate-600 mt-0.5">{inspectedStation.recovery_reason}</div>
                  </div>
                </div>
                <div className="flex items-center gap-3 flex-wrap tabular-nums">
                  <span className="text-slate-600">
                    Pred Arrival: <strong className="text-sky-700">{inspectedStation.predicted_arrival}</strong> (Sched{" "}
                    {inspectedStation.scheduled_arrival})
                  </span>
                  <span className="text-slate-600">
                    Buffer: <strong className="text-slate-900">{inspectedStation.recovery_buffer_min}m</strong>
                  </span>
                  <StatusBadge status={inspectedStation.station_impact_status} />
                </div>
              </div>
            )}

            {/* Synced Leaflet Corridor Map */}
            {mapRoute.some((s) => typeof s.latitude === "number" && typeof s.longitude === "number") && (
              <CorridorLeafletMap
                route={mapRoute}
                currentIndex={trainMarkerIndex}
                segmentProgress={localSegProg}
                trainNumber={activeTrainInfo.number}
                trainName={activeTrainInfo.shortName}
                movementStatus={snapshot?.status}
                heightClassName="h-[300px]"
              />
            )}

            {/* Delay Propagation Chart */}
            <div className="h-56 bg-[#F8FBFF] border border-[#DCE8F4] rounded-xl p-3">
              <div className="text-[11px] font-semibold text-slate-600 mb-1">
                Corridor Delay Propagation — Simulated vs Clear-Weather Baseline (Minutes)
              </div>
              <ResponsiveContainer width="100%" height="90%">
                <AreaChart data={comparisonData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#dce8f4" />
                  <XAxis dataKey="station" stroke="#475569" fontSize={11} />
                  <YAxis stroke="#475569" fontSize={11} unit="m" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#ffffff",
                      borderColor: "#cbd5e1",
                      borderRadius: "10px",
                      fontSize: "12px",
                      color: "#0f172a",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Area
                    type="monotone"
                    dataKey="Simulated Delay (m)"
                    stroke="#0284c7"
                    strokeWidth={2.2}
                    fill="#0ea5e9"
                    fillOpacity={0.2}
                  />
                  <Area
                    type="monotone"
                    dataKey="Clear Baseline (m)"
                    stroke="#0d9488"
                    strokeWidth={2}
                    fill="#14b8a6"
                    fillOpacity={0.14}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>
          )}

          {/* Propagation Chart for Multi-Station Prediction page */}
          {mode === "multi-station" && (
            <SectionCard
              title={`Delay Propagation Curve — ${activeTrainInfo.displayName}`}
              subtitle="Simulated delay versus clear-weather baseline across all 8 backend stations"
              icon={<Route className="w-4 h-4 text-sky-600" />}
              accent="cyan"
            >
              <div className="h-60 bg-[#F8FBFF] border border-[#DCE8F4] rounded-xl p-3">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={comparisonData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#dce8f4" />
                    <XAxis dataKey="station" stroke="#475569" fontSize={11} />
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
                    <Area
                      type="monotone"
                      dataKey="Simulated Delay (m)"
                      stroke="#0284c7"
                      strokeWidth={2.2}
                      fill="#0ea5e9"
                      fillOpacity={0.22}
                    />
                    <Area
                      type="monotone"
                      dataKey="Clear Baseline (m)"
                      stroke="#0d9488"
                      strokeWidth={2}
                      fill="#14b8a6"
                      fillOpacity={0.14}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>
          )}

          {/* Accessible Station-by-Station Table (Multi-Station & Recovery pages) */}
          {(mode === "multi-station" || mode === "recovery") && (
          <SectionCard
            title="Station-by-Station Propagation & Recovery Table"
            subtitle={`Detailed simulated timetable for ${activeTrainInfo.displayName} (accessible alternative to schematic)`}
          >
            <div className="overflow-x-auto max-h-[380px] rounded-xl border border-[#D8E5F2]">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-[#EDF5FC] border-b border-[#D8E5F2] text-slate-600 z-10">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">Station</th>
                    <th className="py-2.5 px-3 font-semibold">Sched Arr / Dep</th>
                    <th className="py-2.5 px-3 font-semibold">Pred Arr / Dep</th>
                    <th className="py-2.5 px-3 font-semibold">Run (Sched / Sim)</th>
                    <th className="py-2.5 px-3 font-semibold">Halt / Buffer</th>
                    <th className="py-2.5 px-3 font-semibold">Delay (In → Out)</th>
                    <th className="py-2.5 px-3 font-semibold">Recovery / Inc</th>
                    <th className="py-2.5 px-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4EEF7] bg-white tabular-nums">
                  {points.map((pt) => (
                    <tr
                      key={pt.station_code}
                      onClick={() => setSelectedStationCode(pt.station_code)}
                      className={`cursor-pointer transition ${
                        pt.station_code === selectedStationCode
                          ? "bg-sky-50"
                          : "hover:bg-[#F5F9FE]"
                      }`}
                    >
                      <td className="py-2.5 px-3 font-semibold text-slate-900">
                        {pt.station_name} <span className="text-slate-500 font-normal">({pt.station_code})</span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {pt.scheduled_arrival} / {pt.scheduled_departure}
                      </td>
                      <td className="py-2.5 px-3 text-sky-700 font-semibold">
                        {pt.predicted_arrival} / {pt.predicted_departure}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {pt.scheduled_travel_time_min}m / {pt.simulated_travel_time_min}m
                      </td>
                      <td className="py-2.5 px-3 text-slate-500">
                        {pt.halt_duration_min}m / {pt.recovery_buffer_min}m
                      </td>
                      <td className="py-2.5 px-3 font-bold text-slate-900" title={pt.recovery_reason}>
                        <span className="font-normal text-slate-500">{pt.current_delay_min}m → </span>
                        {pt.predicted_delay_min}m
                      </td>
                      <td className="py-2.5 px-3">
                        {pt.recovery_amount_min > 0 ? (
                          <span className="inline-flex items-center gap-1 text-teal-700 font-semibold">
                            <TrendingDown className="w-3.5 h-3.5" /> -{pt.recovery_amount_min}m
                          </span>
                        ) : pt.delay_increase_min > 0 ? (
                          <span className="inline-flex items-center gap-1 text-rose-600 font-semibold">
                            <TrendingUp className="w-3.5 h-3.5" /> +{pt.delay_increase_min}m
                          </span>
                        ) : (
                          <span className="text-slate-400">0.0m</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <StatusBadge status={pt.station_impact_status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
          )}
        </>
      )}

      {multiTrainSyncSlot}

      {smartScheduleSlot}
    </div>
  );
}
