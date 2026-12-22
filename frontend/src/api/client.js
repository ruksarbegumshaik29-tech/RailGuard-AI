const API_BASE = import.meta.env.VITE_API_BASE || "http://127.0.0.1:8000";

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`API ${res.status}: ${text || res.statusText}`);
  }
  return res.json();
}

export const api = {
  health: () => request("/api/health"),
  corridor: () => request("/api/corridor"),
  modelMetrics: () => request("/api/model/metrics"),
  predictDelay: (payload) =>
    request("/api/predict-delay", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  simulate: (payload) =>
    request("/api/simulate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  runFogRippleDemo: () =>
    request("/api/demo/fog-ripple", {
      method: "POST",
    }),
  listIncidents: () => request("/api/emergency/incidents"),
  createIncident: (payload) =>
    request("/api/emergency/incidents", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  resolveIncident: (id) =>
    request(`/api/emergency/incidents/${id}/resolve`, {
      method: "POST",
    }),
};
