# RailGuard AI — API Documentation

Interactive Swagger UI is served automatically at **`/docs`** (and ReDoc at `/redoc`).

Base URL: `http://127.0.0.1:8000` (local) or `VITE_API_BASE_URL` (production).  
Authentication: Pass `Authorization: Bearer <jwt>` on all protected routes.

## System
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/health` | Public | Service status, version, `data_mode`, DB connectivity probe (`connected: true/false`), dialect, table count |

## Authentication
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/api/auth/signup` | Public | Create user account (validates email, Indian mobile, strong password, duplicate check) |
| `POST` | `/api/auth/login` | Public | Authenticate credentials, return HS256 JWT `access_token` and public user profile |
| `GET` | `/api/auth/me` | JWT | Return currently authenticated user profile |
| `POST` | `/api/auth/logout` | Header | Revoke bearer token hash from `auth_sessions` |
| `POST` | `/api/auth/forgot-password` | Public | Verify email + registered mobile, hash new password, revoke old sessions |

## Corridor & Reference Data
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/stations` | JWT | List all 8 corridor stations ordered by distance |
| `GET` | `/api/stations/{station_code}` | JWT | Retrieve single station details |
| `GET` | `/api/trains` | JWT | List all simulated trains |
| `GET` | `/api/trains/search?q=<query>` | JWT | Search trains by number, name, ID, or service type |
| `GET` | `/api/trains/{train_id}` | JWT | Train details + full 8-station schedule |
| `GET` | `/api/routes` | JWT | Corridor metadata (`railway_routes`) + station-level schedules (`route_schedules`, optional `?train_id=`) |

## Dashboard
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/dashboard/summary` | JWT | Real DB counts, latest simulation & prediction, DB dialect info, and model metrics |

## Machine Learning & Explainable AI
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/model/metrics` | JWT | Held-out test R², MAE, RMSE, `DummyRegressor` baseline, feature importances |
| `GET` | `/api/model/validation` | JWT | Dataset validation summary (rows, nulls, duplicates, synthetic flag) |
| `GET` | `/api/model/features` | JWT | Ordered feature keys, human labels, and importances |
| `POST` | `/api/predict` (alias `/api/explain`) | JWT | Predict next-station delay + uncertainty CI + local sensitivity factors; persists to `delay_predictions` |
| `GET` | `/api/predictions/history?limit=25` | JWT | List persisted ML predictions |

## Digital Twin, Delay DNA, What-If & Recovery
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/api/ripple` (alias `/api/recovery`) | JWT | Multi-station delay propagation + recovery buffer utilization + Delay DNA; persists to `delay_dna_records` |
| `GET` | `/api/delay-dna/history?limit=20` | JWT | List persisted Delay DNA fingerprints |
| `POST` | `/api/simulate` | JWT | Full Digital Twin simulation (2 trains, conflicts, 5 strategies, passenger impact); persists scenario/results/history/plans |
| `POST` | `/api/demo/fog-ripple` | JWT | Run preset `OPERATION: THE FOG RIPPLE` scenario |
| `POST` | `/api/what-if` | JWT | Run custom What-If simulation and persist delta summary to `what_if_results` |
| `GET` | `/api/what-if/history?limit=20` | JWT | List persisted What-If runs |
| `GET` | `/api/recovery/plans?limit=25` | JWT | List persisted recovery strategy evaluations |
| `GET` | `/api/simulation/history` | JWT | List recent simulation runs |

## Passenger Impact, Conflicts & Incidents
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/api/passenger-impact` | JWT | Calculate and persist passenger-minutes and fairness score |
| `GET` | `/api/passenger-impact/history?limit=20` | JWT | List persisted passenger impact records |
| `POST` | `/api/conflicts` | JWT | Detect headway/platform separation conflicts (prototype simulator) |
| `POST` | `/api/incident` | JWT | Log manual simulated incident (`ml_model_used: false`) |
| `GET` | `/api/incidents` | JWT | List incidents |
| `POST` | `/api/incidents/{incident_id}/resolve` | JWT | Mark incident `RESOLVED` |
