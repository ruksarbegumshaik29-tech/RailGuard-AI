# RAILGUARD AI — Machine Learning & Synthetic Dataset Documentation

> **Important:** `SIMULATION-TRAINED ML MODEL` — This model is trained on a procedurally generated **synthetic** dataset (`backend/data/synthetic/corridor_delays.csv`), **not** live Indian Railways historical operations data.

## 1. Dataset Overview & Validation
- **Source:** `backend/data/synthetic/corridor_delays.csv` (reproducible with `seed=2026`).
- **Size:** `2,000` rows × `10` model features + `1` target column.
- **Data Quality (verified by `validate_dataset()`):**
  - Missing values: `0`
  - Duplicate rows: `0`
  - Invalid/negative target or feature range violations: `0`
  - Target (`next_station_delay_min`) range: `0.0` – `99.72` min (mean `20.1` min, std `12.7` min).

## 2. Features & Target
| Feature | Type / Encoding | Description |
|---|---|---|
| `previous_delay_min` | float (≥ 0) | Delay entering the current station (minutes) |
| `weather_code` | int (`Clear=0, Rain=1, Fog=2, Storm=3`) | Encoded weather condition |
| `rainfall_mm` | float (≥ 0) | Simulated rainfall assumption |
| `fog_severity` | float (`0.0 – 1.0`) | Simulated fog intensity |
| `scheduled_travel_time_min` | float | Timetable run time to next station |
| `actual_simulated_travel_time_min` | float | Simulated block run time under weather |
| `halt_duration_min` | float | Scheduled dwell time at station |
| `recovery_buffer_min` | float | Timetable recovery slack available |
| `time_code` | int (`Morning=0, Afternoon=1, Evening=2, Night=3`) | Time of day bucket |
| `day_code` | int (`Weekday=0, Weekend=1`) | Day of week bucket |

**Target:** `next_station_delay_min` (continuous delay at the next station in minutes).

## 3. Training & Retraining Pipeline
- **Algorithm:** `RandomForestRegressor(n_estimators=140, max_depth=12, min_samples_leaf=3, random_state=2026)`
- **Split:** Chronological `80/20` split (`1,600` train / `400` held-out test) to prevent future data leakage.
- **Baseline:** Compared against `DummyRegressor(strategy="mean")` on the exact same test split.
- **Saved Artifacts:**
  - Model: `backend/trained_models/railguard_rf_v1.joblib`
  - Metadata & preprocessing maps: `backend/trained_models/railguard_rf_v1_metadata.json`
- **Retraining CLI (from `backend/`):**
  ```powershell
  python scripts/train_model.py
  python scripts/train_model.py --regenerate-data
  ```

## 4. Verified Held-Out Test Evaluation Metrics
| Metric | RandomForestRegressor | DummyRegressor Baseline |
|---|---|---|
| **R² Score** | `0.9663` | — |
| **MAE** | `1.73 min` | `9.54 min` |
| **RMSE** | `2.19 min` | `12.04 min` |

### Feature Importances (%)
- **Previous Station Delay:** `92.05%`
- **Weather Category:** `2.64%`
- **Rainfall Assumption (mm):** `1.90%`
- **Fog Severity (0-1):** `1.71%`
- **Recovery Buffer:** `0.83%`
- **Time of Travel:** `0.25%`
- **Scheduled Travel Time:** `0.18%`
- **Simulated Travel Time:** `0.16%`
- **Day of Week:** `0.15%`
- **Scheduled Halt Duration:** `0.12%`

## 5. System Integration
- **Backend API:** `POST /api/predict` (alias `/api/explain`), `GET /api/model/metrics`, `GET /api/model/validation`, `GET /api/model/features`, `GET /api/predictions/history`.
- **Multi-Station Propagation:** `backend/app/simulation/corridor.py` calls `ml_engine.predict()` at every downstream station and blends **55% ML output + 45% deterministic recovery-buffer formula**.
- **Persistence:** Every `/api/predict` call saves inputs, predicted delay, uncertainty band (`std`, `15th–85th percentile CI`), and model name into the SQLAlchemy `delay_predictions` table.
- **Explainability:** Combines global Random Forest feature importances with local sensitivity perturbations against a neutral baseline, alongside a clearly labeled rule-based domain context note.

## 6. Limitations
1. Trained exclusively on synthetic data; metrics reflect fit to the synthetic generator, not real Indian Railways delay accuracy.
2. Feature importance reflects statistical association inside the synthetic model, not physical causation.
3. Accidents, signal failures, and track obstructions are excluded from ML and managed separately via `/api/incidents` (`ml_model_used: false`).
4. Models a single 8-station corridor (`VSKP → RJY`) without network-wide junction ripple effects.
