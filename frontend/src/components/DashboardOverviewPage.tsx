import React, { useState } from "react";
import {
  Activity,
  ArrowRight,
  Brain,
  CalendarClock,
  Clock,
  CloudRain,
  Dna,
  GitCompare,
  Radio,
  Route,
  Search,
  Sliders,
  Sparkles,
  Train,
  TrendingUp,
  Users,
} from "lucide-react";
import type { DashboardSummary, NavSection, StationJourneyPoint, TrainRecord } from "../types";
import { parseTrainRecord, type TrainPositionSnapshot } from "../utils/trainHelpers";
import TrainSearchAndOverviewPanel from "./TrainSearchAndOverviewPanel";
import { SectionCard, StatusBadge } from "./ui/ControlPrimitives";

interface Props {
  kpis: {
    totalTrains: string;
    totalTrainsSub: string;
    activeTrains: string;
    activeTrainsSub: string;
    currentDelay: string;
    currentDelaySub: string;
    predictedDelay: string;
    predictedDelaySub: string;
  };
  trains: TrainRecord[];
  selectedTrainId: string;
  onSelectTrain: (trainId: string) => void;
  snapshot: TrainPositionSnapshot | null;
  journey: StationJourneyPoint[];
  scenarioName: string;
  weatherLabel: string;
  onNavigate: (nav: NavSection) => void;
  summary?: DashboardSummary | null;
  startStationCode?: string;
  initialDelayMin?: number;
  rainfallMm?: number;
  fogSeverity?: number;
  externalStepIndex?: number | null;
  onPositionChange?: (stepIndex: number, segmentProgress: number) => void;
}

const FEATURE_CARDS: Array<{
  nav: NavSection;
  title: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: string;
}> = [
  {
    nav: "digital-twin",
    title: "Railway Digital Twin",
    desc: "Interactive corridor schematic with animated train position & ETAs",
    icon: Train,
    tone: "text-sky-600 bg-sky-50 border-sky-200",
  },
  {
    nav: "ai-analysis",
    title: "AI Delay Analysis",
    desc: "Selected train delay severity, reasons & ML prediction chart",
    icon: Brain,
    tone: "text-blue-600 bg-blue-50 border-blue-200",
  },
  {
    nav: "explainable-ai",
    title: "Explainable AI",
    desc: "Sensitivity, uncertainty band & ML vs deterministic baseline",
    icon: Sparkles,
    tone: "text-indigo-600 bg-indigo-50 border-indigo-200",
  },
  {
    nav: "delay-dna",
    title: "Delay DNA",
    desc: "Fingerprint helix visual, corridor trend & history patterns",
    icon: Dna,
    tone: "text-teal-600 bg-teal-50 border-teal-200",
  },
  {
    nav: "multi-station",
    title: "Multi-Station Prediction",
    desc: "Station-by-station delay table & propagation timeline",
    icon: Route,
    tone: "text-cyan-600 bg-cyan-50 border-cyan-200",
  },
  {
    nav: "recovery-prediction",
    title: "Recovery Prediction",
    desc: "Runtime slack and recovery opportunity intelligence",
    icon: Activity,
    tone: "text-emerald-600 bg-emerald-50 border-emerald-200",
  },
  {
    nav: "smart-scheduling",
    title: "Smart Scheduling",
    desc: "Original vs optimized timetable, priority & conflict resolution",
    icon: CalendarClock,
    tone: "text-teal-700 bg-teal-50 border-teal-200",
  },
  {
    nav: "what-if",
    title: "What-If Simulator",
    desc: "Counterfactual presets for rain, fog, delay & buffer changes",
    icon: Sliders,
    tone: "text-sky-600 bg-sky-50 border-sky-200",
  },
  {
    nav: "recovery-arena",
    title: "Recovery Decision Arena",
    desc: "Compare 5 simulation strategies with configurable weights",
    icon: GitCompare,
    tone: "text-blue-600 bg-blue-50 border-blue-200",
  },
  {
    nav: "passenger-impact",
    title: "Passenger Impact",
    desc: "Passenger-minutes lost, fairness score & connecting train impact",
    icon: Users,
    tone: "text-teal-600 bg-teal-50 border-teal-200",
  },
];

