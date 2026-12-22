import React, { useCallback, useEffect, useMemo, useState } from "react";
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
import { FeedbackBanner } from "./components/ui/ControlPrimitives";
import {
  api,
  ApiError,
  clearStoredToken,
  getStoredToken,
  setUnauthorizedHandler,
} from "./services/api";
import type {
  ModelMetrics,
  NavSection,
  PredictRequest,
  PredictResponse,
  RippleResponse,
  SimulateRequest,
  SimulateResponse,
  SimulationHistoryRecord,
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
  const [history, setHistory] = useState<SimulationHistoryRecord[]>([]);

  const [metrics, setMetrics] = useState<ModelMetrics | null>(null);
  const [prediction, setPrediction] = useState<PredictResponse | null>(null);
  const [simulation, setSimulation] = useState<SimulateResponse | null>(null);
  const [form, setForm] = useState<TwinFormState>(DEFAULT_TWIN_FORM);
  const [loadingSim, setLoadingSim] = useState(false);
  const [loadingPredict, setLoadingPredict] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "loading" | "success" | "error";
    message: string;
  } | null>(null);

  const clearProtectedState = useCallback(() => {
    setTrains([]);
    setSelectedRipple(null);
    setHistory([]);
    setMetrics(null);
    setPrediction(null);
    setSimulation(null);
    setActiveNav("dashboard");
    setFeedback(null);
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

  const loadDashboardData = useCallback(async () => {
    setFeedback({ type: "loading", message: "Loading RailGuard AI Digital Twin & ML engine..." });
    try {
      const [trRes, m, p, s, histRes] = await Promise.all([
        api.trains(),
        api.modelMetrics(),
        api.predict({
          train_id: "12727_GODAVARI_EXP",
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
        }),
        api.runFogRippleDemo(),
        api.history(),
      ]);
      setTrains(trRes.trains);
      setMetrics(m);
      setPrediction(p);
      setSimulation(s);
      setHistory(histRes.history);
      setFeedback(null);

      await fetchTrainRipple("12727_GODAVARI_EXP", DEFAULT_TWIN_FORM);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        return;
      }
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to load dashboard simulation data.",
      });
    }
  }, [fetchTrainRipple]);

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
        await loadDashboardData();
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

  const handleAuthSuccess = async (user: UserPublic) => {
    setCurrentUser(user);
    setBackendOnline(true);
    setAuthBanner(null);
    await loadDashboardData();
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

  const handleSelectTrain = async (trainId: string) => {
    setSelectedTrainId(trainId);
    if (!currentUser) return;
    await fetchTrainRipple(trainId, form);
  };

  const handleRunSimulation = async (overrides?: Partial<SimulateRequest>) => {
    setLoadingSim(true);
    setFeedback({ type: "loading", message: "Running Digital Twin & Recovery Arena simulation..." });
    try {
      const mergedForm = { ...form, ...(overrides || {}) };
      const payload: SimulateRequest = mergedForm;
      const [res, histRes] = await Promise.all([api.simulate(payload), api.history()]);
      setSimulation(res);
      setHistory(histRes.history);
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

  const handleRunFogDemo = async () => {
    setForm(DEFAULT_TWIN_FORM);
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

  const handlePredict = async (payload: PredictRequest) => {
    setLoadingPredict(true);
    setFeedback({ type: "loading", message: "Running RandomForestRegressor delay prediction..." });
    try {
      const res = await api.predict(payload);
      setPrediction(res);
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
    () => getTrainPositionSnapshot(activeJourney, activeOrigin),
    [activeJourney, activeOrigin]
  );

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
    totalTrainsSub: trains.length > 0 ? "Registered in SQLite corridor DB" : "Waiting for backend",
    activeTrains: simulation ? String(trains.length || 2) : "0",
    activeTrainsSub: simulation ? "Running in Digital Twin simulation" : "Run simulation to start",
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
            />
          )}

          {activeNav === "delay-dna" && (
            <DelayDNAPanel
              dna={activeDelayDna}
              trains={trains}
              selectedTrainId={selectedTrainId}
              onSelectTrain={handleSelectTrain}
              history={history}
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
            />
          )}

          {activeNav === "what-if" && (
            <ArenaAndWhatIfPanel
              mode="what-if"
              simulation={simulation}
              form={form}
              setForm={setForm}
              onRunCustom={handleRunSimulation}
              onReset={handleRunFogDemo}
              loading={loadingSim}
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
            />
          )}
        </motion.div>
      </AnimatePresence>
    </CommandLayout>
  );
}
