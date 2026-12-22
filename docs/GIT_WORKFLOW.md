# Beginner-Friendly GitHub Workflow (4-Member Team)

1. **Main Branch Rule:** Never push broken code directly to `main`. Each member works on their own branch.
   - `feature/ai-ml` (Member 1)
   - `feature/railway-logic` (Member 2)
   - `feature/frontend-ui` (Member 3)
   - `feature/integration-docs` (Member 4)

2. **Start Your Work (PowerShell):**
```powershell
git checkout main
git pull origin main
git checkout -b feature/ai-ml
```

3. **Save & Push Changes:**
```powershell
git status
git add .
git commit -m "feat(ml): add RandomForestRegressor and XAI factor breakdown"
git push -u origin feature/ai-ml
```

4. **Merge Safely:**
- Open a Pull Request on GitHub into `main`.
- Member 4 (Integration Lead) pulls `main`, runs `pytest -v` in `backend/` and `npm run build` in `frontend/`, and merges.
