# RailGuard AI — Database Schema

ORM: **SQLAlchemy 2.x** (`backend/app/database/orm.py`)  
Migrations: **Alembic** (`backend/alembic/versions/`)  
Local Dev: **SQLite** (`backend/data/railguard.db`)  
Production: **PostgreSQL** via `DATABASE_URL` (`postgres://` auto-normalized to `postgresql://`)

## Tables (16 Total)

| Table | Purpose | Key Columns |
|---|---|---|
| `stations` | 8 corridor stations | `code` (PK), `name`, `distance_km`, `platforms`, `has_loop`, `characteristics` |
| `railway_routes` | Corridor metadata (migration `0002`) | `id` (PK), `code` (UNIQUE), `name`, `origin_code` (FK), `destination_code` (FK), `total_distance_km`, `stations_count`, `is_simulated` |
| `trains` | Simulated train services | `id` (PK), `name`, `train_number` (indexed), `priority`, `departure_time`, `assumed_passengers`, `service_type` |
| `route_schedules` | Station-by-station timetables | `id` (PK), `train_id` (FK), `station_code` (FK), `stop_order`, `scheduled_arrival_min`, `halt_duration_min`, `scheduled_run_min`, `recovery_buffer_min` |
| `users` | Registered operators | `id` (PK), `full_name`, `email` (UNIQUE), `mobile_number`, `state`, `password_hash`, `created_at` |
| `auth_sessions` | Active JWT hash registry for revocation | `id` (PK), `user_id` (FK CASCADE), `token_hash` (UNIQUE), `expires_at`, `created_at` |
| `simulation_scenarios` | Input JSON for each simulation | `id` (PK), `scenario_name`, `parameters_json`, `created_at` |
| `simulation_results` | Summary outcome per scenario | `id` (PK), `scenario_id` (FK), `recommended_strategy`, `total_propagated_delay_min`, `passenger_minutes_lost`, `conflicts_count` |
| `simulation_history` | Lightweight dashboard history | `id` (PK), `scenario_name`, `train1_delay_min`, `weather`, `recommended_strategy`, `passenger_minutes_lost`, `created_at` |
| `delay_predictions` | Persisted ML predictions | `id` (PK), `train_id`, `station_code`, `previous_delay_min`, `weather_category`, `predicted_next_delay_min`, `uncertainty_std_min`, `ci_low_min`, `ci_high_min`, `user_id` (FK) |
| `delay_dna_records` | Delay DNA fingerprints | `id` (PK), `fingerprint_id`, `train_id`, `original_delay_source`, `weather_category`, `propagation_intensity_score`, `bottlenecks_json`, `recovery_stations_json` |
| `recovery_plans` | Evaluated strategy options (5/sim) | `id` (PK), `scenario_id` (FK), `strategy_id`, `strategy_name`, `total_propagated_delay_min`, `delay_reduction_min`, `fairness_score`, `objective_score`, `recommended` |
| `passenger_impact_records` | Passenger-minutes & fairness | `id` (PK), `scenario_name`, `train1_passengers`, `train2_passengers`, `total_passenger_minutes_lost`, `fairness_score`, `assumption_label` |
| `what_if_results` | Counterfactual deltas | `id` (PK), `scenario_name`, `parameters_json`, `recommended_strategy`, `total_delay_min`, `baseline_delay_min`, `delay_delta_min`, `conflicts_count` |
| `incidents` | Non-ML manual incidents | `id` (PK), `station_code`, `affected_segment`, `incident_type`, `severity`, `status`, `ml_model_used` (`0`) |
| `model_metadata` | Startup ML metrics log | `id` (PK), `model_name`, `dataset_size`, `mae_min`, `rmse_min`, `r2_score`, `trained_at` |

## Migration Commands (from `backend/`)
```powershell
alembic upgrade head       # Apply all migrations
alembic current            # Check current schema revision
alembic revision -m "msg"  # Create a new migration
```
