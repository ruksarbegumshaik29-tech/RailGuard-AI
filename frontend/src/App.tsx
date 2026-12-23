import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Loader2 } from "lucide-react";
import CommandLayout from "./layouts/CommandLayout";
import AuthScreen from "./components/AuthScreen";
import DashboardOverviewPage from "./components/DashboardOverviewPage";
import TrainSearchAndOverviewPanel from "./components/TrainSearchAndOverviewPanel";
import DigitalTwinPanel, { type TwinFormState } from "./components/DigitalTwinPanel";
import ExplainableAIPanel from "./components/ExplainableAIPanel";
import DelayDNAPanel from "./components/DelayDNAPanel";
import ArenaAndWhatIfPanel from "./components/ArenaAndWhatIfPanel";
import SmartSchedulingCard from "./components/SmartSchedulingCard";
import MultiTrainSmartSchedulingPanel from "./components/MultiTrainSmartSchedulingPanel";
import MultiTrainCorridorSyncCard from "./components/MultiTrainCorridorSyncCard";
import { FeedbackBanner } from "./components/ui/ControlPrimitives";
import {
  api,
  ApiError,
  clearStoredToken,
  getStoredToken,
  setUnauthorizedHandler,
} from "./services/api";
import type {
  ApplyScheduleParams,
  DashboardSummary,
  DelayDNAHistoryRecord,
  ModelMetrics,
  NavSection,
  PredictRequest,
  PredictResponse,
  PredictionHistoryRecord,
  PriorityPolicy,
  RippleResponse,
  SimulateRequest,
  SimulateResponse,
  SimulationHistoryRecord,
  SmartScheduleResponse,
  MultiTrainOptimizeResponse,
  TrainRecord,
  UserPublic,
} from "./types";
import { getTrainPositionSnapshot, parseTrainRecord } from "./utils/trainHelpers";

const DEFAULT_TWIN_FORM: TwinFormState = {
  scenario_name: "OPERATION: THE FOG RIPPLE",
  train1_start_station: "DVD",
  train1_initial_delay_min: 25,
  train1_passengers: 1200,
  train2_start_station: "VSKP",
  train2_initial_delay_min: 6,
  train2_passengers: 850,
  weather_category: "Fog",
  rainfall_mm: 5,
  fog_severity: 0.85,
  recovery_buffer_multiplier: 1.0,
  halt_duration_delta_min: 0,
  time_of_travel: "Morning",
  day_of_week: "Weekday",
};

