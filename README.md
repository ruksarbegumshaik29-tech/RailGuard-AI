# RAILGUARD AI — Intelligent Railway Delay Prediction, Digital Twin & Recovery Optimization System

> **"Predict the Delay. Explain the Cause. Trace the Ripple. Recover the Journey."**

**SIMULATION MODE — NOT LIVE RAILWAY DATA.** RAILGUARD AI is an explainable, simulation-driven full-stack railway intelligence platform for the 8-station Andhra Pradesh corridor (**Visakhapatnam → Rajahmundry**, 201 km: `VSKP → DVD → AKP → YLM → TUNI → ANV → SLO → RJY`) with 2 simulated trains (`12727 Godavari Express` and `17240 VSKP-RJY Passenger`). It does **not** track live Indian Railways trains and does **not** predict accidents.

---

## Architecture

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Recharts, Framer Motion (`frontend/`).
- **Backend:** FastAPI, Pydantic v2, Python 3.12 (`backend/app/main.py`).
- **Authentication:** PBKDF2-HMAC-SHA256 password hashing + signed HS256 **JWT** bearer tokens with database-backed session revocation on logout (`backend/app/auth/security.py`).
- **Database:** **SQLAlchemy 2.x ORM** + **Alembic** migrations supporting **PostgreSQL** in production (`DATABASE_URL`) and **SQLite** for local development (`backend/data/railguard.db`).
  - 15 normalized tables: `stations`, `trains`, `route_schedules`, `users`, `auth_sessions`, `simulation_scenarios`, `simulation_results`, `simulation_history`, `delay_predictions`, `delay_dna_records`, `recovery_plans`, `passenger_impact_records`, `what_if_results`, `incidents`, `model_metadata`.
- **Machine Learning:** Scikit-learn `RandomForestRegressor` (140 trees, `max_depth=12`) trained on a documented **synthetic** dataset (`backend/data/synthetic/corridor_delays.csv`, n=2,000) with chronological 80/20 split, `DummyRegressor` baseline comparison, dataset validation, persisted `.joblib` artifact loading, ensemble uncertainty bands, and local sensitivity explainability (`backend/app/ml/engine.py`).
- **Simulation & Digital Twin:** `NetworkX` 8-station corridor graph, deterministic + ML-blended delay propagation, Delay DNA fingerprinting, conflict detection, 5-strategy Recovery Decision Arena, and passenger fairness scoring (`backend/app/simulation/corridor.py`).

---

## Core API Endpoints (Swagger UI: `/docs`)

| Group | Method & Path | Description |
|---|---|---|
| **System** | `GET /api/health` | Service status, data mode, and active DB dialect |
| **Auth** | `POST /api/auth/signup`, `/login`, `/logout`, `/forgot-password`, `GET /api/auth/me` | JWT authentication & account management |
| **Corridor** | `GET /api/stations`, `/api/stations/{code}`, `/api/trains`, `/api/trains/search?q=`, `/api/trains/{id}`, `/api/routes` | Stations, train search, details & route schedules |
| **Dashboard** | `GET /api/dashboard/summary` | Real DB record counts, latest runs, DB dialect & model summary |
| **ML & XAI** | `GET /api/model/metrics`, `/api/model/validation`, `/api/model/features` | Honest synthetic-model metrics, validation report & feature importances |
| **ML Predict** | `POST /api/predict` (alias `/api/explain`), `GET /api/predictions/history` | Delay prediction with uncertainty & persisted history |
| **Simulation** | `POST /api/ripple` (`/api/recovery`), `/api/simulate`, `/api/demo/fog-ripple`, `/api/what-if` | Digital Twin, multi-station propagation & what-if scenarios |
| **History & Plans** | `GET /api/simulation/history`, `/api/delay-dna/history`, `/api/what-if/history`, `/api/recovery/plans` | Persisted analysis & recovery plan records |
| **Passenger Impact** | `POST /api/passenger-impact`, `GET /api/passenger-impact/history` | Passenger-minutes & fairness calculations |
| **Conflicts & Incidents** | `POST /api/conflicts`, `POST /api/incident`, `GET /api/incidents`, `POST /api/incidents/{id}/resolve` | Separate non-ML incident tracking (`ml_model_used: false`) |

