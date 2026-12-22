import React from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import { CheckCircle2, GitCompare, Users } from "lucide-react";

export default function RecoveryTwin({ simulation }) {
  if (!simulation) return null;

  const chartData = simulation.recovery_strategies.map((s) => ({
    name: s.strategy_name.replace("Strategy ", ""),
    "Godavari Exp (m)": s.train1_final_delay_min,
    "Passenger (m)": s.train2_final_delay_min,
  }));

  return (
    <section className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-5">
      <div className="flex items-center gap-2.5">
        <GitCompare className="w-5 h-5 text-cyan-400" />
        <div>
          <h2 className="text-base font-semibold text-white">
            3. Recovery Twin (3-Strategy Comparison) &amp; Passenger Impact
          </h2>
          <p className="text-xs text-slate-400">
            Compares Baseline FCFS vs Express Priority vs Dynamic Hold &amp; Speed-Up on the same simulated ripple
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-slate-950 border border-slate-800 rounded-xl p-4">
          <h3 className="text-xs font-semibold text-slate-300 mb-3">
            Final Delay at Rajahmundry (RJY) by Strategy (min)
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <XAxis dataKey="name" stroke="#94a3b8" fontSize={10} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip
                  contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155", fontSize: "12px" }}
                />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Bar dataKey="Godavari Exp (m)" fill="#06b6d4" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Passenger (m)" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-7 grid grid-cols-1 gap-3">
          {simulation.recovery_strategies.map((s) => (
            <div
              key={s.strategy_id}
              className={`p-4 rounded-xl border transition ${
                s.recommended
                  ? "bg-emerald-950/25 border-emerald-500/50"
                  : "bg-slate-950 border-slate-800"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-white">{s.strategy_name}</h3>
                  {s.recommended && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                      <CheckCircle2 className="w-3 h-3" /> Recommended
                    </span>
                  )}
                </div>
                <span className="text-xs font-semibold text-cyan-300">
                  Saved: {s.delay_saved_vs_baseline_min} min
                </span>
              </div>

              <p className="text-xs text-slate-400 mt-1">{s.description}</p>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3 text-xs">
                <div className="bg-slate-900/90 rounded-lg p-2">
                  <span className="text-[10px] text-slate-400 block">Exp / Pass Delay</span>
                  <strong className="text-white">
                    {s.train1_final_delay_min}m / {s.train2_final_delay_min}m
                  </strong>
                </div>
                <div className="bg-slate-900/90 rounded-lg p-2">
                  <span className="text-[10px] text-slate-400 block">Passenger-Min</span>
                  <strong className="text-amber-300">
                    {s.total_passenger_minutes_delayed.toLocaleString()}
                  </strong>
                </div>
                <div className="bg-slate-900/90 rounded-lg p-2">
                  <span className="text-[10px] text-slate-400 block flex items-center gap-1">
                    <Users className="w-3 h-3" /> Affected Riders
                  </span>
                  <strong className="text-white">{s.affected_passengers.toLocaleString()}</strong>
                </div>
                <div className="bg-slate-900/90 rounded-lg p-2">
                  <span className="text-[10px] text-slate-400 block">RJY Conn. Risk</span>
                  <strong
                    className={
                      s.connection_risk === "High"
                        ? "text-rose-400"
                        : s.connection_risk === "Medium"
                        ? "text-amber-300"
                        : "text-emerald-300"
                    }
                  >
                    {s.connection_risk}
                  </strong>
                </div>
              </div>

              <ul className="mt-2.5 space-y-1 text-[11px] text-slate-300 list-disc list-inside">
                {s.action_steps.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
