"""
RAILGUARD AI - Machine Learning & Explainable AI Engine.

SIMULATION-TRAINED ML MODEL:
Trains a Scikit-learn RandomForestRegressor on a documented synthetic dataset
to predict next-station delay in minutes. Compares against a DummyRegressor
baseline, prevents data leakage via chronological split, and provides
local sensitivity + feature importance explanations.
"""

from __future__ import annotations

from pathlib import Path
from typing import Dict, List
import joblib
import numpy as np
import pandas as pd
from sklearn.dummy import DummyRegressor
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

from ..schemas.models import (
    FactorContribution,
    ModelMetricsResponse,
    PredictRequest,
    PredictResponse,
)

DATA_MODE_LABEL = "SIMULATION MODE — NOT LIVE RAILWAY DATA"
MODEL_LABEL = "SIMULATION-TRAINED ML MODEL"
DATASET_LABEL = "Documented Synthetic Corridor Dataset (VSKP-RJY, n=2000)"

WEATHER_MAP = {"Clear": 0, "Rain": 1, "Fog": 2, "Storm": 3}
TIME_MAP = {"Morning": 0, "Afternoon": 1, "Evening": 2, "Night": 3}
DAY_MAP = {"Weekday": 0, "Weekend": 1}

FEATURE_COLUMNS = [
    "previous_delay_min",
    "weather_code",
    "rainfall_mm",
    "fog_severity",
    "scheduled_travel_time_min",
    "actual_simulated_travel_time_min",
    "halt_duration_min",
    "recovery_buffer_min",
    "time_code",
    "day_code",
]

FEATURE_LABELS = {
    "previous_delay_min": "Previous Station Delay",
    "weather_code": "Weather Category",
    "rainfall_mm": "Rainfall Assumption (mm)",
    "fog_severity": "Fog Severity (0-1)",
    "scheduled_travel_time_min": "Scheduled Travel Time",
    "actual_simulated_travel_time_min": "Simulated Travel Time",
    "halt_duration_min": "Scheduled Halt Duration",
    "recovery_buffer_min": "Recovery Buffer",
    "time_code": "Time of Travel",
    "day_code": "Day of Week",
}

MODEL_LIMITATIONS = [
    "Trained on a synthetic dataset (SIMULATION-TRAINED ML MODEL); does not represent live Indian Railways performance.",
    "Feature importance shows statistical association within the synthetic model, not real-world physical causation.",
    "Accidents, signal failures, and track obstructions are excluded from the model and handled manually.",
    "Assumes single-corridor conditions (Visakhapatnam to Rajahmundry) without network-wide junction knock-ons.",
]

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
SYNTHETIC_CSV_PATH = ROOT_DIR / "data" / "synthetic" / "corridor_delays.csv"
MODEL_ARTIFACT_PATH = ROOT_DIR / "trained_models" / "railguard_rf_v1.joblib"


def generate_synthetic_dataset(n_samples: int = 2000, seed: int = 2026) -> pd.DataFrame:
    """Generate a reproducible synthetic railway delay dataset in chronological order."""
    rng = np.random.default_rng(seed)

    weathers = rng.choice(["Clear", "Rain", "Fog", "Storm"], size=n_samples, p=[0.45, 0.25, 0.20, 0.10])
    times = rng.choice(["Morning", "Afternoon", "Evening", "Night"], size=n_samples, p=[0.30, 0.25, 0.30, 0.15])
    days = rng.choice(["Weekday", "Weekend"], size=n_samples, p=[0.72, 0.28])

    prev_delay = rng.gamma(shape=2.1, scale=8.5, size=n_samples).clip(0, 120)
    sched_travel = rng.uniform(14.0, 46.0, size=n_samples)
    halt_dur = rng.choice([1.0, 2.0, 3.0, 5.0, 8.0], size=n_samples, p=[0.15, 0.40, 0.20, 0.15, 0.10])
    rec_buffer = rng.uniform(1.0, 5.5, size=n_samples)

    rainfall = np.where(
        weathers == "Storm", rng.uniform(35, 95, n_samples),
        np.where(weathers == "Rain", rng.uniform(10, 40, n_samples), 0.0)
    )
    fog_sev = np.where(
        weathers == "Fog", rng.uniform(0.45, 0.95, n_samples),
        np.where(weathers == "Storm", rng.uniform(0.15, 0.40, n_samples), 0.0)
    )

    weather_extra = (
        np.where(weathers == "Fog", fog_sev * 9.5, 0.0)
        + np.where(weathers == "Rain", rainfall * 0.14, 0.0)
        + np.where(weathers == "Storm", 8.0 + rainfall * 0.10, 0.0)
    )
    time_extra = np.array([{"Morning": 2.0, "Afternoon": 0.8, "Evening": 3.0, "Night": 0.3}[t] for t in times])
    day_extra = np.array([1.2 if d == "Weekday" else -0.4 for d in days])

    actual_travel = sched_travel + weather_extra * 0.65 + rng.normal(0.5, 1.2, n_samples).clip(0, 25)
    travel_overrun = np.maximum(0.0, actual_travel - sched_travel)

    # Next-station delay target with realistic recovery buffer absorption
    effective_recovery = np.where(prev_delay > 2.0, rec_buffer * 0.85 + halt_dur * 0.18, 0.0)
    noise = rng.normal(0.0, 1.4, size=n_samples)

    next_delay = np.maximum(
        0.0,
        prev_delay + travel_overrun * 0.60 + weather_extra * 0.35 + time_extra + day_extra - effective_recovery + noise,
    ).clip(0.0, 180.0)

    df = pd.DataFrame(
        {
            "sample_index": np.arange(n_samples),
            "previous_delay_min": np.round(prev_delay, 2),
            "weather_category": weathers,
            "weather_code": [WEATHER_MAP[w] for w in weathers],
            "rainfall_mm": np.round(rainfall, 1),
            "fog_severity": np.round(fog_sev, 2),
            "scheduled_travel_time_min": np.round(sched_travel, 1),
            "actual_simulated_travel_time_min": np.round(actual_travel, 1),
            "halt_duration_min": halt_dur,
            "recovery_buffer_min": np.round(rec_buffer, 2),
            "time_of_travel": times,
            "time_code": [TIME_MAP[t] for t in times],
            "day_of_week": days,
            "day_code": [DAY_MAP[d] for d in days],
            "next_station_delay_min": np.round(next_delay, 2),
        }
    )

    SYNTHETIC_CSV_PATH.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(SYNTHETIC_CSV_PATH, index=False)
    return df


