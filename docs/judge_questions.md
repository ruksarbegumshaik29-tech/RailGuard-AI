# RAILGUARD AI — Judge Q&A Guide

1. **What makes RAILGUARD AI unique?**
   It unifies Explainable AI delay prediction, a dynamic **Delay DNA Fingerprint**, **Recovery Window Intelligence**, a **Counterfactual What-If Arena**, and a **Passenger Fairness Engine** in one connected Digital Twin.
2. **Is the ML model actually trained?**
   Yes—`RandomForestRegressor` (140 trees) is trained on a 2,000-row chronological synthetic dataset, serialized with `joblib`, and evaluated with real MAE, RMSE, R², and `DummyRegressor` baseline comparison.
3. **Does it use live railway data or predict accidents?**
   No. Every screen displays `SIMULATION MODE — NOT LIVE RAILWAY DATA`, and accidents/obstructions are isolated in a manual Incident Management module (`ml_model_used: false`).
4. **How is Passenger Fairness calculated?**
   `Passenger-minutes lost = Sum(affected passengers × delay minutes)` across both trains and all 8 stations, combined with a fairness score that penalizes both total delay burden and lopsided train impact.
5. **How can it scale in the future?**
   By connecting the same FastAPI + NetworkX architecture to authorized historical NTES/CRIS feeds, expanding the station graph, and backing SQLite with PostgreSQL.
