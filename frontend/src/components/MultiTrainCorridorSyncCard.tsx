import React, { useEffect, useState } from "react";
import { ArrowRight, Pause, Play, RotateCcw, ShieldAlert, Train } from "lucide-react";
import type { MultiTrainOptimizeResponse } from "../types";
import { SectionCard } from "./ui/ControlPrimitives";

const CORRIDOR_CODES = ["VSKP", "DVD", "AKP", "YLM", "TUNI", "ANV", "SLO", "RJY"];

interface Props {
  schedule: MultiTrainOptimizeResponse;
  onClearSync?: () => void;
}

export default function MultiTrainCorridorSyncCard({ schedule, onClearSync }: Props) {
  const [viewMode, setViewMode] = useState<"optimized" | "original">("optimized");
  const [stationIdx, setStationIdx] = useState<number>(7);
  const [playing, setPlaying] = useState<boolean>(false);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setStationIdx((prev) => {
        if (prev >= CORRIDOR_CODES.length - 1) {
          setPlaying(false);
          return CORRIDOR_CODES.length - 1;
        }
        return prev + 1;
      });
    }, 950);
    return () => window.clearInterval(timer);
  }, [playing]);

  const activeStation = CORRIDOR_CODES[stationIdx];

  return (
    <SectionCard
      title={`Synchronized Multi-Train Corridor View (${schedule.trains_evaluated} Trains)`}
      subtitle={`SIMULATION DATA • Synced from Smart Scheduling • Policy: ${schedule.priority_policy} • Saved ${schedule.total_delay_saved_min}m delay & cleared ${schedule.conflicts_resolved_count} conflict(s)`}
      icon={<Train className="w-4 h-4 text-teal-600" />}
      accent="teal"
      actions={
        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex bg-[#F2F7FC] p-0.5 rounded-xl border border-[#D8E5F2] text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setViewMode("original")}
              className={`px-2.5 py-1 rounded-lg transition ${
                viewMode === "original" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              Original
            </button>
            <button
              type="button"
              onClick={() => setViewMode("optimized")}
              className={`px-2.5 py-1 rounded-lg transition ${
                viewMode === "optimized" ? "bg-teal-600 text-white shadow-sm" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              Optimized
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              if (stationIdx >= CORRIDOR_CODES.length - 1) setStationIdx(0);
              setPlaying((p) => !p);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-semibold transition"
          >
            {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {playing ? "Pause" : "Run Corridor"}
          </button>
          <button
            type="button"
            onClick={() => {
              setPlaying(false);
              setStationIdx(0);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-[#CFE0F0] text-slate-700 hover:bg-slate-50 text-[11px] font-semibold"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
          {onClearSync && (
            <button
              type="button"
              onClick={onClearSync}
              className="px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100 text-[11px] font-semibold"
            >
              Unlink
            </button>
          )}
        </div>
      }
    >
      {/* Corridor station scrubber */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1 flex-wrap">
          {CORRIDOR_CODES.map((code, idx) => (
            <button
              key={code}
              type="button"
              onClick={() => {
                setPlaying(false);
                setStationIdx(idx);
              }}
              className={`px-2.5 py-1 rounded-lg border font-semibold transition ${
                idx === stationIdx
                  ? "bg-sky-600 border-sky-600 text-white"
                  : idx < stationIdx
                    ? "bg-teal-50 border-teal-200 text-teal-800"
                    : "bg-[#F5F9FE] border-[#DCE8F4] text-slate-600 hover:bg-sky-50"
              }`}
            >
              {code}
            </button>
          ))}
        </div>
        <span className="inline-flex items-center gap-1 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-full font-semibold">
          <ShieldAlert className="w-3.5 h-3.5" />
          SIMULATION DATA • Viewing {viewMode.toUpperCase()} @ {activeStation}
        </span>
      </div>

      {/* Synchronized Train Grid showing station-wise arrival & delay */}
      <div className="overflow-x-auto max-h-[340px] rounded-xl border border-[#D8E5F2]">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="sticky top-0 bg-[#EDF5FC] border-b border-[#D8E5F2] text-slate-600 z-10">
            <tr>
              <th className="py-2 px-3 font-semibold">Train ID & Name</th>
              <th className="py-2 px-3 font-semibold">Type / Prio</th>
              <th className="py-2 px-3 font-semibold">Position</th>
              <th className="py-2 px-3 font-semibold">Arrival @ {activeStation}</th>
              <th className="py-2 px-3 font-semibold">Delay @ {activeStation}</th>
              <th className="py-2 px-3 font-semibold">Dest Delay (Orig → Opt)</th>
              <th className="py-2 px-3 font-semibold">Recovery @ {activeStation}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E4EEF7] bg-white tabular-nums">
            {schedule.trains.map((tr) => {
              const pt = tr.station_journey[stationIdx];
              const delayVal = viewMode === "optimized" ? pt.optimized_delay_min : pt.original_delay_min;
              const arrVal = viewMode === "optimized" ? pt.optimized_pred_arrival : pt.original_pred_arrival;
              const barPct = Math.min(100, Math.round((stationIdx / (CORRIDOR_CODES.length - 1)) * 100));
              const badgeColor =
                delayVal >= 20
                  ? "bg-rose-50 border-rose-200 text-rose-800"
                  : delayVal > 2
                    ? "bg-amber-50 border-amber-200 text-amber-800"
                    : "bg-teal-50 border-teal-200 text-teal-800";

              return (
                <tr key={tr.id} className="hover:bg-[#F5F9FE]">
                  <td className="py-2 px-3">
                    <div className="font-bold text-slate-900">
                      {tr.number} {tr.name}
                    </div>
                    <div className="text-[10px] text-slate-400 font-mono">{tr.id}</div>
                  </td>
                  <td className="py-2 px-3 text-slate-600">
                    {tr.type} <span className="font-bold text-slate-800">• P{tr.priority}</span>
                  </td>
                  <td className="py-2 px-3 w-[150px]">
                    <div className="text-[10px] text-slate-600 mb-1 flex justify-between">
                      <span>{activeStation}</span>
                      <span>{barPct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          viewMode === "optimized" ? "bg-teal-500" : "bg-sky-500"
                        }`}
                        style={{ width: `${Math.max(8, barPct)}%` }}
                      />
                    </div>
                  </td>
                  <td className="py-2 px-3 font-semibold text-sky-700">
                    {arrVal}
                    <span className="text-[10px] text-slate-400 font-normal"> (sched {pt.scheduled_arrival})</span>
                  </td>
                  <td className="py-2 px-3">
                    <span className={`inline-flex px-2 py-0.5 rounded-full border text-[11px] font-bold ${badgeColor}`}>
                      {delayVal.toFixed(1)}m
                    </span>
                  </td>
                  <td className="py-2 px-3 text-slate-700">
                    <span className="text-slate-500">{tr.original_dest_delay_min}m</span>
                    <ArrowRight className="w-3 h-3 inline mx-1 text-slate-400" />
                    <strong className={tr.delay_saved_min > 0 ? "text-teal-700" : "text-slate-900"}>
                      {tr.optimized_dest_delay_min}m
                    </strong>
                  </td>
                  <td className="py-2 px-3 text-teal-700 font-semibold">
                    {pt.recovery_amount_min > 0 ? `-${pt.recovery_amount_min}m` : "0.0m"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </SectionCard>
  );
}
