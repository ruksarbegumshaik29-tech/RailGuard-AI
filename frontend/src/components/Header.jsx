import React from "react";
import { Train, ShieldAlert, Sparkles, Wifi, WifiOff } from "lucide-react";

export default function Header({ backendOnline, onRunFogDemo, loadingDemo }) {
  return (
    <header className="border-b border-slate-800 bg-slate-900/90 backdrop-blur sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400">
            <Train className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg font-bold tracking-tight text-white">
                RAILGUARD AI
              </h1>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                SIMULATED DATA • NO LIVE RAILWAY API
              </span>
            </div>
            <p className="text-xs text-slate-400">
              IGNITE 2026 PS-6 • Visakhapatnam (VSKP) → Rajahmundry (RJY) 8-Station Corridor
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div
            className={`flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg border ${
              backendOnline
                ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
                : "bg-rose-500/10 text-rose-300 border-rose-500/30"
            }`}
          >
            {backendOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            <span>{backendOnline ? "FastAPI Connected" : "Backend Offline"}</span>
          </div>

          <button
            onClick={onRunFogDemo}
            disabled={!backendOnline || loadingDemo}
            className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-50 text-white shadow-lg shadow-cyan-500/20 transition"
          >
            <Sparkles className="w-4 h-4" />
            {loadingDemo ? "Running Demo..." : "OPERATION: THE FOG RIPPLE"}
          </button>
        </div>
      </div>

      <div className="bg-slate-950/80 border-t border-slate-800/70 px-4 py-1.5">
        <div className="max-w-7xl mx-auto flex items-center gap-2 text-[11px] text-slate-400">
          <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>
            Scope Guardrail: RandomForestRegressor predicts next-station delay only. Accidents &amp; track blockages are handled separately outside ML.
          </span>
        </div>
      </div>
    </header>
  );
}
