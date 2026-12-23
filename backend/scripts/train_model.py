"""Reproducible training & evaluation CLI for RailGuard AI RandomForestRegressor.

Usage (from backend/):
    python scripts/train_model.py
    python scripts/train_model.py --regenerate-data
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parent.parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.ml.engine import MODEL_ARTIFACT_PATH, MODEL_METADATA_PATH, SYNTHETIC_CSV_PATH, ml_engine


def main() -> None:
    parser = argparse.ArgumentParser(description="Retrain RailGuard AI synthetic delay prediction model.")
    parser.add_argument(
        "--regenerate-data",
        action="store_true",
        help="Regenerate the synthetic corridor dataset before training.",
    )
    args = parser.parse_args()

    print("=== RAILGUARD AI — ML TRAINING PIPELINE (SYNTHETIC DATA) ===")
    metrics = ml_engine.retrain(regenerate_data=args.regenerate_data)
    val = ml_engine.validation_report

    print(f"Dataset CSV:      {SYNTHETIC_CSV_PATH}")
    print(f"Synthetic Data:   {val['is_synthetic']}")
    print(f"Rows / Features:  {val['row_count']} / {val['feature_count']}")
    print(f"Missing / Dupes:  {val['missing_values']} / {val['duplicate_rows']}")
    print(f"Split Method:     {metrics.split_method} ({metrics.train_size} train / {metrics.test_size} test)")
    print(f"Model Artifact:   {MODEL_ARTIFACT_PATH}")
    print(f"Metadata JSON:    {MODEL_METADATA_PATH}")
    print("--- Verified Held-Out Test Metrics ---")
    print(f"R² Score:         {metrics.r2_score}")
    print(f"MAE (RF / Dummy): {metrics.mae_min} min / {metrics.baseline_dummy_mae_min} min")
    print(f"RMSE (RF / Dummy):{metrics.rmse_min} min / {metrics.baseline_dummy_rmse_min} min")
    print("--- Top Feature Importances (%) ---")
    for label, pct in sorted(metrics.feature_importances.items(), key=lambda x: x[1], reverse=True)[:5]:
        print(f"  {label}: {pct}%")


if __name__ == "__main__":
    main()
