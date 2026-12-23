import React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowDownRight,
  ArrowUpRight,
  Dna,
  History,
  Minus,
  Train,
} from "lucide-react";
import type {
  DelayDNAFingerprint,
  DelayDNAHistoryRecord,
  SimulationHistoryRecord,
  TrainRecord,
} from "../types";
import { parseTrainRecord } from "../utils/trainHelpers";
import { SectionCard } from "./ui/ControlPrimitives";

interface Props {
  dna: DelayDNAFingerprint | null;
  trains: TrainRecord[];
  selectedTrainId: string;
  onSelectTrain?: (trainId: string) => void;
  history: SimulationHistoryRecord[];
  dnaHistory?: DelayDNAHistoryRecord[];
}

export default function DelayDNAPanel({
  dna,
  trains,
  selectedTrainId,
  onSelectTrain,
  history,
  dnaHistory = [],
}: Props) {
  if (!dna) return null;

  const parsedTrains = trains.map(parseTrainRecord);
  const selectedTrain =
    parsedTrains.find((t) => t.id === selectedTrainId) ||
    ({
      id: selectedTrainId,
      number: selectedTrainId === "17240_VSKP_RJY_PASS" ? "17240" : "12727",
      shortName:
        selectedTrainId === "17240_VSKP_RJY_PASS"
          ? "VSKP-RJY Passenger"
          : "Godavari Express",
    } as const);

  // Determine overall corridor delay direction strictly from signature data
  const deltas = dna.station_signature.map((s) => Number(s.delta));
  const netTrend = deltas.reduce((acc, d) => acc + d, 0);
  const firstDelay = Number(dna.station_signature[0]?.delay ?? 0);
  const lastDelay = Number(dna.station_signature[dna.station_signature.length - 1]?.delay ?? 0);
  const trendLabel =
    lastDelay - firstDelay > 1.0
      ? "Increasing"
      : lastDelay - firstDelay < -1.0
      ? "Decreasing"
      : netTrend > 1.5
      ? "Increasing"
      : netTrend < -1.5
      ? "Decreasing"
      : "Stable";

  // Honest history-derived weather frequency (only from actual SQLite records)
  const weatherCounts = history.reduce<Record<string, number>>((acc, rec) => {
    acc[rec.weather] = (acc[rec.weather] || 0) + 1;
    return acc;
  }, {});
  const topHistoryWeather = Object.entries(weatherCounts).sort((a, b) => b[1] - a[1])[0];

  return (
    <SectionCard
      title={`Delay DNA Fingerprint — ${dna.fingerprint_id}`}
      subtitle={`Corridor propagation signature for ${selectedTrain.number} ${selectedTrain.shortName} • Generated dynamically from backend simulation`}
      icon={<Dna className="w-4 h-4 text-sky-600" />}
      accent="cyan"
      actions={
        <div className="flex items-center gap-2 flex-wrap">
          {onSelectTrain && parsedTrains.length > 0 && (
            <div className="flex bg-[#EEF5FC] p-1 rounded-xl border border-[#D4E2F0] text-xs">
              {parsedTrains.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSelectTrain(t.id)}
                  className={`px-2.5 py-1 rounded-lg font-semibold transition ${
                    t.id === selectedTrainId
                      ? "bg-white text-sky-700 shadow-sm border border-sky-200"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {t.number}
                </button>
              ))}
            </div>
          )}
          <span className="px-3 py-1 rounded-full text-xs font-semibold bg-sky-50 text-sky-700 border border-sky-200 tabular-nums">
            Intensity: {dna.propagation_intensity_score} / 100
          </span>
        </div>
      }
    >
      {/* Top DNA Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
        <div className="bg-[#F4F9FE] border border-[#DCE8F4] rounded-xl p-3">
          <div className="text-[10px] text-slate-500 flex items-center gap-1">
            <Train className="w-3 h-3 text-sky-600" /> Selected Train
          </div>
          <div className="font-bold text-slate-900 mt-0.5 truncate">
            {selectedTrain.number} {selectedTrain.shortName}
          </div>
        </div>
        <div className="bg-[#F4F9FE] border border-[#DCE8F4] rounded-xl p-3">
          <div className="text-[10px] text-slate-500">Original Source</div>
          <div className="font-bold text-slate-900 mt-0.5">{dna.original_delay_source}</div>
        </div>
        <div className="bg-[#F4F9FE] border border-[#DCE8F4] rounded-xl p-3">
          <div className="text-[10px] text-slate-500">Total Accumulated Delay</div>
          <div className="font-bold text-amber-700 mt-0.5 tabular-nums">
            {dna.total_accumulated_delay_min} min
          </div>
        </div>
        <div className="bg-[#F4F9FE] border border-[#DCE8F4] rounded-xl p-3">
          <div className="text-[10px] text-slate-500">Corridor Delay Trend</div>
          <div
            className={`font-bold mt-0.5 inline-flex items-center gap-1 ${
              trendLabel === "Increasing"
                ? "text-rose-600"
                : trendLabel === "Decreasing"
                ? "text-teal-700"
                : "text-sky-700"
            }`}
          >
            {trendLabel === "Increasing" && <ArrowUpRight className="w-3.5 h-3.5" />}
            {trendLabel === "Decreasing" && <ArrowDownRight className="w-3.5 h-3.5" />}
            {trendLabel === "Stable" && <Minus className="w-3.5 h-3.5" />}
            {trendLabel}
          </div>
        </div>
        <div className="bg-[#F4F9FE] border border-[#DCE8F4] rounded-xl p-3">
          <div className="text-[10px] text-slate-500">Bottlenecks / Recovery</div>
          <div className="font-bold text-slate-800 mt-0.5 text-[11px]">
            <span className="text-rose-600">
              {dna.major_bottlenecks.length ? dna.major_bottlenecks.join(", ") : "None"}
            </span>
            {" / "}
            <span className="text-teal-700">
              {dna.recovery_stations.length ? dna.recovery_stations.join(", ") : "None"}
            </span>
          </div>
        </div>
      </div>

      {/* DNA Double-Helix Visual Graphic */}
      <div className="bg-gradient-to-br from-[#F4F9FE] to-white border border-[#DCE8F4] rounded-2xl p-4 overflow-x-auto">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="text-xs font-semibold text-slate-800">
            Station-Wise Delay DNA Helix (Top: Delay Magnitude • Bottom: Recovery Buffer Effect)
          </div>
          <div className="flex items-center gap-3 text-[10px] text-slate-600">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> Delay Increase
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-teal-500" /> Recovery Window
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-500" /> Stable
            </span>
          </div>
        </div>

        <div className="min-w-[680px] grid grid-cols-8 gap-3 py-2">
          {dna.station_signature.map((s) => {
            const delayVal = Number(s.delay);
            const deltaVal = Number(s.delta);
            const recVal = Number(s.recovery);
            const barH = Math.max(18, Math.min(82, delayVal * 2.4));
            const recH = Math.max(8, Math.min(48, recVal * 12));

            const nodeBg =
              deltaVal > 0.5
                ? "bg-rose-500 border-rose-600"
                : recVal >= 0.8
                ? "bg-teal-500 border-teal-600"
                : "bg-sky-500 border-sky-600";

            const strandBg =
              deltaVal > 0.5
                ? "bg-gradient-to-t from-rose-200 to-rose-500"
                : recVal >= 0.8
                ? "bg-gradient-to-t from-teal-200 to-teal-500"
                : "bg-gradient-to-t from-sky-200 to-sky-500";

            return (
              <div key={String(s.station)} className="flex flex-col items-center">
                <div className="text-[10px] font-bold text-slate-800 tabular-nums mb-1">
                  {delayVal}m
                </div>
                <div className="h-24 w-full flex flex-col items-center justify-end">
                  <div className={`w-3.5 h-3.5 rounded-full border-2 shadow-sm mb-0.5 ${nodeBg}`} />
                  <div className={`w-2 rounded-full ${strandBg}`} style={{ height: `${barH}%` }} />
                </div>
                <div className="w-full h-px bg-[#CFE0F0] my-1.5" />
                <div className="h-12 w-full flex flex-col items-center justify-start">
                  <div
                    className="w-2 rounded-full bg-gradient-to-b from-teal-400 to-cyan-200"
                    style={{ height: `${recH}%` }}
                  />
                  <div className="w-2.5 h-2.5 rounded-full bg-cyan-500/80 border border-cyan-600 mt-0.5" />
                </div>
                <span className="text-[11px] font-bold text-slate-900 mt-1">{s.station}</span>
                <span
                  className={`text-[10px] font-semibold tabular-nums ${
                    deltaVal > 0 ? "text-rose-600" : deltaVal < 0 ? "text-teal-700" : "text-slate-500"
                  }`}
                >
                  {deltaVal > 0 ? `+${deltaVal}m` : `${deltaVal}m`}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Station-Wise Net Change Chart + Simulation History Pattern */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 h-52 bg-[#F8FBFF] border border-[#DCE8F4] rounded-2xl p-3">
          <div className="text-[11px] font-semibold text-slate-600 mb-1">
            Station-Wise Net Delay Change (Minutes)
          </div>
          <ResponsiveContainer width="100%" height="88%">
            <BarChart data={dna.station_signature}>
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
              <Bar dataKey="delta" name="Net Change (m)" radius={[6, 6, 0, 0]}>
                {dna.station_signature.map((entry, idx) => (
                  <Cell key={idx} fill={Number(entry.delta) > 0 ? "#0284c7" : "#0d9488"} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="lg:col-span-4 bg-[#F8FBFF] border border-[#DCE8F4] rounded-2xl p-4 space-y-2.5 text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-slate-800">
            <History className="w-4 h-4 text-sky-600" />
            Simulation History Pattern Insights
          </div>
          {history.length === 0 ? (
            <p className="text-[11px] text-slate-500 leading-relaxed">
              No historical simulation records found in SQLite yet. Run simulations to build real recurring pattern
              insights.
            </p>
          ) : (
            <div className="space-y-2">
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Based on <strong className="text-slate-900">{history.length}</strong> stored simulation run(s) in
                SQLite:
              </p>
              {topHistoryWeather && (
                <div className="p-2.5 rounded-xl bg-white border border-[#DCE8F4] flex items-center justify-between">
                  <span className="text-slate-600">Most simulated weather</span>
                  <strong className="text-sky-700">
                    {topHistoryWeather[0]} ({topHistoryWeather[1]} runs)
                  </strong>
                </div>
              )}
              <div className="space-y-1 max-h-24 overflow-y-auto pr-1">
                {(dnaHistory.length > 0 ? dnaHistory.slice(0, 3) : []).map((d) => (
                  <div
                    key={d.id}
                    className="p-2 rounded-lg bg-white border border-[#E2ECF6] flex justify-between gap-2 text-[10px]"
                  >
                    <span className="font-semibold text-sky-700 truncate">{d.fingerprint_id}</span>
                    <span className="text-slate-500 shrink-0 tabular-nums">
                      {d.weather_category} • {d.propagation_intensity_score}/100
                    </span>
                  </div>
                ))}
                {dnaHistory.length === 0 &&
                  history.slice(0, 3).map((rec) => (
                    <div
                      key={rec.id}
                      className="p-2 rounded-lg bg-white border border-[#E2ECF6] flex justify-between gap-2 text-[10px]"
                    >
                      <span className="font-medium text-slate-800 truncate">{rec.scenario_name}</span>
                      <span className="text-slate-500 shrink-0 tabular-nums">
                        {rec.weather} • +{rec.train1_delay_min}m
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </SectionCard>
  );
}
