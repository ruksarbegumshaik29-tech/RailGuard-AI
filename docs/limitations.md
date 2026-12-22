# RAILGUARD AI — Documented Limitations

1. **Simulation Mode Only:** No live Indian Railways (NTES/CRIS) feed is used.
2. **No Accident Prediction:** Accidents, signal failures, and track obstructions are excluded from the ML model and handled in the manual Incident Management module.
3. **Simplified Corridor Graph:** Models 8 stations (`VSKP → RJY`) and 2 trains; does not model full Indian Railways network-wide interlocking.
4. **Statistical vs. Causal XAI:** Feature importance and local sensitivity reflect patterns in the synthetic dataset, not physical railway causation.
5. **Prototype Conflict Simulator:** Headway and platform overlap checks are simplified approximations, not a certified signalling system.
