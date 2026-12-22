import React, { useState } from "react";
import { AlertTriangle, ArrowRight, Route, TrendingDown, TrendingUp } from "lucide-react";

export default function CorridorMap({ simulation }) {
  const [selectedTrain, setSelectedTrain] = useState("train1");

  if (!simulation) return null;

  const points =
    selectedTrain === "train1"
      ? simulation.train1_propagation
      : simulation.train2_propagation;

  const trainLabel =
    selectedTrain === "train1" ? simulation.train1_name : simulation.train2_name;

  return (
    <section className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Route className="w-5 h-5 text-cyan-400" />
          <div>
            <h2 className="text-base font-semibold text-white">
              2. Multi-Station Delay Propagation &amp; Recovery Prediction
            </h2>
            <p className="text-xs text-slate-400">
              {simulation.scenario_summary}
            </p>
          </div>
        </div>

        <div className="flex bg-slate-950 p-1 rounded-lg border border-slate-800 text-xs">
          <button
            onClick={() => setSelectedTrain("train1")}
            className={`px-3 py-1.5 rounded-md font-medium transition ${
              selectedTrain === "train1"
                ? "bg-cyan-600 text-white"
                : "text-slate-400 hover:text-white"
            }`}
          >
            12727 Godavari Exp
          </button>
          <button
            onClick={() => setSelectedTrain("train2")}
            className={`px-3 py-1.5 rounded-md font-medium transition ${
              selectedTrain === "train2"
                ? "bg-cyan-600 text-white"
                : "text-slate-400 hover:text-white"
            }`}
          >
            17240 Passenger
          </button>
        </div>
      </div>

      {/* Visual 8-station corridor rail line */}
      <div className="overflow-x-auto pb-2">
        <div className="min-w-[760px] flex items-center justify-between gap-1 px-2 py-3 bg-slate-950 rounded-xl border border-slate-800">
          {points.map((pt, idx) => {
            const badgeColor =
              pt.expected_delay_min >= 20
                ? "border-rose-500/60 bg-rose-500/15 text-rose-300"
                : pt.expected_delay_min >= 8
                ? "border-amber-500/60 bg-amber-500/15 text-amber-300"
                : "border-emerald-500/60 bg-emerald-500/15 text-emerald-300";

            return (
              <React.Fragment key={pt.station_code}>
                <div className="flex flex-col items-center text-center min-w-[78px]">
                  <span className="text-[10px] text-slate-500">{pt.distance_km} km</span>
                  <div className={`mt-1 px-2.5 py-1 rounded-lg border text-xs font-bold ${badgeColor}`}>
                    {pt.station_code}
                  </div>
                  <span className="text-[11px] font-medium text-white mt-1">
                    +{pt.expected_delay_min}m
                  </span>
                  <span className="text-[10px] text-slate-400">
                    ETA {pt.predicted_arrival}
                  </span>
                </div>
                {idx < points.length - 1 && (
                  <ArrowRight className="w-4 h-4 text-slate-600 shrink-0" />
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* Station-wise table showing scheduled vs predicted arrival & delay recovery */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-800 text-slate-400">
              <th className="py-2 px-3">Station ({trainLabel})</th>
              <th className="py-2 px-3">Sched. Arrival</th>
              <th className="py-2 px-3">Predicted Arrival</th>
              <th className="py-2 px-3">Halt / Slack</th>
              <th className="py-2 px-3">Expected Delay</th>
              <th className="py-2 px-3">Recovery / Change</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {points.map((pt) => (
              <tr key={pt.station_code} className="hover:bg-slate-800/30">
                <td className="py-2.5 px-3 font-medium text-white">
                  {pt.station_name} <span className="text-slate-500">({pt.station_code})</span>
                </td>
                <td className="py-2.5 px-3 text-slate-300">{pt.scheduled_arrival}</td>
                <td className="py-2.5 px-3 font-semibold text-cyan-300">{pt.predicted_arrival}</td>
                <td className="py-2.5 px-3 text-slate-400">
                  {pt.scheduled_halt_min}m halt / {pt.available_recovery_slack_min}m slack
                </td>
                <td className="py-2.5 px-3 font-bold text-white">
                  {pt.expected_delay_min} min
                </td>
                <td className="py-2.5 px-3">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium ${
                      pt.recovery_status === "Recovered"
                        ? "bg-emerald-500/15 text-emerald-300"
                        : pt.recovery_status === "Worsened"
                        ? "bg-rose-500/15 text-rose-300"
                        : "bg-slate-800 text-slate-300"
                    }`}
                  >
                    {pt.recovery_status === "Recovered" && <TrendingDown className="w-3 h-3" />}
                    {pt.recovery_status === "Worsened" && <TrendingUp className="w-3 h-3" />}
                    {pt.recovery_status} ({pt.delay_delta_min > 0 ? `+${pt.delay_delta_min}` : pt.delay_delta_min}m)
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Simulated Conflict Detection Alerts */}
      <div className="space-y-2">
        <h3 className="text-xs font-semibold text-slate-300">
          Simulated Corridor Conflict Detection (Min Safe Headway: 10 min)
        </h3>
        {simulation.conflicts_detected.length === 0 ? (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
            No headway conflicts detected between the 2 simulated trains under current parameters.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {simulation.conflicts_detected.map((c, idx) => (
              <div
                key={idx}
                className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-start gap-2.5"
              >
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <div className="text-xs">
                  <div className="font-semibold text-rose-200">
                    {c.severity} Conflict at {c.station_name} ({c.station_code})
                  </div>
                  <p className="text-rose-300/90 mt-0.5">{c.description}</p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Exp ETA: {c.train1_arrival} • Pass ETA: {c.train2_arrival} • Gap: {c.headway_gap_min}m
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
