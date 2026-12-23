import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Brain,
  Clock,
  Gauge,
  History,
  MapPin,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Route,
  Search,
  SkipForward,
  Train,
  Users,
  X,
} from "lucide-react";
import type {
  PredictionHistoryRecord,
  SimulationHistoryRecord,
  TrainRecord,
  TrainTrackingHistoryRecord,
  TrainTrackingResponse,
} from "../types";
import { api, ApiError } from "../services/api";
import {
  parseTrainRecord,
  type TrainPositionSnapshot,
} from "../utils/trainHelpers";
import CorridorLeafletMap from "./CorridorLeafletMap";
import { SectionCard, StatusBadge } from "./ui/ControlPrimitives";

const SPEED_OPTIONS = [
  { label: "0.5×", value: 0.5, tickMs: 520 },
  { label: "1×", value: 1, tickMs: 280 },
  { label: "2×", value: 2, tickMs: 150 },
  { label: "4×", value: 4, tickMs: 85 },
] as const;

type SimState = "idle" | "running" | "paused" | "completed";
type HistoryTab = "tracking" | "simulations" | "predictions";

interface Props {
  trains: TrainRecord[];
  selectedTrainId: string;
  onSelectTrain: (trainId: string) => void;
  snapshot: TrainPositionSnapshot | null;
  weatherLabel: string;
  loading?: boolean;
  startStationCode?: string;
  initialDelayMin?: number;
  rainfallMm?: number;
  fogSeverity?: number;
  onNavigateToDigitalTwin?: () => void;
  onNavigateToAnalysis?: () => void;
  showHistory?: boolean;
  mapHeightClassName?: string;
  externalStepIndex?: number | null;
  onPositionChange?: (stepIndex: number, segmentProgress: number) => void;
}

