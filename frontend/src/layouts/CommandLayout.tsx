import React, { useState } from "react";
import {
  Activity,
  Brain,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Dna,
  GitCompare,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Radio,
  Route,
  Search,
  Sliders,
  Sparkles,
  Train,
  UserCheck,
  Users,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import type { NavSection, UserPublic } from "../types";

interface NavItem {
  id: NavSection;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const NAV_ITEMS: NavItem[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    description: "Command overview, corridor KPIs & quick launch",
    icon: LayoutDashboard,
  },
  {
    id: "train-search",
    label: "Train Search & Tracking",
    description: "Search by train number or name and inspect live simulated telemetry",
    icon: Search,
  },
  {
    id: "digital-twin",
    label: "Railway Digital Twin",
    description: "Interactive 8-station live simulated corridor schematic",
    icon: Train,
  },
  {
    id: "ai-analysis",
    label: "AI Delay Analysis",
    description: "Selected train delay snapshot, severity, reasons & prediction",
    icon: Brain,
  },
  {
    id: "explainable-ai",
    label: "Explainable AI",
    description: "ML sensitivity, rule-based context, uncertainty & baseline comparison",
    icon: Sparkles,
  },
  {
    id: "delay-dna",
    label: "Delay DNA",
    description: "Propagation fingerprint, helix graphic & station pattern insights",
    icon: Dna,
  },
  {
    id: "multi-station",
    label: "Multi-Station Prediction",
    description: "Station-by-station predicted arrivals and corridor delay progression",
    icon: Route,
  },
  {
    id: "recovery-prediction",
    label: "Recovery Prediction",
    description: "Runtime slack analysis & upcoming recovery window intelligence",
    icon: Activity,
  },
  {
    id: "smart-scheduling",
    label: "Smart Scheduling",
    description: "Delay-aware, weather-bounded multi-train timetable optimization",
    icon: CalendarClock,
  },
  {
    id: "what-if",
    label: "What-If Simulator",
    description: "Counterfactual presets, weather, halt & buffer scenario controls",
    icon: Sliders,
  },
  {
    id: "recovery-arena",
    label: "Recovery Decision Arena",
    description: "Compare 5 simulation-only strategies with configurable weights",
    icon: GitCompare,
  },
  {
    id: "passenger-impact",
    label: "Passenger Impact",
    description: "Passenger-minutes lost, fairness score & connecting train impact",
    icon: Users,
  },
];

interface Props {
  activeNav: NavSection;
  onSelectNav: (nav: NavSection) => void;
  backendOnline: boolean;
  modelReady: boolean;
  lastSimulationName: string;
  onRunFogDemo: () => void;
  loadingDemo: boolean;
  user: UserPublic | null;
  onLogout: () => void;
  loggingOut?: boolean;
  children: React.ReactNode;
}

export default function CommandLayout({
  activeNav,
  onSelectNav,
  backendOnline,
  modelReady,
  lastSimulationName,
  onRunFogDemo,
  loadingDemo,
  user,
  onLogout,
  loggingOut = false,
  children,
}: Props) {
  const [compact, setCompact] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const currentNav = NAV_ITEMS.find((n) => n.id === activeNav) || NAV_ITEMS[0];

  const handleNavClick = (id: NavSection) => {
    onSelectNav(id);
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="min-h-screen bg-[#F2F7FC] text-slate-900 flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-slate-900/35 backdrop-blur-xs z-40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Fixed / Collapsible Left Sidebar */}
      <aside
        aria-label="Primary Navigation"
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen bg-white/95 backdrop-blur-md border-r border-[#D6E4F0] flex flex-col transition-all duration-200 shadow-[4px_0_24px_-16px_rgba(15,23,42,0.12)] ${
          compact ? "lg:w-[72px]" : "lg:w-64"
        } ${mobileOpen ? "translate-x-0 w-64" : "-translate-x-full lg:translate-x-0"}`}
      >
        {/* Brand Row */}
        <div className="h-16 px-3.5 border-b border-[#E1ECF6] flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleNavClick("dashboard")}
            className="flex items-center gap-2.5 overflow-hidden text-left"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-600 to-teal-500 flex items-center justify-center shrink-0 shadow-md shadow-sky-500/20 text-white">
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M4 15h16M6 19l2-4m10 4-2-4M7 15V7a5 5 0 0 1 10 0v8" />
                <circle cx="9.5" cy="10.5" r="1" fill="currentColor" />
                <circle cx="14.5" cy="10.5" r="1" fill="currentColor" />
              </svg>
            </div>
            {!compact && (
              <div className="min-w-0">
                <div className="text-sm font-bold tracking-wider text-slate-900 truncate">
                  RAILGUARD AI
                </div>
                <div className="text-[10px] font-semibold text-sky-700 tracking-widest uppercase">
                  IGNITE 2026 • Command
                </div>
              </div>
            )}
          </button>

          <button
            onClick={() => setCompact(!compact)}
            title={compact ? "Expand sidebar" : "Collapse sidebar"}
            aria-label={compact ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden lg:flex p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-[#EAF2FA] transition"
          >
            {compact ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>

          <button
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:text-slate-900"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 12 Menu Items */}
        <nav className="p-2.5 flex-1 overflow-y-auto space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleNavClick(item.id)}
                title={item.label}
                aria-current={active ? "page" : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium transition-all ${
                  active
                    ? "bg-gradient-to-r from-sky-600/10 to-teal-500/10 text-sky-800 border border-sky-300 shadow-sm font-semibold"
                    : "text-slate-600 hover:text-slate-900 hover:bg-[#F1F7FD] border border-transparent"
                } ${compact ? "lg:justify-center lg:px-2" : ""}`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? "text-sky-600" : "text-slate-400"}`} />
                {!compact && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer */}
        <div className="border-t border-[#E1ECF6] bg-[#F6FAFF] shrink-0">
          {user && !compact && (
            <div className="p-3 border-b border-[#E1ECF6] flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-sky-100 border border-sky-200 flex items-center justify-center shrink-0">
                <UserCheck className="w-4 h-4 text-sky-700" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-slate-900 truncate">{user.full_name}</div>
                <div className="text-[10px] text-slate-500 truncate">{user.state}</div>
              </div>
              <button
                type="button"
                onClick={onLogout}
                disabled={loggingOut}
                title="Sign out"
                aria-label="Sign out"
                className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-50 transition"
              >
                {loggingOut ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <LogOut className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          )}
          {user && compact && (
            <div className="p-2 border-b border-[#E1ECF6] flex justify-center">
              <button
                type="button"
                onClick={onLogout}
                disabled={loggingOut}
                title={`Sign out (${user.full_name})`}
                aria-label="Sign out"
                className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-50 transition"
              >
                {loggingOut ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <LogOut className="w-4 h-4" />
                )}
              </button>
            </div>
          )}
          {!compact && (
            <div className="p-3.5 text-[10px] space-y-0.5">
              <div className="font-bold text-amber-700 tracking-wide">SIMULATION MODE</div>
              <div className="text-slate-600">NOT LIVE RAILWAY DATA</div>
              <div className="text-slate-500">Corridor: VSKP → RJY (201 km)</div>
            </div>
          )}
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Command-Center Header */}
        <header className="bg-white/88 backdrop-blur-md border-b border-[#D6E4F0] px-4 sm:px-6 py-3 sticky top-0 z-30 shadow-[0_4px_20px_-14px_rgba(15,23,42,0.1)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Left: Hamburger + Page Title / Breadcrumb */}
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden p-2 rounded-lg bg-[#F2F7FC] border border-[#D2E2F0] text-slate-700 hover:text-slate-900 shrink-0"
              >
                <Menu className="w-4 h-4" />
              </button>

              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold text-sky-700 uppercase tracking-wider">
                  <span>RailGuard AI</span>
                  <span className="text-slate-300">/</span>
                  <span className="text-slate-500 truncate">{currentNav.label}</span>
                </div>
                <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate leading-tight">
                  {currentNav.label}
                </h1>
              </div>
            </div>

            {/* Right: Status badges + CTA + User + Logout */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="hidden md:inline-flex items-center gap-1.5 text-[10px] font-bold px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                <Radio className="w-3 h-3 animate-pulse text-amber-600" />
                SIMULATION MODE
              </span>

              <span
                className={`hidden sm:inline-flex items-center gap-1.5 text-[10px] font-semibold px-2.5 py-1 rounded-full border ${
                  backendOnline
                    ? "bg-teal-50 text-teal-700 border-teal-200"
                    : "bg-rose-50 text-rose-700 border-rose-200"
                }`}
              >
                {backendOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                {backendOnline ? "API Online" : "Offline"}
              </span>

              <span
                className={`hidden xl:inline-flex items-center gap-1.5 text-[10px] font-medium px-2.5 py-1 rounded-full border ${
                  modelReady
                    ? "bg-sky-50 text-sky-700 border-sky-200"
                    : "bg-slate-100 text-slate-500 border-slate-200"
                }`}
              >
                <Cpu className="w-3 h-3" />
                {modelReady ? "RF Ready" : "Loading"}
              </span>

              <button
                onClick={onRunFogDemo}
                disabled={!backendOnline || loadingDemo}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-sky-600 to-teal-600 hover:from-sky-500 hover:to-teal-500 disabled:opacity-50 disabled:cursor-not-allowed text-white shadow-sm transition"
              >
                {loadingDemo ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline">
                  {loadingDemo ? "Simulating..." : "Run Fog Ripple"}
                </span>
              </button>

              {user && (
                <button
                  type="button"
                  onClick={onLogout}
                  disabled={loggingOut}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium bg-white hover:bg-rose-50 border border-[#D2E2F0] hover:border-rose-200 text-slate-700 hover:text-rose-700 disabled:opacity-50 transition"
                  title={`Sign out (${user.full_name})`}
                >
                  {loggingOut ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <LogOut className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden lg:inline">Logout</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 mt-1.5 text-[11px] text-slate-500">
            <span className="truncate">{currentNav.description}</span>
            <span className="hidden sm:inline text-slate-500 shrink-0">
              Active Scenario: <strong className="text-sky-700">{lastSimulationName}</strong>
            </span>
          </div>
        </header>

        <main className="p-4 sm:p-6 flex-1 max-w-7xl w-full mx-auto space-y-5">
          {children}
        </main>
      </div>
    </div>
  );
}
