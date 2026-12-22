import React, { useEffect, useState } from "react";
import Header from "./components/Header";
import DelayPredictor from "./components/DelayPredictor";
import CorridorMap from "./components/CorridorMap";
import RecoveryTwin from "./components/RecoveryTwin";
import EmergencyPanel from "./components/EmergencyPanel";
import { api } from "./api/client";

export default function App() {
  const [backendOnline, setBackendOnline] = useState(false);
  const [prediction, setPrediction] = useState(null);
  const [simulation, setSimulation] = useState(null);
  const [incidents, setIncidents] = useState([]);
  const [loadingPredict, setLoadingPredict] = useState(false);
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    async function init() {
      try {
        await api.health();
        setBackendOnline(true);
        const [predRes, simRes, incRes] = await Promise.all([
          api.predictDelay({
            train_id: "12727_GODAVARI_EXP",
            current_station_code: "DVD",
            previous_delay_min: 25,
            weather: "Fog",
            time_of_day: "Morning",
            day_of_week: "Weekday",
            halt_duration_min: 2,
            scheduled_travel_time_min: 18,
          }),
          api.runFogRippleDemo(),
          api.listIncidents(),
        ]);
        setPrediction(predRes);
        setSimulation(simRes);
        setIncidents(incRes);
      } catch (err) {
        setBackendOnline(false);
        setError(
          "Backend API not reachable at http://127.0.0.1:8000. Start FastAPI with uvicorn to run live predictions."
        );
      }
    }
    init();
  }, []);

  const handlePredict = async (payload) => {
    setLoadingPredict(true);
    setError("");
    try {
      const res = await api.predictDelay(payload);
      setPrediction(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingPredict(false);
    }
  };

  const handleRunFogDemo = async () => {
    setLoadingDemo(true);
    setError("");
    try {
      const [predRes, simRes] = await Promise.all([
        api.predictDelay({
          train_id: "12727_GODAVARI_EXP",
          current_station_code: "DVD",
          previous_delay_min: 25,
          weather: "Fog",
          time_of_day: "Morning",
          day_of_week: "Weekday",
          halt_duration_min: 2,
          scheduled_travel_time_min: 18,
        }),
        api.runFogRippleDemo(),
      ]);
      setPrediction(predRes);
      setSimulation(simRes);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingDemo(false);
    }
  };

  const handleCreateIncident = async (payload) => {
    try {
      await api.createIncident(payload);
      const list = await api.listIncidents();
      setIncidents(list);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleResolveIncident = async (id) => {
    try {
      await api.resolveIncident(id);
      const list = await api.listIncidents();
      setIncidents(list);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Header
        backendOnline={backendOnline}
        onRunFogDemo={handleRunFogDemo}
        loadingDemo={loadingDemo}
      />

      <main className="max-w-7xl mx-auto px-4 py-6 space-y-6">
        {error && (
          <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/40 text-xs text-amber-200">
            {error}
          </div>
        )}

        <DelayPredictor
          onPredict={handlePredict}
          prediction={prediction}
          loading={loadingPredict}
          disabled={!backendOnline}
        />

        <CorridorMap simulation={simulation} />

        <RecoveryTwin simulation={simulation} />

        <EmergencyPanel
          incidents={incidents}
          onCreateIncident={handleCreateIncident}
          onResolveIncident={handleResolveIncident}
          disabled={!backendOnline}
        />
      </main>
    </div>
  );
}
