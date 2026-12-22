import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  MapPin,
  Search,
  Train,
  X,
} from "lucide-react";
import type { TrainRecord } from "../types";
import {
  parseTrainRecord,
  type TrainPositionSnapshot,
} from "../utils/trainHelpers";
import { SectionCard, StatusBadge } from "./ui/ControlPrimitives";

interface Props {
  trains: TrainRecord[];
  selectedTrainId: string;
  onSelectTrain: (trainId: string) => void;
  snapshot: TrainPositionSnapshot | null;
  weatherLabel: string;
  loading?: boolean;
}

export default function TrainSearchAndOverviewPanel({
  trains,
  selectedTrainId,
  onSelectTrain,
  snapshot,
  weatherLabel,
  loading = false,
}: Props) {
  const [queryNumber, setQueryNumber] = useState("");
  const [queryName, setQueryName] = useState("");
  const [notFoundMsg, setNotFoundMsg] = useState<string | null>(null);

  const parsedTrains = useMemo(() => trains.map(parseTrainRecord), [trains]);
  const selectedTrain = useMemo(
    () => parsedTrains.find((t) => t.id === selectedTrainId) || parsedTrains[0] || null,
    [parsedTrains, selectedTrainId]
  );

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const numQ = queryNumber.trim().toLowerCase();
    const nameQ = queryName.trim().toLowerCase();

    if (!numQ && !nameQ) {
      setNotFoundMsg("Enter a train number or train name to search the simulated corridor.");
      return;
    }

    const match = parsedTrains.find((t) => {
      const matchNum = numQ ? t.number.toLowerCase().includes(numQ) || t.id.toLowerCase().includes(numQ) : true;
      const matchName = nameQ
        ? t.shortName.toLowerCase().includes(nameQ) || t.displayName.toLowerCase().includes(nameQ)
        : true;
      return matchNum && matchName;
    });

    if (!match) {
      const available = parsedTrains.map((t) => `${t.number} (${t.shortName})`).join(", ");
      setNotFoundMsg(
        `No simulated train matched your search. Available corridor trains: ${available || "none loaded"}.`
      );
      return;
    }

    setNotFoundMsg(null);
    onSelectTrain(match.id);
  };

  const handleClear = () => {
    setQueryNumber("");
    setQueryName("");
    setNotFoundMsg(null);
  };

  return (
    <SectionCard
      title="Train Search & Live Simulated Tracking"
      subtitle="Search by train number or name to update the Digital Twin, AI Delay Analysis, and Delay DNA"
      icon={<Search className="w-4 h-4 text-sky-600" />}
      accent="cyan"
      actions={
        <div className="flex items-center gap-1.5 flex-wrap">
          {parsedTrains.map((t) => {
            const active = t.id === selectedTrain?.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setNotFoundMsg(null);
                  setQueryNumber(t.number);
                  setQueryName(t.shortName);
                  onSelectTrain(t.id);
                }}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition ${
                  active
                    ? "bg-sky-600 text-white border-sky-600 shadow-sm"
                    : "bg-[#F2F7FC] text-slate-700 border-[#D2E2F0] hover:border-sky-400 hover:text-sky-700"
                }`}
              >
                {t.number} • {t.shortName}
              </button>
            );
          })}
        </div>
      }
    >
      {/* Search Form */}
      <form onSubmit={handleSearch} className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
        <div className="md:col-span-4">
          <label htmlFor="search-train-number" className="block text-[11px] font-medium text-slate-600 mb-1">
            Train Number
          </label>
          <div className="relative">
            <Train className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="search-train-number"
              type="text"
              value={queryNumber}
              onChange={(e) => {
                setQueryNumber(e.target.value);
                if (notFoundMsg) setNotFoundMsg(null);
              }}
              placeholder="e.g., 12727 or 17240"
              className="w-full bg-[#F5F9FE] border border-[#CFE0F0] focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 rounded-xl pl-9 pr-3 py-2 text-slate-900 placeholder-slate-400 outline-none transition tabular-nums"
            />
          </div>
        </div>

        <div className="md:col-span-5">
          <label htmlFor="search-train-name" className="block text-[11px] font-medium text-slate-600 mb-1">
            Train Name
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="search-train-name"
              type="text"
              value={queryName}
              onChange={(e) => {
                setQueryName(e.target.value);
                if (notFoundMsg) setNotFoundMsg(null);
              }}
              placeholder="e.g., Godavari Express or Passenger"
              className="w-full bg-[#F5F9FE] border border-[#CFE0F0] focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 rounded-xl pl-9 pr-3 py-2 text-slate-900 placeholder-slate-400 outline-none transition"
            />
          </div>
        </div>

        <div className="md:col-span-3 flex items-end gap-2">
          <button
            type="submit"
            disabled={loading || !parsedTrains.length}
            className="flex-1 flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 disabled:opacity-50 text-white shadow-sm transition"
          >
            <Search className="w-3.5 h-3.5" />
            Track Train
          </button>
          {(queryNumber || queryName || notFoundMsg) && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Clear search"
              className="p-2 rounded-xl bg-[#F2F7FC] border border-[#D2E2F0] text-slate-500 hover:text-slate-800 hover:border-slate-300 transition"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </form>

      {notFoundMsg && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-2"
        >
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>{notFoundMsg}</span>
        </div>
      )}

      {/* Selected Train Live Simulated Snapshot */}
      {selectedTrain && snapshot ? (
        <div className="rounded-xl bg-[#F3F8FD] border border-[#D3E3F3] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#DCE8F4]">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-sky-600/10 border border-sky-200 flex items-center justify-center text-sky-700">
                <Train className="w-4.5 h-4.5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-bold text-slate-900">
                    {selectedTrain.number} — {selectedTrain.shortName}
                  </span>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-sky-200 text-sky-700">
                    Simulated Service
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  {selectedTrain.serviceType} • Departs VSKP {selectedTrain.departureTime} • Weather:{" "}
                  <strong className="text-slate-700">{weatherLabel}</strong>
                </p>
              </div>
            </div>
            <StatusBadge status={snapshot.status} />
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs">
            <div className="bg-white rounded-xl border border-[#DCE8F4] p-3">
              <div className="text-[10px] text-slate-500 flex items-center gap-1">
                <MapPin className="w-3 h-3 text-sky-600" /> Current Simulated Location
              </div>
              <div className="font-bold text-slate-900 mt-1">
                {snapshot.currentStation.station_name}
              </div>
              <div className="text-[10px] text-slate-500 tabular-nums">
                {snapshot.currentStation.station_code} • {snapshot.currentStation.distance_km} km
              </div>
            </div>

            <div className="bg-white rounded-xl border border-[#DCE8F4] p-3">
              <div className="text-[10px] text-slate-500 flex items-center gap-1">
                <ArrowRight className="w-3 h-3 text-teal-600" /> Next Station
              </div>
              <div className="font-bold text-slate-900 mt-1">
                {snapshot.nextStation ? snapshot.nextStation.station_name : "Terminal Reached"}
              </div>
              <div className="text-[10px] text-slate-500 tabular-nums">
                {snapshot.nextStation
                  ? `${snapshot.nextStation.station_code} • ${snapshot.nextStation.distance_km} km`
                  : "Rajahmundry (RJY)"}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-[#DCE8F4] p-3">
              <div className="text-[10px] text-slate-500">Current Delay</div>
              <div
                className={`text-base font-bold mt-1 tabular-nums ${
                  snapshot.currentDelayMin >= 20
                    ? "text-rose-600"
                    : snapshot.currentDelayMin > 2
                    ? "text-amber-600"
                    : "text-teal-600"
                }`}
              >
                {snapshot.currentDelayMin} min
              </div>
              <div className="text-[10px] text-slate-500">At {snapshot.currentStation.station_code}</div>
            </div>

            <div className="bg-white rounded-xl border border-[#DCE8F4] p-3">
              <div className="text-[10px] text-slate-500">Predicted Next Delay</div>
              <div
                className={`text-base font-bold mt-1 tabular-nums ${
                  snapshot.predictedNextDelayMin >= 20
                    ? "text-rose-600"
                    : snapshot.predictedNextDelayMin > 2
                    ? "text-amber-600"
                    : "text-teal-600"
                }`}
              >
                {snapshot.predictedNextDelayMin} min
              </div>
              <div className="text-[10px] text-slate-500">
                At {snapshot.nextStation ? snapshot.nextStation.station_code : "RJY"}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-[#DCE8F4] p-3">
              <div className="text-[10px] text-slate-500 flex items-center gap-1">
                <Clock className="w-3 h-3 text-blue-600" /> Est. Arrival (Next)
              </div>
              <div className="text-base font-bold text-blue-700 mt-1 tabular-nums">
                {snapshot.nextStation
                  ? snapshot.nextStation.predicted_arrival
                  : snapshot.currentStation.predicted_arrival}
              </div>
              <div className="text-[10px] text-slate-500 tabular-nums">
                Sched{" "}
                {snapshot.nextStation
                  ? snapshot.nextStation.scheduled_arrival
                  : snapshot.currentStation.scheduled_arrival}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-[#DCE8F4] p-3">
              <div className="text-[10px] text-slate-500">Est. Arrival (Dest RJY)</div>
              <div className="text-base font-bold text-slate-900 mt-1 tabular-nums">
                {snapshot.destinationStation.predicted_arrival}
              </div>
              <div className="text-[10px] text-slate-500 tabular-nums">
                +{snapshot.destinationDelayMin}m vs sched {snapshot.destinationStation.scheduled_arrival}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="p-4 rounded-xl bg-[#F5F9FE] border border-[#DCE8F4] text-xs text-slate-500">
          {loading
            ? "Loading simulated train telemetry from FastAPI backend..."
            : "Select a simulated train above to view its live corridor telemetry."}
        </div>
      )}
    </SectionCard>
  );
}