class MLEngine:
    def __init__(self) -> None:
        self.model: RandomForestRegressor
        self.metrics: ModelMetricsResponse
        self.train_medians: Dict[str, float] = {}
        self._train_and_evaluate()

    def _train_and_evaluate(self) -> None:
        df = generate_synthetic_dataset()
        X = df[FEATURE_COLUMNS]
        y = df["next_station_delay_min"]

        # Chronological 80/20 split to prevent future leakage
        split_idx = int(len(df) * 0.80)
        X_train, X_test = X.iloc[:split_idx], X.iloc[split_idx:]
        y_train, y_test = y.iloc[:split_idx], y.iloc[split_idx:]

        self.train_medians = {col: float(X_train[col].median()) for col in FEATURE_COLUMNS}

        dummy = DummyRegressor(strategy="mean")
        dummy.fit(X_train, y_train)
        dummy_preds = dummy.predict(X_test)
        dummy_mae = float(mean_absolute_error(y_test, dummy_preds))
        dummy_rmse = float(np.sqrt(mean_squared_error(y_test, dummy_preds)))

        rf = RandomForestRegressor(
            n_estimators=140,
            max_depth=12,
            min_samples_leaf=3,
            random_state=2026,
            n_jobs=-1,
        )
        rf.fit(X_train, y_train)
        preds = rf.predict(X_test)

        mae = float(mean_absolute_error(y_test, preds))
        rmse = float(np.sqrt(mean_squared_error(y_test, preds)))
        r2 = float(r2_score(y_test, preds))

        importances = {
            FEATURE_LABELS[col]: round(float(imp * 100.0), 2)
            for col, imp in zip(FEATURE_COLUMNS, rf.feature_importances_)
        }

        MODEL_ARTIFACT_PATH.parent.mkdir(parents=True, exist_ok=True)
        joblib.dump(rf, MODEL_ARTIFACT_PATH)

        self.model = rf
        self.metrics = ModelMetricsResponse(
            model_name="RandomForestRegressor (140 trees, max_depth=12)",
            model_label=MODEL_LABEL,
            dataset_label=DATASET_LABEL,
            dataset_size=len(df),
            train_size=len(X_train),
            test_size=len(X_test),
            split_method="Chronological 80/20 Split (No Data Leakage)",
            mae_min=round(mae, 2),
            rmse_min=round(rmse, 2),
            r2_score=round(r2, 4),
            baseline_dummy_mae_min=round(dummy_mae, 2),
            baseline_dummy_rmse_min=round(dummy_rmse, 2),
            feature_importances=importances,
            limitations=MODEL_LIMITATIONS,
        )

    def _request_to_row(self, req: PredictRequest) -> pd.DataFrame:
        return pd.DataFrame(
            [
                {
                    "previous_delay_min": req.previous_delay_min,
                    "weather_code": WEATHER_MAP[req.weather_category],
                    "rainfall_mm": req.rainfall_mm,
                    "fog_severity": req.fog_severity,
                    "scheduled_travel_time_min": req.scheduled_travel_time_min,
                    "actual_simulated_travel_time_min": req.actual_simulated_travel_time_min,
                    "halt_duration_min": req.halt_duration_min,
                    "recovery_buffer_min": req.recovery_buffer_min,
                    "time_code": TIME_MAP[req.time_of_travel],
                    "day_code": DAY_MAP[req.day_of_week],
                }
            ]
        )

    def predict(self, req: PredictRequest) -> PredictResponse:
        row = self._request_to_row(req)
        tree_preds = np.array([tree.predict(row.values)[0] for tree in self.model.estimators_])

        pred_mean = round(float(np.mean(tree_preds)), 1)
        std_dev = round(float(np.std(tree_preds)), 2)
        low_ci = round(max(0.0, float(np.percentile(tree_preds, 15))), 1)
        high_ci = round(float(np.percentile(tree_preds, 85)), 1)
        delay_change = round(pred_mean - req.previous_delay_min, 1)

        factors = self._local_explain(req, row, pred_mean)
        direction = "increase" if delay_change > 0.3 else "recover" if delay_change < -0.3 else "remain stable"

        explanation = (
            f"At {req.station_code}, {req.train_id} enters with {req.previous_delay_min:.1f} min delay "
            f"under {req.weather_category} (rainfall={req.rainfall_mm:.0f}mm, fog={req.fog_severity:.2f}). "
            f"The simulation-trained RandomForestRegressor predicts {pred_mean:.1f} min delay at the next station "
            f"({abs(delay_change):.1f} min {direction}; ensemble std ±{std_dev:.1f} min)."
        )

        return PredictResponse(
            data_mode=DATA_MODE_LABEL,
            model_name=self.metrics.model_name,
            model_label=MODEL_LABEL,
            train_id=req.train_id,
            station_code=req.station_code,
            predicted_next_delay_min=pred_mean,
            delay_change_min=delay_change,
            uncertainty_std_min=std_dev,
            confidence_interval_min=[low_ci, high_ci],
            prediction_explanation=explanation,
            contributing_factors=factors,
            model_metrics=self.metrics,
            limitations=MODEL_LIMITATIONS,
        )

    def _local_explain(
        self, req: PredictRequest, row: pd.DataFrame, pred_mean: float
    ) -> List[FactorContribution]:
        """Compute local feature sensitivity by comparing each feature to a neutral baseline."""
        neutral_vals = {
            "previous_delay_min": 0.0,
            "weather_code": 0,
            "rainfall_mm": 0.0,
            "fog_severity": 0.0,
            "scheduled_travel_time_min": req.scheduled_travel_time_min,
            "actual_simulated_travel_time_min": req.scheduled_travel_time_min,
            "halt_duration_min": 2.0,
            "recovery_buffer_min": 0.0,
            "time_code": 3,
            "day_code": 1,
        }

        input_display = {
            "previous_delay_min": f"{req.previous_delay_min:.1f} min",
            "weather_code": req.weather_category,
            "rainfall_mm": f"{req.rainfall_mm:.1f} mm",
            "fog_severity": f"{req.fog_severity:.2f}",
            "scheduled_travel_time_min": f"{req.scheduled_travel_time_min:.1f} min",
            "actual_simulated_travel_time_min": f"{req.actual_simulated_travel_time_min:.1f} min",
            "halt_duration_min": f"{req.halt_duration_min:.1f} min",
            "recovery_buffer_min": f"{req.recovery_buffer_min:.1f} min",
            "time_code": req.time_of_travel,
            "day_code": req.day_of_week,
        }

        contributions: List[FactorContribution] = []
        for col in FEATURE_COLUMNS:
            perturbed = row.copy()
            perturbed[col] = neutral_vals[col]
            baseline_pred = float(self.model.predict(perturbed)[0])
            local_impact = round(pred_mean - baseline_pred, 2)
            label = FEATURE_LABELS[col]
            imp_pct = self.metrics.feature_importances.get(label, 0.0)

            if col == "recovery_buffer_min" and req.recovery_buffer_min > 0:
                text = f"Recovery buffer of {req.recovery_buffer_min:.1f} min shifts model output by {local_impact:+.2f} min."
            elif col == "actual_simulated_travel_time_min":
                overrun = req.actual_simulated_travel_time_min - req.scheduled_travel_time_min
                text = f"Simulated travel time ({req.actual_simulated_travel_time_min:.1f}m vs {req.scheduled_travel_time_min:.1f}m sched, {overrun:+.1f}m overrun) shifts prediction by {local_impact:+.2f} min."
            else:
                text = f"Setting {label} to '{input_display[col]}' shifts the model prediction by {local_impact:+.2f} min relative to neutral baseline."

            contributions.append(
                FactorContribution(
                    factor=label,
                    input_value=input_display[col],
                    global_importance_pct=imp_pct,
                    local_impact_min=local_impact,
                    attribution_type="Model Feature Importance + Local Sensitivity",
                    explanation=text,
                )
            )

        # Add rule-based domain context note (clearly labelled)
        contributions.append(
            FactorContribution(
                factor="Corridor Segment Context",
                input_value=f"Station {req.station_code}",
                global_importance_pct=0.0,
                local_impact_min=0.0,
                attribution_type="Rule-Based Domain Context",
                explanation="Rule-based context: Junctions with loop lines (DVD, TUNI, SLO) allow overtake/holding recovery in the Digital Twin.",
            )
        )

        return sorted(contributions, key=lambda c: abs(c.local_impact_min), reverse=True)


ml_engine = MLEngine()
