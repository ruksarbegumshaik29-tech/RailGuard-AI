# RAILGUARD AI — API Reference

Base URL (Local): `http://127.0.0.1:8000` • Swagger UI: `http://127.0.0.1:8000/docs`

- `GET /api/health` — Health & data mode check
- `GET /api/stations` — 8 seeded AP corridor stations (`VSKP` to `RJY`)
- `GET /api/trains` — 2 seeded simulated trains
- `GET /api/model/metrics` — MAE, RMSE, R², DummyRegressor baseline, feature importances
- `GET /api/model/features` — Model feature metadata
- `POST /api/predict` & `POST /api/explain` — Next-station delay prediction + local sensitivity XAI
- `POST /api/ripple` & `POST /api/recovery` — Multi-station propagation, recovery windows & Delay DNA
- `POST /api/simulate` — Full Digital Twin + What-If + 5-Strategy Recovery Arena + Passenger Fairness + Conflicts
- `POST /api/demo/fog-ripple` — One-click `OPERATION: THE FOG RIPPLE` scenario
- `POST /api/conflicts` — Prototype headway/platform overlap check
- `POST /api/incident` — Log manual non-ML incident (`ml_model_used: false`)
- `GET /api/incidents` — List incidents
- `POST /api/incidents/{id}/resolve` — Resolve active incident
- `GET /api/simulation/history` — Recent simulation runs
