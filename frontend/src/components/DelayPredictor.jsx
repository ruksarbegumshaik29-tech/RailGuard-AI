import React, { useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import { Brain, Gauge, Sparkles } from "lucide-react";

const STATIONS = ["VSKP", "DVD", "AKP", "YLM", "TUNI", "ANV", "SLO", "RJY"];

export default function DelayPredictor({ onPredict, prediction, loading, disabled }) {
  const [form, setForm] = useState({
    train_id: "12727_GODAVARI_EXP",
    current_station_code: "DVD",
    previous_delay_min: 25,
    weather: "Fog",
    time_of_day: "Morning",
    day_of_week: "Weekday",
    halt_duration_min: 2,
    scheduled_travel_time_min: 18,
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    onPredict({
      ...form,
      previous_delay_min: Number(form.previous_delay_min),
      halt_duration_min: Number(form.halt_duration_min),
      scheduled_travel_time_min: Number(form.scheduled_travel_time_min),
    });
  };

  const chartData = prediction
    ? Object.entries(prediction.model_metrics.feature_importances).map(([name, value]) => ({
        name: name.replace("Scheduled ", "").replace("Previous Station ", "Prev "),
        importance: value,
      }))
    : [];

  return (
    <section className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Brain className="w-5 h-5 text-cyan-400" />
          <div>
            <h2 className="text-base font-semibold text-white">
              1. Explainable AI-Based Delay Analysis
            </h2>
            <p className="text-xs text-slate-400">
              RandomForestRegressor predicts next-station delay &amp; explains every contributing factor
            </p>
          </div>
        </div>
        {prediction && (
          <div className="flex items-center gap-2 text-xs">
            <span className="px-2.5 py-1 rounded-md bg-slate-800 text-slate-300">
              MAE: <strong className="text-cyan-300">{prediction.model_metrics.mae_min}m</strong>
            </span>
            <span className="px-2.5 py-1 rounded-md bg-slate-800 text-slate-300">
              RMSE: <strong className="text-cyan-300">{prediction.model_metrics.rmse_min}m</strong>
            </span>
            <span className="px-2.5 py-1 rounded-md bg-slate-800 text-slate-300">
              R²: <strong className="text-emerald-300">{prediction.model_metrics.r2_score}</strong>
            </span>
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div>
          <label className="block text-[11px] text-slate-400 mb-1">Train (Simulated)</label>
          <select
            value={form.train_id}
            onChange={(e) => setForm({ ...form, train_id: e.target.value })}
            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
          >
            <option value="12727_GODAVARI_EXP">12727 Godavari Exp</option>
            <option value="17240_VSKP_RJY_PASS">17240 VSKP-RJY Pass</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] text-slate-400 mb-1">Current Station</label>
          <select
            value={form.current_station_code}
            onChange={(e) => setForm({ ...form, current_station_code: e.target.value })}
            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
          >
            {STATIONS.slice(0, -1).map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] text-slate-400 mb-1">Prev Delay (min)</label>
          <input
            type="number"
            min="0"
            max="180"
            value={form.previous_delay_min}
            onChange={(e) => setForm({ ...form, previous_delay_min: e.target.value })}
            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
          />
        </div>

        <div>
          <label className="block text-[11px] text-slate-400 mb-1">Weather</label>
          <select
            value={form.weather}
            onChange={(e) => setForm({ ...form, weather: e.target.value })}
            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
          >
            <option value="Clear">Clear</option>
            <option value="Rain">Rain</option>
            <option value="Fog">Fog</option>
            <option value="Storm">Storm</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] text-slate-400 mb-1">Time of Day</label>
          <select
            value={form.time_of_day}
            onChange={(e) => setForm({ ...form, time_of_day: e.target.value })}
            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
          >
            <option value="Morning">Morning</option>
            <option value="Afternoon">Afternoon</option>
            <option value="Evening">Evening</option>
            <option value="Night">Night</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] text-slate-400 mb-1">Day of Week</label>
          <select
            value={form.day_of_week}
            onChange={(e) => setForm({ ...form, day_of_week: e.target.value })}
            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
          >
            <option value="Weekday">Weekday</option>
            <option value="Weekend">Weekend</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] text-slate-400 mb-1">Halt Duration (min)</label>
          <input
            type="number"
            min="1"
            max="30"
            value={form.halt_duration_min}
            onChange={(e) => setForm({ ...form, halt_duration_min: e.target.value })}
            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
          />
        </div>

        <div>
          <label className="block text-[11px] text-slate-400 mb-1">Sched. Travel (min)</label>
          <input
            type="number"
            min="5"
            max="90"
            value={form.scheduled_travel_time_min}
            onChange={(e) => setForm({ ...form, scheduled_travel_time_min: e.target.value })}
            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
          />
        </div>

        <div className="col-span-2 sm:col-span-4 flex justify-end">
          <button
            type="submit"
            disabled={disabled || loading}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white transition"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {loading ? "Predicting..." : "Predict Next-Station Delay"}
          </button>
        </div>
      </form>

      {prediction && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2 border-t border-slate-800">
          <div className="lg:col-span-5 space-y-3">
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400">Predicted Next-Station Delay</span>
                <Gauge className="w-4 h-4 text-cyan-400" />
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-3xl font-bold text-white">
                  {prediction.predicted_next_station_delay_min} min
                </span>
                <span
                  className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                    prediction.delay_change_min > 0
                      ? "bg-rose-500/15 text-rose-300"
                      : "bg-emerald-500/15 text-emerald-300"
                  }`}
                >
                  {prediction.delay_change_min > 0
                    ? `+${prediction.delay_change_min}m increase`
                    : `${prediction.delay_change_min}m recovery`}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Tree ensemble range (15th–85th pct): {prediction.confidence_band_min[0]}m –{" "}
                {prediction.confidence_band_min[1]}m
              </p>
              <p className="text-xs text-slate-300 mt-3 leading-relaxed">
                {prediction.summary_explanation}
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800">
              <h3 className="text-xs font-semibold text-slate-300 mb-2">
                Global Feature Importance (%)
              </h3>
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} layout="vertical" margin={{ left: 10, right: 15 }}>
                    <XAxis type="number" stroke="#64748b" fontSize={10} />
                    <YAxis type="category" dataKey="name" stroke="#cbd5e1" fontSize={10} width={95} />
                    <Tooltip
                      contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155", fontSize: "12px" }}
                    />
                    <Bar dataKey="importance" radius={[0, 4, 4, 0]}>
                      {chartData.map((_, i) => (
                        <Cell key={i} fill={i === 0 ? "#06b6d4" : "#3b82f6"} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-300">
              Factor-by-Factor Delay Explanation
            </h3>
            <div className="space-y-2">
              {prediction.factor_contributions.map((f) => (
                <div
                  key={f.factor}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-800/90 flex items-start justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-white">{f.factor}</span>
                      <span className="text-[11px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                        {f.input_value}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">{f.explanation}</p>
                  </div>
                  <span
                    className={`text-xs font-bold shrink-0 px-2 py-1 rounded-md ${
                      f.estimated_impact_min > 0
                        ? "bg-rose-500/15 text-rose-300"
                        : f.estimated_impact_min < 0
                        ? "bg-emerald-500/15 text-emerald-300"
                        : "bg-slate-800 text-slate-300"
                    }`}
                  >
                    {f.estimated_impact_min > 0
                      ? `+${f.estimated_impact_min}m`
                      : `${f.estimated_impact_min}m`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
