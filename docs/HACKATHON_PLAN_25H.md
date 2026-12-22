# RAILGUARD AI — 25-Hour Hackathon Execution Plan

## Team Roles (4 Members)
- **M1 (AI/ML):** Synthetic dataset, `RandomForestRegressor`, MAE/RMSE/R², XAI explanations.
- **M2 (Railway Logic):** NetworkX 8-station corridor (`VSKP -> RJY`), delay propagation, recovery slack, conflict detection, 3-strategy Recovery Twin.
- **M3 (Frontend):** React + Vite + Tailwind + Recharts dashboard, Corridor Map, XAI panel, Recovery Twin charts, Emergency Panel.
- **M4 (Integration & Docs):** FastAPI + SQLite, pytest suite, GitHub PR merges, `README.md`, **OPERATION: THE FOG RIPPLE** demo & Judge Q&A.

---

## Hour-by-Hour Plan

| Hours | Milestone | M1 (AI/ML) | M2 (Railway Logic) | M3 (Frontend) | M4 (Integration) |
|---|---|---|---|---|---|
| **00–03** | Kickoff & Setup | Define 6 ML features & synthetic generator | Map 8 AP stations (`VSKP` to `RJY`) & 2 trains | Scaffold Vite + Tailwind + Recharts | Init GitHub repo, FastAPI skeleton, SQLite |
| **03–08** | Core Engines | Train `RandomForestRegressor`, compute MAE/RMSE/R² | Build NetworkX graph + multi-station propagation | Build `Header` & `DelayPredictor` UI | Wire `/api/predict-delay` & `/api/model/metrics` |
| **08–13** | Twin & Conflicts | Add factor-by-factor XAI impact breakdown | Add headway conflict detection & 3-strategy Recovery Twin | Build `CorridorMap` & `RecoveryTwin` charts | Wire `/api/simulate` & `/api/demo/fog-ripple` |
| **13–17** | Safety & Polish | Validate edge cases (0m delay, Storm, high slack) | Add passenger impact & non-ML emergency protocols | Build `EmergencyPanel` & error states | Wire SQLite emergency CRUD + `pytest` suite |
| **17–21** | Integration & Test | Freeze model & verify reproducible seed | Verify recovery math & conflict thresholds | End-to-end UI test against live FastAPI | Run full `pytest` + `npm run build` checks |
| **21–25** | Demo & Pitch | Prep XAI metric talking points | Prep Recovery Twin talking points | Polish demo button & visual hierarchy | Rehearse **OPERATION: THE FOG RIPPLE** + Q&A |
