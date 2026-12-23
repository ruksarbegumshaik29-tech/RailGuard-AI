# RailGuard AI — Hackathon Demo Script

**Tagline:** *"Predict the Delay. Explain the Cause. Trace the Ripple. Recover the Journey."*  
**Total Time:** ~4–5 minutes  
**Important Framing:** State clearly up front that this is **SIMULATION MODE — NOT LIVE RAILWAY DATA**.

## Step-by-Step Walkthrough

1. **Login / Signup (20 sec)**
   - Show the ice-blue Auth screen, sign in (or register a new account).
   - Point out PBKDF2 password hashing + HS256 JWT authentication stored safely in DB.

2. **Dashboard Overview (30 sec)**
   - Show the top KPIs (`2` trains, current/predicted delay) and the live **Database & ML Summary strip** fetched from `/api/dashboard/summary` (shows active DB dialect, table count, simulation count, prediction count, R², and MAE).

3. **Train Search & Tracking (30 sec)**
   - Search `12727` or `Passenger` (hits live `GET /api/trains/search`).
   - Switch trains and show the simulated telemetry updating across the corridor.

4. **Digital Twin — `OPERATION: THE FOG RIPPLE` (60 sec)**
   - Open **Railway Digital Twin** and click **Run Digital Twin** / **Animate Train**.
   - Show the `VSKP → DVD → AKP → YLM → TUNI → ANV → SLO → RJY` schematic with 25 min fog delay injected at `DVD`.
   - Click station nodes to inspect arrival, recovery buffer, and delay delta.

5. **AI Delay Analysis & Explainable AI (60 sec)**
   - Click **Run ML Prediction** (calls `POST /api/predict` → `RandomForestRegressor`).
   - Show predicted delay in minutes, 140-tree uncertainty interval, local sensitivity chart, ML vs deterministic baseline comparison, and **Persisted ML Prediction History** table.

6. **Delay DNA (30 sec)**
   - Show the dynamically generated fingerprint ID (`DNA-...`), propagation intensity score, bottlenecks, recovery stations, and persisted `/api/delay-dna/history` records.

7. **Multi-Station Prediction & Recovery Prediction (30 sec)**
   - Show station-by-station delay table and runtime slack recovery windows.

8. **What-If Simulator (30 sec)**
   - Click a preset (e.g. **Heavy Rain** or **Reduced Buffer**) to trigger `POST /api/what-if`, persisting deltas into `what_if_results`.

9. **Recovery Decision Arena & Passenger Impact (45 sec)**
   - Compare all 5 strategies ranked dynamically by configurable weights.
   - Show **Passenger Impact**: passenger-minutes lost and fairness score (clearly labeled synthetic assumptions).

10. **API Docs Bonus (15 sec)**
    - Open `http://127.0.0.1:8000/docs` to show live Swagger UI and all 20+ documented FastAPI endpoints.
