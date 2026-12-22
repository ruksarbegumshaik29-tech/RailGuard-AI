# RAILGUARD AI — Architecture

```
React + TypeScript + Vite + Tailwind + Recharts (Vercel)
        │  HTTPS REST/JSON (VITE_API_BASE_URL)
        ▼
FastAPI + Pydantic + CORS (Render)
   ├── app/ml/engine.py          (Synthetic Dataset + RandomForestRegressor + DummyRegressor Baseline + XAI)
   ├── app/simulation/corridor.py(NetworkX 8-Station Graph + Ripple + Delay DNA + Recovery Arena + Fairness + Conflicts)
   └── app/database/db.py        (SQLite: stations, trains, simulation_scenarios, simulation_results, incidents, model_metadata, simulation_history)
```

## Persistent Storage Strategy for Production
For the hackathon prototype, SQLite (`backend/data/railguard.db`) stores seeded stations, trains, incidents, and simulation history. On Render free tier (ephemeral disk), the database re-seeds automatically on startup; for persistent production storage, attach a Render Persistent Disk mounted at `/opt/render/project/src/backend/data` or swap the connection layer to PostgreSQL.
