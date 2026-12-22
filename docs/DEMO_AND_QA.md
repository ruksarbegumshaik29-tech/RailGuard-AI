# OPERATION: THE FOG RIPPLE — Live Demo & Judge Q&A

## 3-Minute Live Demo Script

1. **Hook (20 sec):**
   - Point to the header badge: *"RAILGUARD AI uses clearly labelled simulated data for an 8-station Andhra Pradesh corridor from Visakhapatnam to Rajahmundry—no fake live APIs, and no accident prediction."*
2. **Trigger the Demo (20 sec):**
   - Click **"OPERATION: THE FOG RIPPLE"** in the top-right header.
   - Scenario: Morning fog hits Duvvada (`DVD`), delaying **12727 Godavari Express** (1,200 passengers) by **25 minutes**, while **17240 Passenger** (850 passengers) follows behind.
3. **Explainable AI Panel (45 sec):**
   - Show the predicted next-station delay, the **MAE / RMSE / R²** metrics, and the **Factor-by-Factor Explanation** (previous delay carry-forward + Fog penalty vs. runtime slack & halt recovery).
4. **Multi-Station Propagation & Conflicts (45 sec):**
   - Scroll to the 8-station corridor map (`VSKP → RJY`). Show station-wise scheduled vs. predicted arrival times, recovery status (`Recovered` / `Stable` / `Worsened`), and the detected headway conflicts (`< 10 min`).
5. **Recovery Twin & Emergency Separation (50 sec):**
   - Show the 3-strategy comparison chart (**Baseline FCFS** vs. **Express Priority** vs. **Dynamic Hold & Speed-Up**) and highlight total **passenger-minutes saved**.
   - Scroll to **Emergency Incident Management**, log a simulated *Signal Failure at Tuni*, and point out `ml_model_used: false`.

---

## Judge Q&A Preparation

**Q1: Why didn't you use live IRCTC / NTES railway data?**
- Live railway feeds are restricted and noisy for a 25-hour prototype. Following PS-6 guidance, we built a reproducible simulated dataset for an 8-station corridor (`VSKP → RJY`) and labelled it transparently everywhere in the UI and API.

**Q2: Can your AI model predict train accidents?**
- **No.** Accidents and track blockages are random, rare special cases that cannot be reliably predicted by delay regression. We intentionally isolate them in a separate **Emergency Incident Management** module with manual safety protocols (`ml_model_used: false`).

**Q3: Why RandomForestRegressor instead of deep learning?**
- With 6 tabular operational features (previous delay, weather, time of day, day of week, halt duration, scheduled travel time), `RandomForestRegressor` trains in under a second, achieves strong R², avoids overfitting, and gives clear **feature importances** for Explainable AI.

**Q4: How does Delay Recovery Prediction work?**
- At each downstream station, the ML model predicts the base next-station delay, and the railway engine subtracts realistic recovery potential from **available travel time slack** and **scheduled halt duration**, showing whether delay is **Recovered**, **Stable**, or **Worsened**.
