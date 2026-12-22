# RAILGUARD AI — Synthetic Dataset & Model Documentation

- **Label:** `SIMULATION-TRAINED ML MODEL`
- **Dataset Size:** 2,000 synthetic corridor runs (`backend/data/synthetic/corridor_delays.csv`)
- **Train/Test Split:** Chronological 80/20 split (1,600 train / 400 test) to prevent data leakage.
- **Features (10):** `previous_delay_min`, `weather_code`, `rainfall_mm`, `fog_severity`, `scheduled_travel_time_min`, `actual_simulated_travel_time_min`, `halt_duration_min`, `recovery_buffer_min`, `time_code`, `day_code`.
- **Target:** `next_station_delay_min`
- **Baseline Comparison:** Compared against `DummyRegressor(strategy="mean")` on the exact same test split.
- **Disclaimer:** Synthetic values do not represent verified Indian Railways historical records.
