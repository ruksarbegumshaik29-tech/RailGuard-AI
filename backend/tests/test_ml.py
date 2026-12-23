"""Dedicated unit & integration tests for RailGuard AI ML pipeline."""

from __future__ import annotations

import json
import pandas as pd
import pytest

from app.ml.engine import (
    FEATURE_COLUMNS,
    MODEL_ARTIFACT_PATH,
    MODEL_METADATA_PATH,
    SYNTHETIC_CSV_PATH,
    ml_engine,
    validate_dataset,
)
from app.schemas.models import PredictRequest, RippleRequest
from app.simulation.corridor import propagate_journey


def test_dataset_file_and_validation_pass():
    assert SYNTHETIC_CSV_PATH.exists()
    df = pd.read_csv(SYNTHETIC_CSV_PATH)
    report = validate_dataset(df)
    assert report["valid"] is True
    assert report["is_synthetic"] is True
    assert report["missing_values"] == 0
    assert report["feature_count"] == len(FEATURE_COLUMNS)


def test_dataset_validation_rejects_bad_data():
    df = pd.read_csv(SYNTHETIC_CSV_PATH).head(150).copy()

    bad_missing = df.copy()
    bad_missing.loc[0, "previous_delay_min"] = None
    with pytest.raises(ValueError, match="missing values"):
        validate_dataset(bad_missing)

    bad_target = df.copy()
    bad_target.loc[0, "next_station_delay_min"] = -5.0
    with pytest.raises(ValueError, match="negative values"):
        validate_dataset(bad_target)

    bad_fog = df.copy()
    bad_fog.loc[0, "fog_severity"] = 1.5
    with pytest.raises(ValueError, match="Invalid feature ranges"):
        validate_dataset(bad_fog)


def test_artifacts_and_metadata_saved():
    assert MODEL_ARTIFACT_PATH.exists()
    assert MODEL_METADATA_PATH.exists()
    meta = json.loads(MODEL_METADATA_PATH.read_text(encoding="utf-8"))
    assert meta["is_synthetic_dataset"] is True
    assert meta["feature_columns"] == FEATURE_COLUMNS
    assert "mae_min" in meta["metrics"]
    assert "r2_score" in meta["metrics"]


def test_model_beats_dummy_baseline_on_test_split():
    m = ml_engine.metrics
    assert m.train_size == 1600
    assert m.test_size == 400
    assert m.r2_score > 0.85
    assert m.mae_min < m.baseline_dummy_mae_min
    assert m.rmse_min < m.baseline_dummy_rmse_min


def test_preprocessing_and_non_hardcoded_predictions():
    low_req = PredictRequest(
        train_id="12727_GODAVARI_EXP",
        station_code="DVD",
        previous_delay_min=5.0,
        weather_category="Clear",
        rainfall_mm=0.0,
        fog_severity=0.0,
        scheduled_travel_time_min=18.0,
        actual_simulated_travel_time_min=18.0,
    )
    high_req = PredictRequest(
        train_id="12727_GODAVARI_EXP",
        station_code="DVD",
        previous_delay_min=45.0,
        weather_category="Fog",
        rainfall_mm=0.0,
        fog_severity=0.9,
        scheduled_travel_time_min=18.0,
        actual_simulated_travel_time_min=26.0,
    )
    row = ml_engine._request_to_row(low_req)
    assert list(row.columns) == FEATURE_COLUMNS

    low_res = ml_engine.predict(low_req)
    high_res = ml_engine.predict(high_req)
    assert high_res.predicted_next_delay_min > low_res.predicted_next_delay_min
    assert low_res.uncertainty_std_min >= 0.0
    assert len(low_res.confidence_interval_min) == 2
    assert sum(low_res.model_metrics.feature_importances.values()) > 99.0


def test_multi_station_propagation_responds_to_what_if_weather():
    clear_journey, _ = propagate_journey(
        RippleRequest(
            train_id="12727_GODAVARI_EXP",
            start_station_code="DVD",
            initial_delay_min=15.0,
            weather_category="Clear",
            rainfall_mm=0.0,
            fog_severity=0.0,
        )
    )
    fog_journey, _ = propagate_journey(
        RippleRequest(
            train_id="12727_GODAVARI_EXP",
            start_station_code="DVD",
            initial_delay_min=15.0,
            weather_category="Fog",
            rainfall_mm=0.0,
            fog_severity=0.9,
        )
    )
    assert len(clear_journey) == 8
    assert len(fog_journey) == 8
    assert fog_journey[-1].predicted_delay_min > clear_journey[-1].predicted_delay_min
