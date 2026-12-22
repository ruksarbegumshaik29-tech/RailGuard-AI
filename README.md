# RAILGUARD AI — IGNITE 2026

> **"Predict the Delay. Explain the Cause. Trace the Ripple. Recover the Journey."**

**SIMULATION MODE — NOT LIVE RAILWAY DATA.** RAILGUARD AI is an explainable, simulation-driven railway intelligence prototype for the 8-station Andhra Pradesh corridor (**Visakhapatnam → Rajahmundry**, 201 km) with 2 simulated trains (`12727 Godavari Express` and `17240 VSKP-RJY Passenger`).

---

## Core Capabilities
1. **Explainable AI-Based Delay Analysis** (`RandomForestRegressor` + local sensitivity + rule-based domain context + `DummyRegressor` baseline).
2. **Multi-Station Delay Propagation & Recovery Prediction** (`NetworkX` 8-station route graph + recovery slack formula).
3. **Delay DNA Fingerprint** (unique propagation signature generated dynamically per simulation).
4. **Railway Digital Twin & What-If Scenario Arena** (live parameter controls + counterfactual presets).
5. **Recovery Decision Arena & Passenger Fairness Engine** (5 simulation-only strategies scored dynamically with configurable weights).
6. **Prototype Conflict Monitor & Separate Incident Management** (accidents/obstructions isolated outside ML with `ml_model_used: false`).

---

## Local Setup & Testing (Windows PowerShell)

### 1. Backend (Python 3.12 + FastAPI + SQLite)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
pytest -v
uvicorn app.main:app --reload --port 8000
```
Swagger UI: `http://127.0.0.1:8000/docs`

### 2. Frontend (React + TypeScript + Vite + Tailwind + Recharts)
```powershell
cd frontend
npm install
npm run build
npm run dev
```
Open `http://localhost:5173` and click **Run OPERATION: THE FOG RIPPLE**.

---

## Deployment Workflow (Render + Vercel)

1. **GitHub Push:**
   ```powershell
   git init
   git add .
   git commit -m "feat: complete RAILGUARD AI IGNITE 2026 MVP"
   git branch -M main
   git remote add origin https://github.com/<your-username>/railguard-ai.git
   git push -u origin main
   ```
2. **Deploy Backend on Render:**
   - Connect your GitHub repo on [Render](https://render.com) using `render.yaml` (Root Directory: `backend`, Build: `pip install -r requirements.txt`, Start: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`).
   - Copy your Render URL (e.g. `https://railguard-ai-backend.onrender.com`).
3. **Deploy Frontend on Vercel:**
   - Import the repo on [Vercel](https://vercel.com) with Root Directory `frontend`.
   - Add Environment Variable: `VITE_API_BASE_URL=https://railguard-ai-backend.onrender.com`.
   - Deploy and copy your Vercel URL (e.g. `https://railguard-ai.vercel.app`).
4. **Configure CORS & Verify:**
   - On Render, set `ALLOWED_ORIGINS=https://railguard-ai.vercel.app`.
   - Verify `https://railguard-ai-backend.onrender.com/api/health` and test a prediction from the live Vercel dashboard.

---

## Documentation
- [Architecture](file:///c:/Users/RUKSAR%20BEGUM/OneDrive/Desktop/Spark%20squad/docs/architecture.md)
- [Synthetic Dataset](file:///c:/Users/RUKSAR%20BEGUM/OneDrive/Desktop/Spark%20squad/docs/dataset.md)
- [API Reference](file:///c:/Users/RUKSAR%20BEGUM/OneDrive/Desktop/Spark%20squad/docs/api.md)
- [Limitations](file:///c:/Users/RUKSAR%20BEGUM/OneDrive/Desktop/Spark%20squad/docs/limitations.md)
- [Demo & Judge Q&A](file:///c:/Users/RUKSAR%20BEGUM/OneDrive/Desktop/Spark%20squad/docs/judge_questions.md)