export default function DashboardOverviewPage({
  kpis,
  trains,
  selectedTrainId,
  onSelectTrain,
  snapshot,
  journey,
  scenarioName,
  weatherLabel,
  onNavigate,
  summary = null,
  startStationCode = "DVD",
  initialDelayMin = 25,
  rainfallMm = 5,
  fogSeverity = 0.85,
  externalStepIndex = null,
  onPositionChange,
}: Props) {
  const [quickQuery, setQuickQuery] = useState("");
  const parsedTrains = trains.map(parseTrainRecord);
  const selectedTrain =
    parsedTrains.find((t) => t.id === selectedTrainId) || parsedTrains[0] || null;

  const handleQuickJump = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickQuery.trim().toLowerCase();
    if (q) {
      const match = parsedTrains.find(
        (t) =>
          t.number.toLowerCase().includes(q) ||
          t.shortName.toLowerCase().includes(q) ||
          t.displayName.toLowerCase().includes(q)
      );
      if (match) onSelectTrain(match.id);
    }
    onNavigate("train-search");
  };

  return (
    <div className="space-y-5">
      {/* 4 Primary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-gradient-to-br from-white to-[#F2F8FF] border border-[#D8E5F2] rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Trains</span>
            <div className="p-2 rounded-xl bg-sky-50 border border-sky-100">
              <Train className="w-4 h-4 text-sky-600" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1.5 tabular-nums">{kpis.totalTrains}</div>
          <div className="text-[11px] text-slate-500 mt-0.5 truncate">{kpis.totalTrainsSub}</div>
        </div>

        <div className="bg-gradient-to-br from-white to-[#EFFAF9] border border-[#CDE8E5] rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Active Trains</span>
            <div className="p-2 rounded-xl bg-teal-50 border border-teal-100">
              <Activity className="w-4 h-4 text-teal-600" />
            </div>
          </div>
          <div className="text-2xl font-bold text-teal-700 mt-1.5 tabular-nums">{kpis.activeTrains}</div>
          <div className="text-[11px] text-slate-500 mt-0.5 truncate">{kpis.activeTrainsSub}</div>
        </div>

        <div className="bg-gradient-to-br from-white to-[#FFF9F0] border border-[#F2E0C4] rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Current Delay</span>
            <div className="p-2 rounded-xl bg-amber-50 border border-amber-100">
              <Clock className="w-4 h-4 text-amber-600" />
            </div>
          </div>
          <div className="text-2xl font-bold text-amber-700 mt-1.5 tabular-nums">{kpis.currentDelay}</div>
          <div className="text-[11px] text-slate-500 mt-0.5 truncate">{kpis.currentDelaySub}</div>
        </div>

        <div className="bg-gradient-to-br from-white to-[#F2F6FF] border border-[#D4E0F7] rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Predicted Delay</span>
            <div className="p-2 rounded-xl bg-blue-50 border border-blue-100">
              <TrendingUp className="w-4 h-4 text-blue-600" />
            </div>
          </div>
          <div className="text-2xl font-bold text-blue-700 mt-1.5 tabular-nums">{kpis.predictedDelay}</div>
          <div className="text-[11px] text-slate-500 mt-0.5 truncate">{kpis.predictedDelaySub}</div>
        </div>
      </div>

      {/* Prominent Train Search & Interactive Leaflet Route Tracking */}
      <TrainSearchAndOverviewPanel
        trains={trains}
        selectedTrainId={selectedTrainId}
        onSelectTrain={onSelectTrain}
        snapshot={snapshot}
        weatherLabel={weatherLabel}
        startStationCode={startStationCode}
        initialDelayMin={initialDelayMin}
        rainfallMm={rainfallMm}
        fogSeverity={fogSeverity}
        onNavigateToDigitalTwin={() => onNavigate("digital-twin")}
        onNavigateToAnalysis={() => onNavigate("ai-analysis")}
        showHistory={false}
        mapHeightClassName="h-[320px]"
        externalStepIndex={externalStepIndex}
        onPositionChange={onPositionChange}
      />

      {/* Simulation Status + Quick Train Search Shortcut */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7">
          <SectionCard
            title="Railway Network Overview"
            subtitle="Visakhapatnam (VSKP) → Rajahmundry (RJY) • 8-station simulated corridor (201 km)"
            icon={<Route className="w-4 h-4 text-teal-600" />}
            accent="teal"
            actions={
              <button
                type="button"
                onClick={() => onNavigate("digital-twin")}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 hover:text-sky-800"
              >
                Open Digital Twin <ArrowRight className="w-3.5 h-3.5" />
              </button>
            }
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                  <Radio className="w-3 h-3 text-amber-600 animate-pulse" />
                  SIMULATION MODE — NOT LIVE RAILWAY DATA
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-600">
                  <CloudRain className="w-3.5 h-3.5 text-sky-600" /> {weatherLabel}
                </span>
              </div>
              {snapshot && <StatusBadge status={snapshot.status} />}
            </div>

            {/* Compact Corridor Mini-Map */}
            <div className="overflow-x-auto pb-1">
              <div className="min-w-[560px] flex items-center justify-between bg-[#F3F8FD] border border-[#D4E3F2] rounded-xl px-4 py-4">
                {journey.map((pt, idx) => {
                  const dotColor =
                    pt.predicted_delay_min >= 20
                      ? "bg-rose-500"
                      : pt.predicted_delay_min > 2
                      ? "bg-amber-500"
                      : "bg-teal-500";
                  const isCurrent = snapshot?.currentStation.station_code === pt.station_code;
                  return (
                    <React.Fragment key={pt.station_code}>
                      <div className="flex flex-col items-center gap-1">
                        <span
                          className={`w-3 h-3 rounded-full ${dotColor} ${
                            isCurrent ? "ring-4 ring-sky-200" : ""
                          }`}
                        />
                        <span className="text-[10px] font-bold text-slate-800">{pt.station_code}</span>
                        <span className="text-[9px] font-semibold text-slate-500 tabular-nums">
                          +{pt.predicted_delay_min}m
                        </span>
                      </div>
                      {idx < journey.length - 1 && (
                        <div className="flex-1 h-1 mx-1 rounded-full rail-flow-line" />
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 pt-1">
              <span>
                Active Scenario: <strong className="text-slate-900">{scenarioName}</strong>
              </span>
              {selectedTrain && snapshot && (
                <span>
                  Tracking <strong className="text-sky-700">{selectedTrain.displayName}</strong> at{" "}
                  <strong>{snapshot.currentStation.station_code}</strong> →{" "}
                  <strong>{snapshot.nextStation?.station_code ?? "RJY"}</strong>
                </span>
              )}
            </div>
          </SectionCard>
        </div>

        <div className="lg:col-span-5">
          <SectionCard
            title="Train Tracking Shortcut"
            subtitle="Jump straight to Train Search & Tracking with a train number or name"
            icon={<Search className="w-4 h-4 text-sky-600" />}
            accent="cyan"
          >
            <form onSubmit={handleQuickJump} className="space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={quickQuery}
                  onChange={(e) => setQuickQuery(e.target.value)}
                  placeholder="Enter train number (12727, 17240) or name..."
                  className="w-full bg-[#F5F9FE] border border-[#CFE0F0] focus:border-sky-500 rounded-xl pl-9 pr-3 py-2.5 text-xs text-slate-900 placeholder-slate-400 outline-none"
                />
              </div>
              <button
                type="submit"
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 text-white shadow-sm transition"
              >
                Open Train Search &amp; Tracking
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </form>

            <div className="space-y-1.5 pt-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Available Corridor Services
              </div>
              <div className="flex flex-wrap gap-2">
                {parsedTrains.map((t) => {
                  const active = t.id === selectedTrainId;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onSelectTrain(t.id)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold border transition ${
                        active
                          ? "bg-sky-50 text-sky-800 border-sky-300"
                          : "bg-[#F5F9FE] text-slate-600 border-[#DCE8F4] hover:border-sky-300"
                      }`}
                    >
                      {t.number} • {t.shortName}
                    </button>
                  );
                })}
              </div>
            </div>
          </SectionCard>
        </div>
      </div>

      {/* Live Backend & Database Summary Strip */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 text-[11px]">
          <div className="bg-white/90 border border-[#D8E5F2] rounded-xl px-3 py-2.5">
            <div className="text-[10px] text-slate-500">Database</div>
            <div className="font-bold text-slate-900 uppercase">
              {summary.database.dialect} ({summary.database.tables_count} tables)
            </div>
          </div>
          <div className="bg-white/90 border border-[#D8E5F2] rounded-xl px-3 py-2.5">
            <div className="text-[10px] text-slate-500">Stations</div>
            <div className="font-bold text-slate-900 tabular-nums">{summary.counts.stations}</div>
          </div>
          <div className="bg-white/90 border border-[#D8E5F2] rounded-xl px-3 py-2.5">
            <div className="text-[10px] text-slate-500">Simulations</div>
            <div className="font-bold text-sky-700 tabular-nums">{summary.counts.simulations}</div>
          </div>
          <div className="bg-white/90 border border-[#D8E5F2] rounded-xl px-3 py-2.5">
            <div className="text-[10px] text-slate-500">ML Predictions</div>
            <div className="font-bold text-indigo-700 tabular-nums">{summary.counts.predictions}</div>
          </div>
          <div className="bg-white/90 border border-[#D8E5F2] rounded-xl px-3 py-2.5">
            <div className="text-[10px] text-slate-500">Model R² (Synthetic)</div>
            <div className="font-bold text-teal-700 tabular-nums">{summary.model_metrics.r2_score}</div>
          </div>
          <div className="bg-white/90 border border-[#D8E5F2] rounded-xl px-3 py-2.5">
            <div className="text-[10px] text-slate-500">Model MAE</div>
            <div className="font-bold text-slate-900 tabular-nums">{summary.model_metrics.mae_min} min</div>
          </div>
        </div>
      )}

      {/* Compact System Feature Cards */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-800">Command Modules</h2>
          <span className="text-[11px] text-slate-500">
            Select any module to open its dedicated page
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {FEATURE_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.nav}
                type="button"
                onClick={() => onNavigate(card.nav)}
                className="group text-left p-4 rounded-2xl bg-white/92 border border-[#D8E5F2] hover:border-sky-300 shadow-sm hover:shadow-md transition flex items-start gap-3"
              >
                <div className={`p-2 rounded-xl border shrink-0 ${card.tone}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-slate-900 group-hover:text-sky-700 flex items-center justify-between gap-1">
                    <span className="truncate">{card.title}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-sky-600 transition shrink-0" />
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">{card.desc}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
