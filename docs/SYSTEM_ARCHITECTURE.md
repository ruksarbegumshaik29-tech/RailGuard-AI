# RailGuard AI — System Architecture

> **SIMULATION MODE — NOT LIVE RAILWAY DATA.** All corridor movements, schedules, weather penalties, and training rows are simulated/synthetic.

## High-Level Architecture

```mermaid
flowchart LR
    User["Controller / Judge Browser"]
    FE["React 18 + TypeScript + Vite\n(Vercel)"]
    API["FastAPI Backend\nJWT + Pydantic v2\n(Render)"]
    ML["RandomForestRegressor\n140 trees • Joblib + Metadata"]
    SIM["Digital Twin Engine\nNetworkX 8-Station Graph"]
    ORM["SQLAlchemy 2.x ORM\n+ Alembic Migrations"]
    DB[("SQLite (Local)\nPostgreSQL (Prod)")]

    User --> FE
    FE -->|REST JSON + Bearer JWT| API
    API --> ML
    API --> SIM
    SIM --> ML
    API --> ORM
    ORM --> DB
```

## Layer Responsibilities

1. **Frontend (`frontend/`)**: React 18, TypeScript, Vite 7, Tailwind CSS, Recharts, Framer Motion.
   - Single typed API client (`src/services/api.ts`) using `VITE_API_BASE_URL`.
   - 11 active dashboard views covering Train Search, Digital Twin, AI Delay Analysis, Explainable AI, Delay DNA, Multi-Station Prediction, Recovery Prediction, What-If Simulator, Recovery Decision Arena, Passenger Impact, and Dashboard Overview.
   - Authentication screen (`AuthScreen.tsx`) with Signup, Login, Forgot Password, and JWT storage.
2. **Backend (`backend/app/main.py`)**: FastAPI 0.115.6 with `lifespan` startup initialization, Pydantic v2 validation, CORS via `ALLOWED_ORIGINS`, and OpenAPI/Swagger UI at `/docs`.
3. **Security & Auth (`backend/app/auth/security.py`)**: PBKDF2-HMAC-SHA256 password hashing (200k iterations, random 16-byte salt) + HS256 JWT tokens with DB-backed revocation in `auth_sessions`.
4. **ML Engine (`backend/app/ml/engine.py`)**: Validates synthetic dataset, loads `railguard_rf_v1.joblib` + `railguard_rf_v1_metadata.json`, predicts next-station delay with ensemble uncertainty (`std`, 15th–85th percentile CI), and computes local sensitivity explanations.
5. **Digital Twin Simulation (`backend/app/simulation/corridor.py`)**: Models `VSKP → DVD → AKP → YLM → TUNI → ANV → SLO → RJY` (201 km) with `NetworkX`, blending **55% ML output + 45% deterministic recovery-buffer formula**, computing Delay DNA, headway conflicts, 5 recovery strategies, and passenger fairness scores.
6. **Persistence (`backend/app/database/`)**: SQLAlchemy 2.x ORM (16 normalized tables) + Alembic migrations (`0001_initial_schema`, `0002_add_railway_routes`). Uses SQLite locally (`backend/data/railguard.db`) and PostgreSQL in production (`DATABASE_URL`).

## Request & Data Flow
1. User authenticates via `/api/auth/login` → receives HS256 JWT stored in browser storage and hashed in `auth_sessions`.
2. Protected API calls attach `Authorization: Bearer <jwt>`.
3. Backend validates payload with Pydantic, calls `MLEngine` and/or `corridor.py`, persists results via SQLAlchemy, and returns structured JSON.
4. Frontend updates KPIs, Recharts visualizations, corridor animations, and persisted history tables.