---

## Local Setup & Testing (Windows PowerShell)

### 1. Backend (FastAPI + SQLAlchemy + Alembic + ML)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
alembic upgrade head
pytest -v
uvicorn app.main:app --reload --port 8000
```
- Swagger UI: `http://127.0.0.1:8000/docs`
- Default local database: SQLite at `backend/data/railguard.db` (set `DATABASE_URL` in `.env` to use PostgreSQL locally).

### 2. Frontend (React + TypeScript + Vite + Tailwind)
```powershell
cd frontend
npm install
copy .env.example .env
npm run build
npm run dev
```
- Open `http://localhost:5173`, create an account or sign in, and click **Run OPERATION: THE FOG RIPPLE**.

---

## Deployment Guide (Render + PostgreSQL + Vercel)

### Backend + PostgreSQL on Render
1. Push this repository to GitHub (`main` branch). Do **not** commit `.env` files or secrets.
2. In [Render](https://render.com), choose **New → Blueprint** and select `render.yaml`.
   - Provisions a managed PostgreSQL database (`railguard-postgres`).
   - Runs `alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT` inside `backend/`.
   - Automatically injects `DATABASE_URL` and generates `JWT_SECRET_KEY`.
3. Copy the deployed backend URL (e.g., `https://railguard-ai-backend.onrender.com`).

### Frontend on Vercel
1. Import the GitHub repository in [Vercel](https://vercel.com) with **Root Directory** set to `frontend`.
2. Add Environment Variable: `VITE_API_BASE_URL=https://railguard-ai-backend.onrender.com`.
3. Deploy and copy your Vercel URL (e.g., `https://railguard-ai.vercel.app`).
4. On Render, update `ALLOWED_ORIGINS=https://railguard-ai.vercel.app,http://localhost:5173`.
5. Verify `GET https://railguard-ai-backend.onrender.com/api/health` shows `"dialect": "postgresql"`.

---

## Hackathon Demo Workflow
1. **Sign Up / Login** → demonstrates PBKDF2 hashing + HS256 JWT auth persisted in DB.
2. **Dashboard** → shows live DB counts (`stations`, `trains`, `simulations`), corridor status, and `SIMULATION MODE` badge.
3. **Train Search & Tracking** → search `12727` or `Passenger` and switch active corridor train.
4. **Digital Twin (`OPERATION: THE FOG RIPPLE`)** → inject 25 min fog delay at Duvvada (`DVD`) and inspect station-by-station propagation to Rajahmundry (`RJY`).
5. **AI Delay Analysis & Explainable AI** → show `RandomForestRegressor` prediction, uncertainty band, and local feature sensitivity.
6. **Delay DNA** → show unique generated fingerprint ID and bottleneck/recovery station breakdown.
7. **What-If Simulator & Recovery Decision Arena** → compare 5 recovery strategies, adjust weights, and inspect passenger fairness.

---

## Documentation
- [Architecture](file:///c:/Users/RUKSAR%20BEGUM/OneDrive/Desktop/Spark%20squad/docs/architecture.md)
- [Synthetic Dataset](file:///c:/Users/RUKSAR%20BEGUM/OneDrive/Desktop/Spark%20squad/docs/dataset.md)
- [API Reference](file:///c:/Users/RUKSAR%20BEGUM/OneDrive/Desktop/Spark%20squad/docs/api.md)
- [Limitations](file:///c:/Users/RUKSAR%20BEGUM/OneDrive/Desktop/Spark%20squad/docs/limitations.md)
- [Demo & Judge Q&A](file:///c:/Users/RUKSAR%20BEGUM/OneDrive/Desktop/Spark%20squad/docs/judge_questions.md)