export default function App() {
  const [activeNav, setActiveNav] = useState<NavSection>("dashboard");
  const [backendOnline, setBackendOnline] = useState(false);
  const [authChecking, setAuthChecking] = useState(true);
  const [currentUser, setCurrentUser] = useState<UserPublic | null>(null);
  const [authBanner, setAuthBanner] = useState<{
    type: "info" | "success" | "error";
    message: string;
  } | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  const [trains, setTrains] = useState<TrainRecord[]>([]);
  const [selectedTrainId, setSelectedTrainId] = useState<string>("12727_GODAVARI_EXP");
  const [selectedRipple, setSelectedRipple] = useState<RippleResponse | null>(null);
  const [simStepIndex, setSimStepIndex] = useState<number | null>(null);
  const [simSegmentProgress, setSimSegmentProgress] = useState<number>(0);
  const [history, setHistory] = useState<SimulationHistoryRecord[]>([]);
  const [dnaHistory, setDnaHistory] = useState<DelayDNAHistoryRecord[]>([]);
  const [predictionHistory, setPredictionHistory] = useState<PredictionHistoryRecord[]>([]);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);

  const [metrics, setMetrics] = useState<ModelMetrics | null>(null);
  const [prediction, setPrediction] = useState<PredictResponse | null>(null);
  const [simulation, setSimulation] = useState<SimulateResponse | null>(null);
  const [form, setForm] = useState<TwinFormState>(DEFAULT_TWIN_FORM);
  const [loadingSim, setLoadingSim] = useState(false);
  const [loadingPredict, setLoadingPredict] = useState(false);
  const [loadingTrains, setLoadingTrains] = useState(false);
  const [smartSchedule, setSmartSchedule] = useState<SmartScheduleResponse | null>(null);
  const [loadingSmartSchedule, setLoadingSmartSchedule] = useState(false);
  const [smartScheduleError, setSmartScheduleError] = useState<string | null>(null);
  const [smartScheduleApplied, setSmartScheduleApplied] = useState(false);
  const [multiSchedule, setMultiSchedule] = useState<MultiTrainOptimizeResponse | null>(null);
  const [appliedMultiSchedule, setAppliedMultiSchedule] = useState<MultiTrainOptimizeResponse | null>(null);
  const [originalFormSnapshot, setOriginalFormSnapshot] = useState<TwinFormState | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "loading" | "success" | "error";
    message: string;
  } | null>(null);
  const dashboardLoadingRef = useRef(false);

  const clearProtectedState = useCallback(() => {
    dashboardLoadingRef.current = false;
    setTrains([]);
    setSelectedRipple(null);
    setSimStepIndex(null);
    setSimSegmentProgress(0);
    setHistory([]);
    setDnaHistory([]);
    setPredictionHistory([]);
    setSummary(null);
    setMetrics(null);
    setPrediction(null);
    setSimulation(null);
    setLoadingSim(false);
    setLoadingPredict(false);
    setLoadingTrains(false);
    setSmartSchedule(null);
    setLoadingSmartSchedule(false);
    setSmartScheduleError(null);
    setSmartScheduleApplied(false);
    setMultiSchedule(null);
    setAppliedMultiSchedule(null);
    setOriginalFormSnapshot(null);
    setActiveNav("dashboard");
    setFeedback(null);
    try {
      window.sessionStorage.removeItem("railguard_dash_cache");
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const fetchTrainRipple = useCallback(async (trainId: string, f: TwinFormState) => {
    const isTrain2 = trainId === "17240_VSKP_RJY_PASS";
    try {
      const rippleRes = await api.ripple({
        train_id: trainId,
        start_station_code: isTrain2 ? f.train2_start_station : f.train1_start_station,
        initial_delay_min: isTrain2 ? f.train2_initial_delay_min : f.train1_initial_delay_min,
        weather_category: f.weather_category,
        rainfall_mm: f.rainfall_mm,
        fog_severity: f.fog_severity,
        recovery_buffer_multiplier: f.recovery_buffer_multiplier,
        halt_duration_delta_min: f.halt_duration_delta_min,
        time_of_travel: f.time_of_travel,
        day_of_week: f.day_of_week,
      });
      setSelectedRipple(rippleRes);
    } catch {
      // Fall back gracefully to simulation journey if ripple request fails
    }
  }, []);

  const loadDashboardData = useCallback(() => {
    if (dashboardLoadingRef.current) return;
    dashboardLoadingRef.current = true;

    // Hydrate safe cached reference data immediately for instant paint (refreshed below)
    try {
      const raw = window.sessionStorage.getItem("railguard_dash_cache");
      if (raw) {
        const cached = JSON.parse(raw) as {
          trains?: TrainRecord[];
          metrics?: ModelMetrics | null;
          summary?: DashboardSummary | null;
        };
        if (cached.trains?.length) setTrains(cached.trains);
        if (cached.metrics) setMetrics(cached.metrics);
        if (cached.summary) setSummary(cached.summary);
      }
    } catch {
      // Ignore cache read/parse errors
    }

    const updateCache = (patch: {
      trains?: TrainRecord[];
      metrics?: ModelMetrics;
      summary?: DashboardSummary;
    }) => {
      try {
        const raw = window.sessionStorage.getItem("railguard_dash_cache");
        const existing = raw ? JSON.parse(raw) : {};
        window.sessionStorage.setItem("railguard_dash_cache", JSON.stringify({ ...existing, ...patch }));
      } catch {
        // Ignore cache write errors
      }
    };

    const reportError = (label: string, err: unknown) => {
      if (err instanceof ApiError && err.status === 401) return;
      const msg = err instanceof Error ? err.message : "Request failed";
      setFeedback({ type: "error", message: `${label}: ${msg}` });
    };

    // Each endpoint loads independently and paints its own UI panel as soon as it resolves
    setLoadingTrains(true);
    api
      .trains()
      .then((res) => {
        setTrains(res.trains);
        updateCache({ trains: res.trains });
        const activeTrainId = res.trains[0]?.id || "12727_GODAVARI_EXP";
        setSelectedTrainId(activeTrainId);

        // Fetch train-specific ripple independently (lightweight & cached on backend)
        api
          .ripple({
            train_id: activeTrainId,
            start_station_code: DEFAULT_TWIN_FORM.train1_start_station,
            initial_delay_min: DEFAULT_TWIN_FORM.train1_initial_delay_min,
            weather_category: DEFAULT_TWIN_FORM.weather_category,
            rainfall_mm: DEFAULT_TWIN_FORM.rainfall_mm,
            fog_severity: DEFAULT_TWIN_FORM.fog_severity,
            recovery_buffer_multiplier: DEFAULT_TWIN_FORM.recovery_buffer_multiplier,
            halt_duration_delta_min: DEFAULT_TWIN_FORM.halt_duration_delta_min,
            time_of_travel: DEFAULT_TWIN_FORM.time_of_travel,
            day_of_week: DEFAULT_TWIN_FORM.day_of_week,
          })
          .then((r) => setSelectedRipple(r))
          .catch((err) => reportError("Corridor Ripple", err));

        // Fetch initial ML prediction independently
        setLoadingPredict(true);
        api
          .predict({
            train_id: activeTrainId,
            station_code: "DVD",
            previous_delay_min: 25,
            weather_category: "Fog",
            rainfall_mm: 0,
            fog_severity: 0.85,
            scheduled_travel_time_min: 18,
            actual_simulated_travel_time_min: 24,
            halt_duration_min: 2,
            recovery_buffer_min: 1.8,
            time_of_travel: "Morning",
            day_of_week: "Weekday",
          })
          .then((p) => setPrediction(p))
          .catch((err) => reportError("ML Prediction", err))
          .finally(() => setLoadingPredict(false));
      })
      .catch((err) => reportError("Trains", err))
      .finally(() => setLoadingTrains(false));

    api
      .modelMetrics()
      .then((m) => {
        setMetrics(m);
        updateCache({ metrics: m });
      })
      .catch((err) => reportError("ML Metrics", err));

    api
      .dashboardSummary()
      .then((s) => {
        setSummary(s);
        updateCache({ summary: s });
      })
      .catch((err) => reportError("Dashboard Summary", err));

    api
      .history()
      .then((h) => setHistory(h.history))
      .catch(() => undefined);

    api
      .delayDnaHistory()
      .then((d) => setDnaHistory(d.history))
      .catch(() => undefined);

    api
      .predictionHistory()
      .then((p) => setPredictionHistory(p.history))
      .catch(() => undefined);

    // Background 5-strategy Digital Twin warmup (never blocks login or dashboard paint)
    setLoadingSim(true);
    api
      .runFogRippleDemo()
      .then((simRes) => {
        setSimulation(simRes);
        api
          .history()
          .then((h) => setHistory(h.history))
          .catch(() => undefined);
        api
          .dashboardSummary()
          .then((s) => {
            setSummary(s);
            updateCache({ summary: s });
          })
          .catch(() => undefined);
      })
      .catch((err) => reportError("Background Simulation", err))
      .finally(() => {
        setLoadingSim(false);
        dashboardLoadingRef.current = false;
      });
  }, []);

  useEffect(() => {
    setUnauthorizedHandler((msg) => {
      clearStoredToken();
      setCurrentUser(null);
      clearProtectedState();
      setAuthBanner({
        type: "error",
        message: msg || "Your session has expired. Please sign in again.",
      });
    });

    return () => {
      setUnauthorizedHandler(null);
    };
  }, [clearProtectedState]);

  useEffect(() => {
    let active = true;
    async function boot() {
      let online = false;
      try {
        await api.health();
        online = true;
      } catch {
        online = false;
      }

      if (!active) return;
      setBackendOnline(online);

      if (!online) {
        setAuthBanner({
          type: "error",
          message: `Backend API not reachable at ${api.baseUrl}. Start FastAPI with uvicorn to sign in and run simulations.`,
        });
        setAuthChecking(false);
        return;
      }

      const existingToken = getStoredToken();
      if (!existingToken) {
        setAuthChecking(false);
        return;
      }

      try {
        const me = await api.auth.me();
        if (!active) return;
        setCurrentUser(me);
        setAuthBanner(null);
        setAuthChecking(false);
        loadDashboardData();
      } catch (err) {
        if (!active) return;
        clearStoredToken();
        setCurrentUser(null);
        clearProtectedState();
        if (err instanceof ApiError && err.status === 401) {
          setAuthBanner({
            type: "info",
            message: "Your previous session expired. Please sign in again.",
          });
        }
      } finally {
        if (active) setAuthChecking(false);
      }
    }

    boot();
    return () => {
      active = false;
    };
  }, [clearProtectedState, loadDashboardData]);

  const handleAuthSuccess = (user: UserPublic) => {
    setCurrentUser(user);
    setBackendOnline(true);
    setAuthBanner(null);
    loadDashboardData();
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await api.auth.logout();
    } catch {
      // Proceed with local cleanup even if backend session is already gone
    } finally {
      clearStoredToken();
      setCurrentUser(null);
      clearProtectedState();
      setAuthBanner({ type: "success", message: "You have been signed out securely." });
      setLoggingOut(false);
    }
  };

  const handlePositionChange = useCallback((stepIndex: number, segProg: number) => {
    setSimStepIndex(stepIndex);
    setSimSegmentProgress(segProg);
  }, []);

  const handleSelectTrain = async (trainId: string) => {
    setSelectedTrainId(trainId);
    setSimStepIndex(null);
    setSimSegmentProgress(0);
    if (!currentUser) return;
    await fetchTrainRipple(trainId, form);
  };

  const handleRunSimulation = async (overrides?: Partial<SimulateRequest>) => {
    setLoadingSim(true);
    setFeedback({ type: "loading", message: "Running Digital Twin & Recovery Arena simulation..." });
    try {
      const mergedForm = { ...form, ...(overrides || {}) };
      const payload: SimulateRequest = mergedForm;
      const [res, histRes, sumRes, dnaHistRes] = await Promise.all([
        api.simulate(payload),
        api.history(),
        api.dashboardSummary(),
        api.delayDnaHistory(),
      ]);
      setSimulation(res);
      setHistory(histRes.history);
      setSummary(sumRes);
      setDnaHistory(dnaHistRes.history);
      await fetchTrainRipple(selectedTrainId, mergedForm);
      setFeedback({ type: "success", message: `Simulation complete: ${res.scenario_name}` });
    } catch (err) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Simulation error",
      });
    } finally {
      setLoadingSim(false);
    }
  };

  const handleRunWhatIf = async (overrides?: Partial<SimulateRequest>) => {
    setLoadingSim(true);
    setFeedback({ type: "loading", message: "Running What-If simulation & persisting scenario..." });
    try {
      const mergedForm = { ...form, ...(overrides || {}) };
      const payload: SimulateRequest = mergedForm;
      const [res, histRes, sumRes, dnaHistRes] = await Promise.all([
        api.whatIf(payload),
        api.history(),
        api.dashboardSummary(),
        api.delayDnaHistory(),
      ]);
      setSimulation(res);
      setHistory(histRes.history);
      setSummary(sumRes);
      setDnaHistory(dnaHistRes.history);
      await fetchTrainRipple(selectedTrainId, mergedForm);
      setFeedback({ type: "success", message: `What-If saved: ${res.scenario_name}` });
    } catch (err) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "What-If simulation error",
      });
    } finally {
      setLoadingSim(false);
    }
  };

  const handleRunFogDemo = async () => {
    setForm(DEFAULT_TWIN_FORM);
    setSmartScheduleApplied(false);
    setMultiSchedule(null);
    setAppliedMultiSchedule(null);
    setOriginalFormSnapshot(null);
    setLoadingSim(true);
    setFeedback({ type: "loading", message: "Running OPERATION: THE FOG RIPPLE..." });
    try {
      const [res, histRes] = await Promise.all([api.runFogRippleDemo(), api.history()]);
      setSimulation(res);
      setHistory(histRes.history);
      await fetchTrainRipple(selectedTrainId, DEFAULT_TWIN_FORM);
      setFeedback({ type: "success", message: "OPERATION: THE FOG RIPPLE simulation updated." });
    } catch (err) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Demo error",
      });
    } finally {
      setLoadingSim(false);
    }
  };

  const handleOptimizeSchedule = async (policyConfig: {
    priority_policy: PriorityPolicy;
    allow_departure_shift: boolean;
    max_departure_shift_min: number;
    allow_halt_optimization: boolean;
    allow_buffer_optimization: boolean;
    min_safe_headway_min: number;
  }) => {
    setLoadingSmartSchedule(true);
    setSmartScheduleError(null);
    try {
      const res = await api.optimizeSmartSchedule({
        ...form,
        ...policyConfig,
      });
      setSmartSchedule(res);
      setSmartScheduleApplied(false);
      setFeedback({ type: "success", message: res.status_message });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to optimize schedule";
      setSmartScheduleError(msg);
    } finally {
      setLoadingSmartSchedule(false);
    }
  };

  const handleApplyOptimizedSchedule = async (params: ApplyScheduleParams) => {
    if (!originalFormSnapshot) {
      setOriginalFormSnapshot({ ...form });
    }
    const nextForm: TwinFormState = {
      ...form,
      recovery_buffer_multiplier: params.recovery_buffer_multiplier,
      halt_duration_delta_min: params.halt_duration_delta_min,
      scenario_name: `Optimized Schedule (${smartSchedule?.priority_policy ?? "SMART"})`,
    };
    setForm(nextForm);
    setSmartScheduleApplied(true);
    await handleRunSimulation({
      ...nextForm,
      custom_hold_station: params.custom_hold_station,
      custom_hold_min: params.custom_hold_min,
    });
  };

  const handleRevertOriginalSchedule = async () => {
    const restore = originalFormSnapshot || DEFAULT_TWIN_FORM;
    setForm(restore);
    setSmartScheduleApplied(false);
    setMultiSchedule(null);
    setAppliedMultiSchedule(null);
    setOriginalFormSnapshot(null);
    await handleRunSimulation(restore);
  };

  const handleApplyMultiSchedule = async (
    res: MultiTrainOptimizeResponse,
    params: ApplyScheduleParams
  ) => {
    if (!originalFormSnapshot) {
      setOriginalFormSnapshot({ ...form });
    }
    const nextForm: TwinFormState = {
      ...form,
      recovery_buffer_multiplier: params.recovery_buffer_multiplier,
      halt_duration_delta_min: params.halt_duration_delta_min,
      scenario_name: `Multi-Train Optimized (${res.trains_evaluated} Trains • ${res.priority_policy})`,
    };
    setForm(nextForm);
    setAppliedMultiSchedule(res);
    setSmartScheduleApplied(true);
    setActiveNav("digital-twin");
    await handleRunSimulation({
      ...nextForm,
      custom_hold_station: params.custom_hold_station,
      custom_hold_min: params.custom_hold_min,
    });
    setFeedback({
      type: "success",
      message: `Applied optimized schedule for ${res.trains_evaluated} trains to Digital Twin (${res.total_delay_saved_min}m delay saved, ${res.conflicts_resolved_count} conflict(s) resolved).`,
    });
  };

  const renderSmartScheduling = (contextLabel: string, defaultExpandedTable = false) => (
    <SmartSchedulingCard
      contextLabel={contextLabel}
      form={form}
      result={smartSchedule}
      loading={loadingSmartSchedule}
      error={smartScheduleError}
      applied={smartScheduleApplied}
      onOptimize={handleOptimizeSchedule}
      onApplyToDigitalTwin={handleApplyOptimizedSchedule}
      onRevertOriginal={handleRevertOriginalSchedule}
      defaultExpandedTable={defaultExpandedTable}
    />
  );

  const handlePredict = async (payload: PredictRequest) => {
    setLoadingPredict(true);
    setFeedback({ type: "loading", message: "Running RandomForestRegressor delay prediction..." });
    try {
      const res = await api.predict(payload);
      setPrediction(res);
      const [predHistRes, sumRes] = await Promise.all([
        api.predictionHistory(),
        api.dashboardSummary(),
      ]);
      setPredictionHistory(predHistRes.history);
      setSummary(sumRes);
      setFeedback({
        type: "success",
        message: `Predicted ${res.predicted_next_delay_min} min delay at next block from ${res.station_code}.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Prediction error",
      });
    } finally {
      setLoadingPredict(false);
    }
  };

  const isTrain2 = selectedTrainId === "17240_VSKP_RJY_PASS";
  const activeJourney = useMemo(() => {
    if (selectedRipple && selectedRipple.train_id === selectedTrainId) {
      return selectedRipple.journey;
    }
    if (!simulation) return [];
    return isTrain2 ? simulation.train2_journey : simulation.train1_journey;
  }, [selectedRipple, selectedTrainId, simulation, isTrain2]);

  const activeOrigin = isTrain2 ? form.train2_start_station : form.train1_start_station;
  const activeSnapshot = useMemo(
    () => getTrainPositionSnapshot(activeJourney, activeOrigin, simStepIndex),
    [activeJourney, activeOrigin, simStepIndex]
  );

  const activeTotalAbsorbed =
    selectedRipple && selectedRipple.train_id === selectedTrainId && typeof selectedRipple.total_delay_absorbed_min === "number"
      ? selectedRipple.total_delay_absorbed_min
      : !isTrain2 && typeof simulation?.total_delay_absorbed_min === "number"
      ? simulation.total_delay_absorbed_min
      : activeSnapshot?.totalDelayAbsorbedMin ?? 0;

  const activeRecStationsCount =
    selectedRipple && selectedRipple.train_id === selectedTrainId && typeof selectedRipple.recovery_stations_count === "number"
      ? selectedRipple.recovery_stations_count
      : !isTrain2 && typeof simulation?.recovery_stations_count === "number"
      ? simulation.recovery_stations_count
      : activeSnapshot?.recoveryStationsCount ?? 0;

  const activeRecStationsTotal =
    selectedRipple && selectedRipple.train_id === selectedTrainId && typeof selectedRipple.recovery_stations_total === "number"
      ? selectedRipple.recovery_stations_total
      : !isTrain2 && typeof simulation?.recovery_stations_total === "number"
      ? simulation.recovery_stations_total
      : activeSnapshot?.recoveryStationsTotal ?? activeJourney.length;

  const activeDelayDna =
    selectedRipple && selectedRipple.train_id === selectedTrainId
      ? selectedRipple.delay_dna
      : simulation?.delay_dna ?? null;

  const selectedTrainInfo = useMemo(() => {
    const found = trains.find((t) => t.id === selectedTrainId);
    return found ? parseTrainRecord(found) : null;
  }, [trains, selectedTrainId]);

  const kpis = {
    totalTrains: trains.length > 0 ? String(trains.length) : "--",
    totalTrainsSub: summary
      ? `Persisted in ${summary.database.dialect.toUpperCase()} (${summary.counts.simulations} sims)`
      : trains.length > 0
      ? "Registered in corridor DB"
      : loadingTrains
      ? "Loading corridor trains..."
      : "Waiting for backend",
    activeTrains:
      simulation || selectedRipple
        ? String(trains.length || 2)
        : "0",
    activeTrainsSub:
      simulation || selectedRipple
        ? "Running in Digital Twin simulation"
        : "Loading simulation state...",
    currentDelay: activeSnapshot ? `${activeSnapshot.currentDelayMin} min` : "--",
    currentDelaySub: activeSnapshot
      ? `${selectedTrainInfo?.number ?? ""} at ${activeSnapshot.currentStation.station_code}`
      : "Select a simulated train",
    predictedDelay: activeSnapshot
      ? `${activeSnapshot.predictedNextDelayMin} min`
      : prediction
      ? `${prediction.predicted_next_delay_min} min`
      : "--",
    predictedDelaySub: activeSnapshot?.nextStation
      ? `Next stop: ${activeSnapshot.nextStation.station_name} (${activeSnapshot.nextStation.station_code})`
      : prediction
      ? `From ${prediction.station_code} (RF Model)`
      : "Awaiting prediction",
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-[#F2F7FC] text-slate-900 flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-8 h-8 text-sky-600 animate-spin" />
        <p className="text-xs font-medium text-slate-500 tracking-wide">
          Restoring RailGuard AI command session...
        </p>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <AuthScreen
        backendOnline={backendOnline}
        initialBanner={authBanner}
        onAuthSuccess={handleAuthSuccess}
      />
    );
  }

  return (
    <CommandLayout
      activeNav={activeNav}
      onSelectNav={setActiveNav}
      backendOnline={backendOnline}
      modelReady={Boolean(metrics)}
      lastSimulationName={simulation?.scenario_name ?? "None"}
      onRunFogDemo={handleRunFogDemo}
      loadingDemo={loadingSim}
      user={currentUser}
      onLogout={handleLogout}
      loggingOut={loggingOut}
    >
      {feedback && <FeedbackBanner type={feedback.type} message={feedback.message} />}

      <AnimatePresence mode="wait">
        <motion.div
          key={activeNav}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
        >
          {activeNav === "dashboard" && (
            <DashboardOverviewPage
              kpis={kpis}
              trains={trains}
              selectedTrainId={selectedTrainId}
              onSelectTrain={handleSelectTrain}
              snapshot={activeSnapshot}
              journey={activeJourney}
              scenarioName={simulation?.scenario_name ?? "OPERATION: THE FOG RIPPLE"}
              weatherLabel={form.weather_category}
              onNavigate={setActiveNav}
              summary={summary}
              startStationCode={activeOrigin}
              initialDelayMin={isTrain2 ? form.train2_initial_delay_min : form.train1_initial_delay_min}
              rainfallMm={form.rainfall_mm}
              fogSeverity={form.fog_severity}
              externalStepIndex={simStepIndex}
              onPositionChange={handlePositionChange}
            />
          )}

          {activeNav === "train-search" && (
            <TrainSearchAndOverviewPanel
              trains={trains}
              selectedTrainId={selectedTrainId}
              onSelectTrain={handleSelectTrain}
              snapshot={activeSnapshot}
              weatherLabel={form.weather_category}
              loading={loadingSim}
              startStationCode={activeOrigin}
              initialDelayMin={isTrain2 ? form.train2_initial_delay_min : form.train1_initial_delay_min}
              rainfallMm={form.rainfall_mm}
              fogSeverity={form.fog_severity}
              onNavigateToDigitalTwin={() => setActiveNav("digital-twin")}
              onNavigateToAnalysis={() => setActiveNav("ai-analysis")}
              showHistory={true}
              mapHeightClassName="h-[400px]"
              externalStepIndex={simStepIndex}
              onPositionChange={handlePositionChange}
            />
          )}

          {activeNav === "digital-twin" && (
            <DigitalTwinPanel
              mode="twin"
              form={form}
              setForm={setForm}
              onRunSimulation={() => handleRunSimulation()}
              onReset={handleRunFogDemo}
              simulation={simulation}
              trains={trains}
              selectedTrainId={selectedTrainId}
              onSelectTrain={handleSelectTrain}
              selectedTrainJourney={activeJourney}
              loading={loadingSim}
              simStepIndex={simStepIndex}
              simSegmentProgress={simSegmentProgress}
              onPositionChange={handlePositionChange}
              totalDelayAbsorbedMin={activeTotalAbsorbed}
              recoveryStationsCount={activeRecStationsCount}
              recoveryStationsTotal={activeRecStationsTotal}
              multiTrainSyncSlot={
                appliedMultiSchedule ? (
                  <MultiTrainCorridorSyncCard
                    schedule={appliedMultiSchedule}
                    onClearSync={() => setAppliedMultiSchedule(null)}
                  />
                ) : null
              }
              smartScheduleSlot={renderSmartScheduling("Digital Twin", true)}
            />
          )}

          {activeNav === "ai-analysis" && (
            <ExplainableAIPanel
              mode="analysis"
              prediction={prediction}
              onPredict={handlePredict}
              loading={loadingPredict}
              trains={trains}
              selectedTrainId={selectedTrainId}
              onSelectTrain={handleSelectTrain}
              snapshot={activeSnapshot}
              twinForm={form}
              predictionHistory={predictionHistory}
              smartScheduleSlot={renderSmartScheduling("AI Delay Analysis")}
            />
          )}

          {activeNav === "explainable-ai" && (
            <ExplainableAIPanel
              mode="explainable"
              prediction={prediction}
              onPredict={handlePredict}
              loading={loadingPredict}
              trains={trains}
              selectedTrainId={selectedTrainId}
              onSelectTrain={handleSelectTrain}
              snapshot={activeSnapshot}
              twinForm={form}
              predictionHistory={predictionHistory}
            />
          )}

          {activeNav === "delay-dna" && (
            <DelayDNAPanel
              dna={activeDelayDna}
              trains={trains}
              selectedTrainId={selectedTrainId}
              onSelectTrain={handleSelectTrain}
              history={history}
              dnaHistory={dnaHistory}
            />
          )}

          {activeNav === "multi-station" && (
            <DigitalTwinPanel
              mode="multi-station"
              form={form}
              setForm={setForm}
              onRunSimulation={() => handleRunSimulation()}
              onReset={handleRunFogDemo}
              simulation={simulation}
              trains={trains}
              selectedTrainId={selectedTrainId}
              onSelectTrain={handleSelectTrain}
              selectedTrainJourney={activeJourney}
              loading={loadingSim}
              simStepIndex={simStepIndex}
              simSegmentProgress={simSegmentProgress}
              onPositionChange={handlePositionChange}
              totalDelayAbsorbedMin={activeTotalAbsorbed}
              recoveryStationsCount={activeRecStationsCount}
              recoveryStationsTotal={activeRecStationsTotal}
              smartScheduleSlot={renderSmartScheduling("Multi-Station Prediction", true)}
            />
          )}

          {activeNav === "recovery-prediction" && (
            <DigitalTwinPanel
              mode="recovery"
              form={form}
              setForm={setForm}
              onRunSimulation={() => handleRunSimulation()}
              onReset={handleRunFogDemo}
              simulation={simulation}
              trains={trains}
              selectedTrainId={selectedTrainId}
              onSelectTrain={handleSelectTrain}
              selectedTrainJourney={activeJourney}
              loading={loadingSim}
              simStepIndex={simStepIndex}
              simSegmentProgress={simSegmentProgress}
              onPositionChange={handlePositionChange}
              totalDelayAbsorbedMin={activeTotalAbsorbed}
              recoveryStationsCount={activeRecStationsCount}
              recoveryStationsTotal={activeRecStationsTotal}
              smartScheduleSlot={renderSmartScheduling("Recovery Prediction")}
            />
          )}

          {activeNav === "smart-scheduling" && (
            <MultiTrainSmartSchedulingPanel
              form={form}
              multiResult={multiSchedule}
              setMultiResult={(res) => {
                setMultiSchedule(res);
                if (!res) setAppliedMultiSchedule(null);
              }}
              applied={Boolean(
                appliedMultiSchedule &&
                  multiSchedule &&
                  appliedMultiSchedule.trains_evaluated === multiSchedule.trains_evaluated &&
                  appliedMultiSchedule.total_delay_optimized_min === multiSchedule.total_delay_optimized_min
              )}
              onApplyToDigitalTwin={handleApplyMultiSchedule}
              onNavigateToDigitalTwin={() => setActiveNav("digital-twin")}
            />
          )}

          {activeNav === "what-if" && (
            <ArenaAndWhatIfPanel
              mode="what-if"
              simulation={simulation}
              form={form}
              setForm={setForm}
              onRunCustom={handleRunWhatIf}
              onReset={handleRunFogDemo}
              loading={loadingSim}
              smartScheduleSlot={renderSmartScheduling("What-If Simulator")}
            />
          )}

          {activeNav === "recovery-arena" && (
            <ArenaAndWhatIfPanel
              mode="arena"
              simulation={simulation}
              form={form}
              setForm={setForm}
              onRunCustom={handleRunSimulation}
              onReset={handleRunFogDemo}
              loading={loadingSim}
              smartScheduleSlot={renderSmartScheduling("Recovery Decision Arena")}
            />
          )}

          {activeNav === "passenger-impact" && (
            <ArenaAndWhatIfPanel
              mode="passenger"
              simulation={simulation}
              form={form}
              setForm={setForm}
              onRunCustom={handleRunSimulation}
              onReset={handleRunFogDemo}
              loading={loadingSim}
              smartScheduleSlot={renderSmartScheduling("Passenger Impact")}
            />
          )}
        </motion.div>
      </AnimatePresence>
    </CommandLayout>
  );
}