export default function TrainSearchAndOverviewPanel({
  trains,
  selectedTrainId,
  onSelectTrain,
  snapshot,
  weatherLabel,
  loading = false,
  startStationCode = "DVD",
  initialDelayMin = 25,
  rainfallMm = 5,
  fogSeverity = 0.85,
  onNavigateToDigitalTwin,
  onNavigateToAnalysis,
  showHistory = true,
  mapHeightClassName = "h-[360px]",
  externalStepIndex = null,
  onPositionChange,
}: Props) {
  const [queryNumber, setQueryNumber] = useState("");
  const [queryName, setQueryName] = useState("");
  const [notFoundMsg, setNotFoundMsg] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [lastSearchMeta, setLastSearchMeta] = useState<string | null>(null);

  const [tracking, setTracking] = useState<TrainTrackingResponse | null>(null);
  const [trackingHistory, setTrackingHistory] = useState<TrainTrackingHistoryRecord[]>([]);
  const [simHistory, setSimHistory] = useState<SimulationHistoryRecord[]>([]);
  const [predHistory, setPredHistory] = useState<PredictionHistoryRecord[]>([]);
  const [historyTab, setHistoryTab] = useState<HistoryTab>("tracking");
  const [trackingLoading, setTrackingLoading] = useState(false);

  const [simState, setSimState] = useState<SimState>("idle");
  const [speedValue, setSpeedValue] = useState<number>(1);
  const [segmentProgress, setSegmentProgress] = useState<number>(0);

  const inFlightRef = useRef(false);

  const parsedTrains = useMemo(() => trains.map(parseTrainRecord), [trains]);
  const selectedTrain = useMemo(
    () => parsedTrains.find((t) => t.id === selectedTrainId) || parsedTrains[0] || null,
    [parsedTrains, selectedTrainId]
  );

  const refreshHistories = useCallback(
    async (trainId: string) => {
      if (!showHistory) return;
      try {
        const [tHist, sHist, pHist] = await Promise.all([
          api.trainTrackingHistory(trainId, 10),
          api.history(),
          api.predictionHistory(),
        ]);
        setTrackingHistory(tHist.history);
        setSimHistory(sHist.history.slice(0, 10));
        setPredHistory(pHist.history.slice(0, 10));
      } catch {
        // Leave existing histories visible if refresh fails transiently
      }
    },
    [showHistory]
  );

  const loadTracking = useCallback(
    async (trainId: string, overrideStep?: number, persist = true, segProg = 0) => {
      if (!trainId || inFlightRef.current) return;
      inFlightRef.current = true;
      setTrackingLoading(true);
      try {
        const res = await api.trainTracking(trainId, {
          start_station_code: startStationCode,
          initial_delay_min: initialDelayMin,
          weather_category: weatherLabel,
          rainfall_mm: rainfallMm,
          fog_severity: fogSeverity,
          step_index: overrideStep,
          segment_progress: segProg,
          persist,
        });
        setTracking(res);
        setNotFoundMsg(null);
        setSegmentProgress(res.segment_progress ?? segProg);
        onPositionChange?.(res.current_index, res.segment_progress ?? segProg);
        if (persist) {
          await refreshHistories(trainId);
        }
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) return;
        setNotFoundMsg(
          err instanceof Error ? err.message : "Failed to fetch simulated train tracking data."
        );
      } finally {
        inFlightRef.current = false;
        setTrackingLoading(false);
      }
    },
    [fogSeverity, initialDelayMin, onPositionChange, rainfallMm, refreshHistories, startStationCode, weatherLabel]
  );

  // Sync tracking whenever selected train or simulation context changes
  useEffect(() => {
    if (!selectedTrainId || !trains.length) return;
    setSimState("idle");
    setSegmentProgress(0);
    loadTracking(selectedTrainId, externalStepIndex ?? undefined, false, 0);
  }, [selectedTrainId, trains.length, startStationCode, initialDelayMin, weatherLabel, loadTracking]);

  // Smooth interpolated movement along route coordinates when simulation is running
  useEffect(() => {
    if (simState !== "running" || !tracking) return;
    const isAtTerminal = tracking.current_index >= tracking.route.length - 1;
    if (isAtTerminal) {
      setSimState("completed");
      setSegmentProgress(0);
      onPositionChange?.(tracking.current_index, 0);
      return;
    }

    const activeSpeed = SPEED_OPTIONS.find((s) => s.value === speedValue) || SPEED_OPTIONS[1];
    const timer = window.setTimeout(async () => {
      const nextSeg = Math.round((segmentProgress + 0.1) * 10) / 10;
      if (nextSeg < 1.0) {
        setSegmentProgress(nextSeg);
        onPositionChange?.(tracking.current_index, nextSeg);
        return;
      }

      // Arrived at next station: request authoritative state + delay propagation from backend
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      const nextIdx = Math.min(tracking.route.length - 1, tracking.current_index + 1);
      try {
        const stepped = await api.simulateTrainStep(selectedTrainId, {
          start_station_code: startStationCode,
          initial_delay_min: initialDelayMin,
          weather_category: weatherLabel,
          rainfall_mm: rainfallMm,
          fog_severity: fogSeverity,
          step_index: nextIdx,
          segment_progress: 0,
          persist: true,
        });
        setTracking(stepped);
        setSegmentProgress(0);
        onPositionChange?.(stepped.current_index, 0);
        if (nextIdx >= stepped.route.length - 1) {
          setSimState("completed");
          await refreshHistories(selectedTrainId);
        }
      } catch {
        setSimState("paused");
        setNotFoundMsg("Simulation paused: failed to step train state on backend.");
      } finally {
        inFlightRef.current = false;
      }
    }, activeSpeed.tickMs);

    return () => window.clearTimeout(timer);
  }, [
    simState,
    segmentProgress,
    speedValue,
    tracking,
    selectedTrainId,
    startStationCode,
    initialDelayMin,
    weatherLabel,
    rainfallMm,
    fogSeverity,
    onPositionChange,
    refreshHistories,
  ]);

  const handleStartOrResume = () => {
    if (!tracking) return;
    if (tracking.current_index >= tracking.route.length - 1) {
      // Restart from origin if completed
      setSimState("idle");
      loadTracking(selectedTrainId, 0, true, 0).then(() => setSimState("running"));
      return;
    }
    setSimState("running");
  };

  const handlePause = () => {
    if (simState === "running") {
      setSimState("paused");
    }
  };

  const handleStep = async (delta: number) => {
    if (!tracking || inFlightRef.current) return;
    setSimState("paused");
    inFlightRef.current = true;
    const nextIdx = Math.max(
      0,
      Math.min(tracking.route.length - 1, tracking.current_index + delta)
    );
    setTrackingLoading(true);
    try {
      const stepped = await api.simulateTrainStep(selectedTrainId, {
        start_station_code: startStationCode,
        initial_delay_min: initialDelayMin,
        weather_category: weatherLabel,
        rainfall_mm: rainfallMm,
        fog_severity: fogSeverity,
        step_index: nextIdx,
        segment_progress: 0,
        persist: true,
      });
      setTracking(stepped);
      setNotFoundMsg(null);
      setSegmentProgress(0);
      onPositionChange?.(stepped.current_index, 0);
      await refreshHistories(selectedTrainId);
      if (nextIdx >= stepped.route.length - 1) {
        setSimState("completed");
      }
    } catch (err) {
      setNotFoundMsg(
        err instanceof Error ? err.message : "Failed to step simulated train position."
      );
    } finally {
      inFlightRef.current = false;
      setTrackingLoading(false);
    }
  };

  const handleResetSimulation = async () => {
    setSimState("idle");
    setSegmentProgress(0);
    await loadTracking(selectedTrainId, 0, true, 0);
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const numQ = queryNumber.trim();
    const nameQ = queryName.trim();
    const combinedQuery = numQ || nameQ;

    if (!combinedQuery) {
      setNotFoundMsg("Enter a train number or train name to search the simulated corridor.");
      setLastSearchMeta(null);
      return;
    }

    setSearching(true);
    setNotFoundMsg(null);
    try {
      const res = await api.searchTrains(combinedQuery);
      let matches = res.trains;
      if (numQ && nameQ) {
        matches = matches.filter((t) => {
          const parsed = parseTrainRecord(t);
          return (
            (parsed.number.toLowerCase().includes(numQ.toLowerCase()) ||
              parsed.id.toLowerCase().includes(numQ.toLowerCase())) &&
            (parsed.shortName.toLowerCase().includes(nameQ.toLowerCase()) ||
              parsed.displayName.toLowerCase().includes(nameQ.toLowerCase()))
          );
        });
      }

      if (!matches.length) {
        const available = parsedTrains.map((t) => `${t.number} (${t.shortName})`).join(", ");
        setLastSearchMeta(null);
        setNotFoundMsg(
          `No simulated train matched "${combinedQuery}". Available corridor trains: ${available || "none loaded"}.`
        );
        return;
      }

      const targetId = matches[0].id;
      setLastSearchMeta(
        `Matched ${matches.length} train(s) via /api/trains/search • Tracking ${targetId}`
      );
      setSimState("idle");
      setSegmentProgress(0);
      if (targetId !== selectedTrainId) {
        onSelectTrain(targetId);
      } else {
        await loadTracking(targetId, undefined, true, 0);
      }
    } catch (err) {
      setLastSearchMeta(null);
      setNotFoundMsg(
        err instanceof ApiError ? err.message : "Failed to search trains on backend API."
      );
    } finally {
      setSearching(false);
    }
  };

  const handleClear = () => {
    setQueryNumber("");
    setQueryName("");
    setNotFoundMsg(null);
    setLastSearchMeta(null);
  };

  const currentStation = tracking?.current_station ?? snapshot?.currentStation ?? null;
  const previousStation = tracking?.previous_station ?? null;
  const nextStation = tracking?.next_station ?? snapshot?.nextStation ?? null;
  const destinationStation = tracking?.destination_station ?? snapshot?.destinationStation ?? null;

  // Smoothly interpolated distance, progress, delay, and passenger impact
  const totalKm = destinationStation?.distance_km ?? tracking?.total_distance_km ?? 201;
  const interpKm = useMemo(() => {
    if (!currentStation) return 0;
    if (!nextStation) return currentStation.distance_km;
    return Math.round(
      (currentStation.distance_km + (nextStation.distance_km - currentStation.distance_km) * segmentProgress) * 10
    ) / 10;
  }, [currentStation, nextStation, segmentProgress]);

  const progressPct = totalKm > 0 ? Math.min(100, Math.max(0, Math.round((interpKm / totalKm) * 1000) / 10)) : 0;

  const currentDelay = useMemo(() => {
    if (!currentStation) return snapshot?.currentDelayMin ?? 0;
    if (!nextStation) return currentStation.predicted_delay_min;
    return Math.round(
      (currentStation.predicted_delay_min +
        (nextStation.predicted_delay_min - currentStation.predicted_delay_min) * segmentProgress) *
        10
    ) / 10;
  }, [currentStation, nextStation, segmentProgress, snapshot]);

  const predictedNextDelay = nextStation?.predicted_delay_min ?? snapshot?.predictedNextDelayMin ?? currentDelay;
  const statusLabel = tracking?.movement_status ?? snapshot?.status ?? "Running On Time (Simulated)";
  const assumedPax =
    tracking?.passenger_impact_estimate?.assumed_passengers ?? selectedTrain?.assumedPassengers ?? 1000;
  const paxMinutesLost = Math.round(assumedPax * Math.max(0, currentDelay));
  const paxSeverity = paxMinutesLost >= 20000 ? "High" : paxMinutesLost >= 5000 ? "Moderate" : "Low";

  return (
    <SectionCard
      title="Train Search & Interactive Digital Twin Tracking"
      subtitle="Search by train number or name • Smooth route-following simulation synced with FastAPI & Leaflet"
      icon={<Search className="w-4 h-4 text-sky-600" />}
      accent="cyan"
      actions={
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
            <Radio className="w-3 h-3 text-amber-600 animate-pulse" />
            SIMULATION MODE
          </span>
          {parsedTrains.map((t) => {
            const active = t.id === selectedTrain?.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setNotFoundMsg(null);
                  setQueryNumber(t.number);
                  setQueryName(t.shortName);
                  setSimState("idle");
                  setSegmentProgress(0);
                  if (t.id !== selectedTrainId) {
                    onSelectTrain(t.id);
                  } else {
                    loadTracking(t.id, undefined, true, 0);
                  }
                }}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition ${
                  active
                    ? "bg-sky-600 text-white border-sky-600 shadow-sm"
                    : "bg-[#F2F7FC] text-slate-700 border-[#D2E2F0] hover:border-sky-400 hover:text-sky-700"
                }`}
              >
                {t.number} • {t.shortName}
              </button>
            );
          })}
        </div>
      }
    >
      {/* Search Form */}
      <form onSubmit={handleSearch} className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
        <div className="md:col-span-4">
          <label htmlFor="search-train-number" className="block text-[11px] font-medium text-slate-600 mb-1">
            Train Number
          </label>
          <div className="relative">
            <Train className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="search-train-number"
              type="text"
              value={queryNumber}
              onChange={(e) => {
                setQueryNumber(e.target.value);
                if (notFoundMsg) setNotFoundMsg(null);
              }}
              placeholder="e.g., 12727 or 17240"
              className="w-full bg-[#F5F9FE] border border-[#CFE0F0] focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 rounded-xl pl-9 pr-3 py-2 text-slate-900 placeholder-slate-400 outline-none transition tabular-nums"
            />
          </div>
        </div>

        <div className="md:col-span-5">
          <label htmlFor="search-train-name" className="block text-[11px] font-medium text-slate-600 mb-1">
            Train Name
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="search-train-name"
              type="text"
              value={queryName}
              onChange={(e) => {
                setQueryName(e.target.value);
                if (notFoundMsg) setNotFoundMsg(null);
              }}
              placeholder="e.g., Godavari Express or Passenger"
              className="w-full bg-[#F5F9FE] border border-[#CFE0F0] focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 rounded-xl pl-9 pr-3 py-2 text-slate-900 placeholder-slate-400 outline-none transition"
            />
          </div>
        </div>

        <div className="md:col-span-3 flex items-end gap-2">
          <button
            type="submit"
            disabled={loading || searching || !parsedTrains.length}
            className="flex-1 flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 disabled:opacity-50 text-white shadow-sm transition"
          >
            <Search className="w-3.5 h-3.5" />
            {searching ? "Searching..." : "Track Train"}
          </button>
          {(queryNumber || queryName || notFoundMsg) && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Clear search"
              className="p-2 rounded-xl bg-[#F2F7FC] border border-[#D2E2F0] text-slate-500 hover:text-slate-800 hover:border-slate-300 transition"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </form>

      {lastSearchMeta && !notFoundMsg && (
        <div className="text-[11px] text-teal-700 font-medium px-1">{lastSearchMeta}</div>
      )}

      {notFoundMsg && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center justify-between gap-2"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>{notFoundMsg}</span>
          </div>
          {selectedTrainId && (
            <button
              type="button"
              onClick={() => loadTracking(selectedTrainId, externalStepIndex ?? undefined, false, 0)}
              disabled={trackingLoading}
              className="shrink-0 px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 font-semibold text-[11px] hover:bg-amber-100 disabled:opacity-50 transition"
            >
              {trackingLoading ? "Retrying..." : "Retry"}
            </button>
          )}
        </div>
      )}

      {/* Selected Train Live Simulated Snapshot */}
      {selectedTrain && currentStation ? (
        <div className="space-y-4">
          <div className="rounded-xl bg-[#F3F8FD] border border-[#D3E3F3] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#DCE8F4]">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-sky-600/10 border border-sky-200 flex items-center justify-center text-sky-700">
                  <Train className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-slate-900">
                      {selectedTrain.number} — {selectedTrain.shortName}
                    </span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-sky-200 text-sky-700">
                      Simulated Service
                    </span>
                    {simState === "running" && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-600 text-white animate-pulse">
                        Moving ({speedValue}×)
                      </span>
                    )}
                    {simState === "paused" && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                        Paused
                      </span>
                    )}
                    {simState === "completed" && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                        Journey Complete
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {selectedTrain.serviceType} • Departs VSKP {selectedTrain.departureTime} • Weather:{" "}
                    <strong className="text-slate-700">{weatherLabel}</strong>
                    {tracking?.simulated_timestamp && (
                      <>
                        {" "}• Sim Time:{" "}
                        <span className="font-mono text-[10px] text-slate-600">
                          {tracking.simulated_timestamp.replace("T", " ").replace("+00:00", " UTC")}
                        </span>
                      </>
                    )}
                  </p>
                </div>
              </div>
              <StatusBadge status={statusLabel} />
            </div>

            {/* Route Progress Bar */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                  <Route className="w-3.5 h-3.5 text-teal-600" />
                  Route Progress (VSKP → RJY)
                  {nextStation && segmentProgress > 0 && (
                    <span className="text-[10px] font-medium text-sky-700">
                      • In transit {currentStation.station_code} → {nextStation.station_code} (
                      {Math.round(segmentProgress * 100)}%)
                    </span>
                  )}
                </span>
                <span className="font-bold text-sky-700 tabular-nums">
                  {progressPct.toFixed(1)}% ({interpKm.toFixed(1)} / {totalKm} km)
                </span>
              </div>
              <div className="w-full h-2.5 bg-white border border-[#D4E3F2] rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-teal-500 to-sky-600 transition-all duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            {/* Telemetry Cards: Prev, Current, Next, Delays, ETA, Passenger Impact */}
            <div className="grid grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs">
              <div className="bg-white rounded-xl border border-[#DCE8F4] p-3">
                <div className="text-[10px] text-slate-500 flex items-center gap-1">
                  <ArrowLeft className="w-3 h-3 text-slate-400" /> Previous Station
                </div>
                <div className="font-bold text-slate-900 mt-1 truncate">
                  {previousStation ? previousStation.station_name : "Origin Start"}
                </div>
                <div className="text-[10px] text-slate-500 tabular-nums">
                  {previousStation
                    ? `${previousStation.station_code} • ${previousStation.distance_km} km`
                    : "Visakhapatnam (VSKP)"}
                </div>
              </div>

              <div className="bg-white rounded-xl border-2 border-sky-200 p-3">
                <div className="text-[10px] text-sky-700 font-semibold flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-sky-600" /> Current Position
                </div>
                <div className="font-bold text-slate-900 mt-1 truncate">
                  {currentStation.station_name}
                </div>
                <div className="text-[10px] text-slate-500 tabular-nums">
                  {currentStation.station_code} • {interpKm.toFixed(1)} km
                </div>
              </div>

              <div className="bg-white rounded-xl border border-[#DCE8F4] p-3">
                <div className="text-[10px] text-slate-500 flex items-center gap-1">
                  <ArrowRight className="w-3 h-3 text-teal-600" /> Next Station
                </div>
                <div className="font-bold text-slate-900 mt-1 truncate">
                  {nextStation ? nextStation.station_name : "Terminal Reached"}
                </div>
                <div className="text-[10px] text-slate-500 tabular-nums">
                  {nextStation
                    ? `${nextStation.station_code} • ${nextStation.distance_km} km`
                    : "Rajahmundry (RJY)"}
                </div>
              </div>

              <div className="bg-white rounded-xl border border-[#DCE8F4] p-3">
                <div className="text-[10px] text-slate-500">Current / Next Delay</div>
                <div
                  className={`text-base font-bold mt-1 tabular-nums ${
                    currentDelay >= 20
                      ? "text-rose-600"
                      : currentDelay > 2
                      ? "text-amber-600"
                      : "text-teal-600"
                  }`}
                >
                  {currentDelay}m
                  <span className="text-[11px] font-semibold text-slate-400"> → {predictedNextDelay}m</span>
                </div>
                <div className="text-[10px] text-slate-500">
                  {currentStation.station_code} → {nextStation?.station_code ?? "RJY"}
                </div>
              </div>

              <div className="bg-white rounded-xl border border-[#DCE8F4] p-3">
                <div className="text-[10px] text-slate-500 flex items-center gap-1">
                  <Clock className="w-3 h-3 text-blue-600" /> Dest ETA (RJY)
                </div>
                <div className="text-base font-bold text-blue-700 mt-1 tabular-nums">
                  {destinationStation?.predicted_arrival ?? currentStation.predicted_arrival}
                </div>
                <div className="text-[10px] text-slate-500 tabular-nums">
                  Sched {destinationStation?.scheduled_arrival ?? currentStation.scheduled_arrival}
                </div>
              </div>

              <div className="bg-white rounded-xl border border-[#DCE8F4] p-3">
                <div className="text-[10px] text-slate-500 flex items-center gap-1">
                  <Users className="w-3 h-3 text-teal-600" /> Pax Impact (Sim)
                </div>
                <div
                  className={`text-base font-bold mt-1 tabular-nums ${
                    paxSeverity === "High"
                      ? "text-rose-600"
                      : paxSeverity === "Moderate"
                      ? "text-amber-600"
                      : "text-teal-600"
                  }`}
                >
                  {paxMinutesLost.toLocaleString()}
                </div>
                <div className="text-[10px] text-slate-500 tabular-nums">
                  pax-min • {assumedPax.toLocaleString()} pax
                </div>
              </div>
            </div>

            {/* Digital Twin Movement Simulation Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                {simState === "running" ? (
                  <button
                    type="button"
                    onClick={handlePause}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-white shadow-sm transition"
                  >
                    <Pause className="w-3.5 h-3.5" /> Pause Simulation
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!tracking || trackingLoading}
                    onClick={handleStartOrResume}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-teal-600 to-sky-600 hover:from-teal-500 hover:to-sky-500 text-white shadow-sm disabled:opacity-50 transition"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {simState === "paused"
                      ? "Resume Simulation"
                      : simState === "completed"
                      ? "Restart Simulation"
                      : "Start Simulation"}
                  </button>
                )}

                <button
                  type="button"
                  disabled={
                    !tracking ||
                    trackingLoading ||
                    tracking.current_index >= tracking.route.length - 1
                  }
                  onClick={() => handleStep(1)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium bg-white border border-[#CFE0F0] text-slate-700 hover:border-sky-400 disabled:opacity-50 transition"
                >
                  <SkipForward className="w-3.5 h-3.5" /> Next Station
                </button>

                <button
                  type="button"
                  disabled={!tracking || trackingLoading}
                  onClick={handleResetSimulation}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium bg-white border border-[#CFE0F0] text-slate-700 hover:border-sky-400 disabled:opacity-50 transition"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reset
                </button>

                {/* Speed Selector */}
                <div className="inline-flex items-center gap-1 bg-white border border-[#CFE0F0] rounded-xl px-2 py-1 text-[11px]">
                  <Gauge className="w-3.5 h-3.5 text-sky-600 mr-0.5" />
                  <span className="text-slate-500 font-medium mr-1">Speed</span>
                  {SPEED_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setSpeedValue(opt.value)}
                      className={`px-1.5 py-0.5 rounded-lg font-bold transition ${
                        speedValue === opt.value
                          ? "bg-sky-600 text-white"
                          : "text-slate-600 hover:bg-[#EEF5FC]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {(onNavigateToDigitalTwin || onNavigateToAnalysis) && (
                <div className="flex flex-wrap items-center gap-2">
                  {onNavigateToDigitalTwin && (
                    <button
                      type="button"
                      onClick={onNavigateToDigitalTwin}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold bg-sky-50 border border-sky-200 text-sky-700 hover:bg-sky-100 transition"
                    >
                      Open Digital Twin <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                  {onNavigateToAnalysis && (
                    <button
                      type="button"
                      onClick={onNavigateToAnalysis}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold bg-indigo-50 border border-indigo-200 text-indigo-700 hover:bg-indigo-100 transition"
                    >
                      AI Delay Analysis <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Interactive Leaflet + OpenStreetMap Route Map */}
          {tracking && tracking.route.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                <span className="font-semibold text-slate-800">
                  Interactive Corridor Route Map (Leaflet + OpenStreetMap)
                </span>
                <span className="text-[10px] text-slate-500">
                  {tracking.coordinate_source ||
                    "Approximate geographic station coordinates for simulation visualization"}
                </span>
              </div>
              <CorridorLeafletMap
                route={tracking.route}
                currentIndex={tracking.current_index}
                segmentProgress={segmentProgress}
                progressPct={progressPct}
                trainNumber={selectedTrain.number}
                trainName={selectedTrain.shortName}
                movementStatus={statusLabel}
                heightClassName={mapHeightClassName}
              />
            </div>
          )}

          {/* Complete Interactive Route Timeline */}
          {tracking && tracking.route.length > 0 && (
            <div className="rounded-xl border border-[#DCE8F4] bg-white p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                  <Route className="w-3.5 h-3.5 text-teal-600" />
                  Corridor Route Timeline ({tracking.route.length} Stations)
                </span>
                <span className="text-[10px] text-slate-500">
                  Click any station to inspect or jump simulation state
                </span>
              </div>
              <div className="overflow-x-auto pb-1">
                <div className="flex items-stretch gap-2 min-w-[740px]">
                  {tracking.route.map((st, idx) => {
                    const isCurr = idx === tracking.current_index;
                    const isPast = idx < tracking.current_index;
                    const isNext = idx === tracking.current_index + 1;
                    const delay = st.predicted_delay_min;
                    return (
                      <button
                        key={st.station_code}
                        type="button"
                        onClick={() => handleStep(idx - tracking.current_index)}
                        className={`flex-1 min-w-[86px] text-left p-2.5 rounded-xl border transition ${
                          isCurr
                            ? "bg-sky-50 border-sky-400 ring-2 ring-sky-200 shadow-sm"
                            : isPast
                            ? "bg-teal-50/60 border-teal-200 hover:border-teal-400"
                            : isNext
                            ? "bg-blue-50/40 border-blue-200 hover:border-sky-400"
                            : "bg-[#F8FBFF] border-[#DCE8F4] hover:border-sky-300"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] font-bold text-slate-900">{st.station_code}</span>
                          <span
                            className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${
                              isCurr
                                ? "bg-sky-600 text-white"
                                : isPast
                                ? "bg-teal-100 text-teal-800"
                                : isNext
                                ? "bg-blue-100 text-blue-800"
                                : "bg-slate-100 text-slate-500"
                            }`}
                          >
                            {isCurr ? "NOW" : isPast ? "DONE" : isNext ? "NEXT" : `${st.distance_km}k`}
                          </span>
                        </div>
                        <div className="text-[10px] font-medium text-slate-600 truncate mt-1">
                          {st.station_name}
                        </div>
                        <div className="flex items-center justify-between mt-1.5 text-[10px] tabular-nums">
                          <span className="text-slate-500">{st.predicted_arrival}</span>
                          <span
                            className={`font-bold ${
                              delay >= 20
                                ? "text-rose-600"
                                : delay > 2
                                ? "text-amber-600"
                                : "text-teal-600"
                            }`}
                          >
                            +{delay}m
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Persisted Tracking, Simulation & Prediction History Tabs */}
          {showHistory && (
            <div className="rounded-xl border border-[#DCE8F4] bg-white overflow-hidden">
              <div className="px-3.5 py-2 bg-[#F4F9FE] border-b border-[#DCE8F4] flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setHistoryTab("tracking")}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                      historyTab === "tracking"
                        ? "bg-white text-sky-700 border border-sky-200 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <History className="w-3.5 h-3.5" /> Tracking History ({trackingHistory.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistoryTab("simulations")}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                      historyTab === "simulations"
                        ? "bg-white text-sky-700 border border-sky-200 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Route className="w-3.5 h-3.5" /> Simulation Runs ({simHistory.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistoryTab("predictions")}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                      historyTab === "predictions"
                        ? "bg-white text-sky-700 border border-sky-200 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Brain className="w-3.5 h-3.5" /> Prediction History ({predHistory.length})
                  </button>
                </div>
                <span className="text-[10px] text-slate-500">Persisted in backend DB</span>
              </div>

              {historyTab === "tracking" && (
                <div className="overflow-x-auto">
                  {trackingHistory.length === 0 ? (
                    <div className="p-4 text-xs text-slate-500">
                      No tracking snapshots yet. Click Start Simulation or Next Station to record history.
                    </div>
                  ) : (
                    <table className="w-full text-[11px] text-left">
                      <thead className="bg-[#F8FBFF] text-slate-500 border-b border-[#E3EDF7]">
                        <tr>
                          <th className="py-2 px-3 font-semibold">Sim Time (UTC)</th>
                          <th className="py-2 px-3 font-semibold">Train</th>
                          <th className="py-2 px-3 font-semibold">Station</th>
                          <th className="py-2 px-3 font-semibold">Prev → Next</th>
                          <th className="py-2 px-3 font-semibold">Progress</th>
                          <th className="py-2 px-3 font-semibold">Delay</th>
                          <th className="py-2 px-3 font-semibold">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EEF4FA]">
                        {trackingHistory.map((item) => (
                          <tr key={item.id} className="hover:bg-[#F7FBFF]">
                            <td className="py-1.5 px-3 font-mono text-[10px] text-slate-600 whitespace-nowrap">
                              {item.created_at.replace("T", " ").replace("+00:00", "")}
                            </td>
                            <td className="py-1.5 px-3 text-slate-700 font-medium whitespace-nowrap">
                              {item.train_id}
                            </td>
                            <td className="py-1.5 px-3 font-bold text-slate-900">{item.station_code}</td>
                            <td className="py-1.5 px-3 text-slate-600 whitespace-nowrap">
                              {item.previous_station_code || "START"} → {item.next_station_code || "END"}
                            </td>
                            <td className="py-1.5 px-3 tabular-nums text-sky-700 font-semibold">
                              {item.progress_pct.toFixed(1)}%
                            </td>
                            <td className="py-1.5 px-3 tabular-nums font-semibold text-amber-700">
                              {item.delay_min} min
                            </td>
                            <td className="py-1.5 px-3 text-slate-600 whitespace-nowrap">
                              {item.movement_status}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {historyTab === "simulations" && (
                <div className="overflow-x-auto">
                  {simHistory.length === 0 ? (
                    <div className="p-4 text-xs text-slate-500">No simulation runs recorded yet.</div>
                  ) : (
                    <table className="w-full text-[11px] text-left">
                      <thead className="bg-[#F8FBFF] text-slate-500 border-b border-[#E3EDF7]">
                        <tr>
                          <th className="py-2 px-3 font-semibold">Time (UTC)</th>
                          <th className="py-2 px-3 font-semibold">Scenario</th>
                          <th className="py-2 px-3 font-semibold">Weather</th>
                          <th className="py-2 px-3 font-semibold">Delay</th>
                          <th className="py-2 px-3 font-semibold">Recommended Strategy</th>
                          <th className="py-2 px-3 font-semibold">Pax-Min Lost</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EEF4FA]">
                        {simHistory.map((s) => (
                          <tr key={s.id} className="hover:bg-[#F7FBFF]">
                            <td className="py-1.5 px-3 font-mono text-[10px] text-slate-600 whitespace-nowrap">
                              {s.created_at.replace("T", " ").replace("+00:00", "")}
                            </td>
                            <td className="py-1.5 px-3 font-semibold text-slate-900">{s.scenario_name}</td>
                            <td className="py-1.5 px-3 text-slate-600">{s.weather}</td>
                            <td className="py-1.5 px-3 tabular-nums font-semibold text-amber-700">
                              {s.train1_delay_min} min
                            </td>
                            <td className="py-1.5 px-3 text-sky-700">{s.recommended_strategy}</td>
                            <td className="py-1.5 px-3 tabular-nums font-semibold text-slate-800">
                              {s.passenger_minutes_lost.toLocaleString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {historyTab === "predictions" && (
                <div className="overflow-x-auto">
                  {predHistory.length === 0 ? (
                    <div className="p-4 text-xs text-slate-500">No ML delay predictions recorded yet.</div>
                  ) : (
                    <table className="w-full text-[11px] text-left">
                      <thead className="bg-[#F8FBFF] text-slate-500 border-b border-[#E3EDF7]">
                        <tr>
                          <th className="py-2 px-3 font-semibold">Time (UTC)</th>
                          <th className="py-2 px-3 font-semibold">Train</th>
                          <th className="py-2 px-3 font-semibold">Station</th>
                          <th className="py-2 px-3 font-semibold">Weather</th>
                          <th className="py-2 px-3 font-semibold">Prev Delay</th>
                          <th className="py-2 px-3 font-semibold">Predicted Next</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EEF4FA]">
                        {predHistory.map((p) => (
                          <tr key={p.id} className="hover:bg-[#F7FBFF]">
                            <td className="py-1.5 px-3 font-mono text-[10px] text-slate-600 whitespace-nowrap">
                              {p.created_at.replace("T", " ").replace("+00:00", "")}
                            </td>
                            <td className="py-1.5 px-3 font-medium text-slate-800">{p.train_id}</td>
                            <td className="py-1.5 px-3 font-bold text-slate-900">{p.station_code}</td>
                            <td className="py-1.5 px-3 text-slate-600">{p.weather_category}</td>
                            <td className="py-1.5 px-3 tabular-nums text-slate-700">
                              {p.previous_delay_min} min
                            </td>
                            <td className="py-1.5 px-3 tabular-nums font-bold text-blue-700">
                              {p.predicted_next_delay_min} min
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="p-4 rounded-xl bg-[#F5F9FE] border border-[#DCE8F4] text-xs text-slate-500">
          {loading || trackingLoading
            ? "Loading simulated train telemetry from FastAPI backend..."
            : "Select a simulated train above to view its live corridor telemetry and interactive map."}
        </div>
      )}
    </SectionCard>
  );
}
