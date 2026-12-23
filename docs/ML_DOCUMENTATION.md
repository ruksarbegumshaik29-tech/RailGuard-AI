# RailGuard AI — Machine Learning Documentation

See also [dataset.md](file:///c:/Users/RUKSAR%20BEGUM/OneDrive/Desktop/Spark%20squad/docs/dataset.md) for the concise feature table.

> **Disclaimer:** `SIMULATION-TRAINED ML MODEL`. Trained on a synthetic corridor dataset (`n=2,000`), not live Indian Railways historical records.

## Pipeline Summary
- **Data File:** `backend/data/synthetic/corridor_delays.csv` (`seed=2026`, 2,000 rows, 10 features, 0 missing values, 0 duplicates).
- **Algorithm:** `RandomForestRegressor(n_estimators=140, max_depth=12, min_samples_leaf=3, random_state=2026)`.
- **Validation:** Chronological `80/20` split (`1,600` train / `400` held-out test) to prevent leakage.
- **Baseline Comparison:** `DummyRegressor(strategy="mean")` evaluated on the exact same test split.
- **Artifacts:**
  - `backend/trained_models/railguard_rf_v1.joblib`
  - `backend/trained_models/railguard_rf_v1_metadata.json`

## Verified Held-Out Test Metrics
| Metric | RandomForestRegressor | DummyRegressor Baseline |
|---|---|---|
| **R² Score** | `0.9663` | — |
| **MAE** | `1.73 min` | `9.54 min` |
| **RMSE** | `2.19 min` | `12.04 min` |

## Explainability Approach
1. **Global Feature Importance:** Percentage contribution from scikit-learn `feature_importances_` (led by Previous Station Delay `92.05%`, Weather Category `2.64%`, Rainfall `1.90%`, Fog Severity `1.71%`, Recovery Buffer `0.83%`).
2. **Local Sensitivity:** Perturbs each input feature to a neutral baseline and measures prediction shift in minutes.
3. **Ensemble Uncertainty:** Computes per-tree prediction standard deviation and 15th–85th percentile interval across all 140 trees.
4. **Domain Context Note:** Clearly labeled rule-based context highlighting loop-line stations (`DVD`, `TUNI`, `SLO`).

## Retraining Command
```powershell
cd backend
python scripts/train_model.py
# Or regenerate the synthetic dataset first:
python scripts/train_model.py --regenerate-data
```

## Testing Coverage (`backend/tests/test_ml.py`)
6 automated tests verify: dataset schema & validation, rejection of missing/negative/out-of-range values, artifact & metadata persistence, beating `DummyRegressor`, non-hardcoded prediction sensitivity, and multi-station what-if weather response.
