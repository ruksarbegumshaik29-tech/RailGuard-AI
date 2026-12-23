import React, { useCallback, useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { RotateCcw } from "lucide-react";
import type { TrackedRouteStation } from "../types";

interface Props {
  route: TrackedRouteStation[];
  currentIndex: number;
  segmentProgress?: number;
  progressPct?: number;
  trainNumber: string;
  trainName: string;
  movementStatus?: string;
  heightClassName?: string;
}

function getBearingDeg(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLon = toRad(lon2 - lon1);
  const y = Math.sin(dLon) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLon);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export default function CorridorLeafletMap({
  route,
  currentIndex,
  segmentProgress = 0,
  progressPct,
  trainNumber,
  trainName,
  movementStatus,
  heightClassName = "h-[360px]",
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const boundsRef = useRef<L.LatLngBounds | null>(null);
  const hasFitBoundsRef = useRef<boolean>(false);

  const handleResetView = useCallback(() => {
    if (mapRef.current && boundsRef.current) {
      mapRef.current.fitBounds(boundsRef.current, { padding: [36, 36], animate: true });
    }
  }, []);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [17.36, 82.55],
      zoom: 8,
      scrollWheelZoom: true,
      zoomControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 18,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const rafId = window.requestAnimationFrame(() => {
      map.invalidateSize();
      if (boundsRef.current) {
        map.fitBounds(boundsRef.current, { padding: [36, 36] });
        hasFitBoundsRef.current = true;
      }
    });

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && containerRef.current) {
      resizeObserver = new ResizeObserver(() => {
        map.invalidateSize();
      });
      resizeObserver.observe(containerRef.current);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      boundsRef.current = null;
      hasFitBoundsRef.current = false;
    };
  }, []);

  // Re-render route polyline, direction arrows, station markers, and interpolated train marker
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    const validPoints = route.filter(
      (s): s is TrackedRouteStation & { latitude: number; longitude: number } =>
        typeof s.latitude === "number" && typeof s.longitude === "number"
    );
    if (validPoints.length === 0) return;

    const coords: [number, number][] = validPoints.map((s) => [s.latitude, s.longitude]);
    boundsRef.current = L.latLngBounds(coords);

    const clampedIdx = Math.max(0, Math.min(validPoints.length - 1, currentIndex));
    const clampedProg =
      clampedIdx >= validPoints.length - 1 ? 0 : Math.max(0, Math.min(1, segmentProgress));

    const curr = validPoints[clampedIdx];
    const next = clampedIdx < validPoints.length - 1 ? validPoints[clampedIdx + 1] : null;
    const trainLat = next ? curr.latitude + (next.latitude - curr.latitude) * clampedProg : curr.latitude;
    const trainLng = next ? curr.longitude + (next.longitude - curr.longitude) * clampedProg : curr.longitude;
    const trainCoord: [number, number] = [trainLat, trainLng];
    const interpDelay = next
      ? Math.round((curr.predicted_delay_min + (next.predicted_delay_min - curr.predicted_delay_min) * clampedProg) * 10) / 10
      : curr.predicted_delay_min;

    // Completed corridor segment (teal) up to exact interpolated train position
    const completedCoords: [number, number][] = [...coords.slice(0, clampedIdx + 1)];
    if (clampedProg > 0 && next) {
      completedCoords.push(trainCoord);
    }
    if (completedCoords.length >= 2) {
      L.polyline(completedCoords, {
        color: "#0d9488",
        weight: 5,
        opacity: 0.92,
      }).addTo(group);
    }

    // Upcoming corridor segment (sky-blue dashed) starting from exact interpolated train position
    const upcomingCoords: [number, number][] = next ? [trainCoord, ...coords.slice(clampedIdx + 1)] : [];
    if (upcomingCoords.length >= 2) {
      L.polyline(upcomingCoords, {
        color: "#0284c7",
        weight: 4,
        opacity: 0.78,
        dashArray: "8 6",
      }).addTo(group);
    }

    // Route direction chevron markers along each segment midpoint
    for (let i = 0; i < validPoints.length - 1; i++) {
      const a = validPoints[i];
      const b = validPoints[i + 1];
      const midLat = (a.latitude + b.latitude) / 2;
      const midLng = (a.longitude + b.longitude) / 2;
      const bearing = getBearingDeg(a.latitude, a.longitude, b.latitude, b.longitude);
      const isDone = i < clampedIdx || (i === clampedIdx && clampedProg >= 0.5);
      const arrowColor = isDone ? "#0f766e" : "#0369a1";

      L.marker([midLat, midLng], {
        interactive: false,
        icon: L.divIcon({
          className: "",
          html: `<div style="transform:translate(-50%,-50%) rotate(${bearing - 90}deg);font-size:11px;font-weight:900;color:${arrowColor};text-shadow:0 0 3px #fff,0 0 3px #fff;line-height:1;">&#10148;</div>`,
          iconSize: [0, 0],
        }),
      }).addTo(group);
    }

    // Station markers
    validPoints.forEach((st, idx) => {
      const isCurrent = idx === clampedIdx;
      const isPast = idx < clampedIdx;
      const isPrev = idx === clampedIdx - 1;
      const isNext = idx === clampedIdx + 1;

      const fillColor = isCurrent
        ? "#2563eb"
        : isPast
        ? "#0d9488"
        : isNext
        ? "#0284c7"
        : "#64748b";

      const marker = L.circleMarker([st.latitude, st.longitude], {
        radius: isCurrent ? 9 : isPrev || isNext ? 7 : 5.5,
        fillColor,
        color: "#ffffff",
        weight: 2.5,
        fillOpacity: 1,
      });

      const roleTag = isCurrent
        ? clampedProg > 0 && next
          ? `Departed toward ${next.station_code} (Simulated)`
          : "Current Station (Simulated)"
        : isPrev
        ? "Previous Station"
        : isNext
        ? "Next Station"
        : isPast
        ? "Completed"
        : "Upcoming";

      marker.bindPopup(
        `<div style="font-family:system-ui,sans-serif;font-size:12px;line-height:1.45;min-width:185px;">
          <div style="font-weight:700;color:#0f172a;">${st.station_name} (${st.station_code})</div>
          <div style="font-size:10px;color:#0284c7;font-weight:600;margin-bottom:4px;">${roleTag} • ${st.distance_km} km</div>
          <div><b>Sched Arr:</b> ${st.scheduled_arrival} &nbsp;|&nbsp; <b>Pred Arr:</b> ${st.predicted_arrival}</div>
          <div><b>Delay:</b> <span style="color:${st.predicted_delay_min >= 20 ? "#e11d48" : st.predicted_delay_min > 2 ? "#d97706" : "#0d9488"};font-weight:700;">${st.predicted_delay_min} min</span></div>
          <div><b>Buffer:</b> ${st.recovery_buffer_min} min &nbsp;|&nbsp; <b>Halt:</b> ${st.halt_duration_min} min</div>
        </div>`
      );
      marker.addTo(group);

      // Permanent compact station code label
      L.marker([st.latitude, st.longitude], {
        interactive: false,
        icon: L.divIcon({
          className: "",
          html: `<div style="transform:translate(-50%,10px);font-size:10px;font-weight:700;color:#0f172a;background:rgba(255,255,255,0.94);border:1px solid #cbd5e1;border-radius:6px;padding:1px 4px;white-space:nowrap;box-shadow:0 1px 3px rgba(15,23,42,0.12);">${st.station_code}</div>`,
          iconSize: [0, 0],
        }),
      }).addTo(group);
    });

    // Active Train marker at interpolated position
    const trainIcon = L.divIcon({
      className: "",
      html: `<div style="transform:translate(-50%,-125%);display:inline-flex;align-items:center;gap:4px;background:linear-gradient(135deg,#0284c7,#0d9488);color:#fff;font-size:10px;font-weight:800;padding:3px 9px;border-radius:9999px;border:2px solid #fff;box-shadow:0 4px 12px rgba(2,132,199,0.45);white-space:nowrap;">
        <span style="display:inline-block;width:6px;height:6px;border-radius:9999px;background:#fef08a;"></span>
        ${trainNumber}
      </div>`,
      iconSize: [0, 0],
    });

    const betweenLabel = next ? `${curr.station_code} → ${next.station_code}` : `${curr.station_code} (Terminal)`;
    L.marker(trainCoord, {
      icon: trainIcon,
      zIndexOffset: 1000,
    })
      .bindPopup(
        `<div style="font-family:system-ui,sans-serif;font-size:12px;min-width:190px;">
          <div style="font-weight:800;color:#0f172a;">${trainNumber} ${trainName}</div>
          <div style="font-size:10px;color:#0d9488;font-weight:700;margin-bottom:4px;">SIMULATION MODE — NOT LIVE GPS</div>
          <div><b>Segment:</b> ${betweenLabel}</div>
          <div><b>Status:</b> ${movementStatus || "Simulated Transit"}</div>
          <div><b>Est. Delay:</b> ${interpDelay} min</div>
          ${typeof progressPct === "number" ? `<div><b>Progress:</b> ${progressPct.toFixed(1)}%</div>` : ""}
        </div>`
      )
      .addTo(group);

    if (!hasFitBoundsRef.current) {
      map.fitBounds(boundsRef.current, { padding: [36, 36] });
      hasFitBoundsRef.current = true;
    }
  }, [route, currentIndex, segmentProgress, progressPct, trainNumber, trainName, movementStatus]);

  const computedProgress =
    typeof progressPct === "number"
      ? progressPct
      : route.length > 1
      ? Math.round(((currentIndex + segmentProgress) / (route.length - 1)) * 1000) / 10
      : 0;

  return (
    <div className={`relative w-full ${heightClassName} rounded-2xl overflow-hidden border border-[#CFE0F0] shadow-inner bg-[#EAF3FB]`}>
      <div ref={containerRef} className="w-full h-full z-0" />

      {/* Top Overlay: Mode label + Reset Map View */}
      <div className="absolute top-3 left-12 right-3 z-[400] flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-white/95 text-sky-800 border border-sky-200 shadow-sm">
          SIMULATION MODE • NOT LIVE GPS
        </span>
        <div className="flex items-center gap-2 pointer-events-auto">
          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-white/95 text-teal-800 border border-teal-200 shadow-sm tabular-nums">
            Route {Math.min(100, Math.max(0, computedProgress)).toFixed(1)}%
          </span>
          <button
            type="button"
            onClick={handleResetView}
            title="Reset map view to full corridor"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-white/95 hover:bg-sky-50 text-slate-700 hover:text-sky-700 border border-[#CFE0F0] shadow-sm transition"
          >
            <RotateCcw className="w-3 h-3" /> Reset Map
          </button>
        </div>
      </div>

      {/* Bottom Legend */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-[400] flex flex-wrap items-center gap-3 px-2.5 py-1.5 rounded-xl bg-white/95 border border-[#D4E2F0] text-[10px] font-semibold text-slate-700 shadow-sm">
        <span className="inline-flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-full bg-teal-600 inline-block" /> Completed
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-full bg-blue-600 inline-block" /> Train Position
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-full bg-sky-600 inline-block" /> Next / Upcoming
        </span>
        <span className="inline-flex items-center gap-1 text-sky-700">
          <span>&#10148;</span> Route Direction
        </span>
      </div>
    </div>
  );
}
