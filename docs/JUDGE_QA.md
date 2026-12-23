# RailGuard AI — Judge Q&A Prep

### 1. Is this connected to live Indian Railways data?
**No — and we never claim it is.** Every screen and API response carries `SIMULATION MODE — NOT LIVE RAILWAY DATA`. The corridor (`VSKP → RJY`), train timetables, passenger counts, and `n=2,000` training dataset are documented synthetic/simulated data designed to prove the end-to-end architecture responsibly.

### 2. Are your ML predictions and metrics real or hardcoded?
**Real.** Every call to `/api/predict` runs our scikit-learn `RandomForestRegressor` (140 trees, `max_depth=12`) loaded from `railguard_rf_v1.joblib`. Verified held-out chronological 80/20 test metrics are `R² = 0.9663`, `MAE = 1.73 min`, `RMSE = 2.19 min`, compared against `DummyRegressor` (`MAE = 9.54 min`, `RMSE = 12.04 min`). Multi-station propagation blends **55% ML output + 45% deterministic recovery-buffer formula**.

### 3. Why is the R² so high (0.9663)?
Because the model is trained on a **synthetic** dataset generated with structured physics/delay rules and realistic noise (`σ = 1.4 min`). We explicitly disclose that real-world Indian Railways data would have higher noise and lower R² due to unmodeled operational disruptions.

### 4. Does your model predict train accidents?
**No.** Accidents, track obstructions, and signal failures are safety-critical rare events outside our ML scope. We handle them strictly in a separate manual **Incident Management** workflow (`/api/incidents`) with `ml_model_used: false` and mandatory human assessment flags.

### 5. How is data persisted and ready for production?
Through **SQLAlchemy 2.x ORM** and **Alembic migrations** (`0001_initial_schema`, `0002_add_railway_routes`) across 16 normalized tables. Locally it uses SQLite (`backend/data/railguard.db`); in production it switches to managed **PostgreSQL** via `DATABASE_URL` (`render.yaml`).

### 6. How do you secure authentication and secrets?
Passwords use **PBKDF2-HMAC-SHA256** (200,000 iterations + random 16-byte salt). Login issues signed **HS256 JWT** bearer tokens with expiration and DB-backed revocation on logout. Secrets (`JWT_SECRET_KEY`, `DATABASE_URL`, `ALLOWED_ORIGINS`) come solely from environment variables — zero secrets are committed.

### 7. What would it take to deploy this with real railways?
Replacing the synthetic generator with authorized NTES/FOIS historical feeds, recalibrating the model on real corridor delays, adding network-wide junction graphs, and keeping human controllers firmly in the loop as decision support.
