# ImpactLens

An interactive impact intelligence experience for NGO programme managers. Upload programme CSV data (or explore a fictional sample) to discover patterns, investigate evidence, sit with missing voices, and turn findings into small learning experiments.

Tagline: Every number has a story. Let's find yours.

## Stack

- Frontend: React 18, TypeScript, Vite, CSS
- Backend: Python, FastAPI (unchanged analysis, validation and sample endpoints)

## Run locally

### Backend

From the project root in PowerShell:

```powershell
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
Set-Location backend
& ..\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

API: `http://localhost:8000`  
Docs: `http://localhost:8000/docs`

### Frontend

In a second terminal:

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run dev
```

Open `http://localhost:5173`. Vite proxies `/api` to the backend.

### Tests and production build

```powershell
Set-Location backend
& ..\.venv\Scripts\python.exe -m pytest

Set-Location ..\frontend
npm.cmd run build
```

## What is new in the experience

- Landing page with one-click fictional sample exploration and CSV upload
- Guided stages: Discover, Investigate, Act
- Dynamic investigation leads derived from analysed findings (not hardcoded sample conclusions)
- Investigation notebook with numbered evidence references (F1, F2, ...)
- The Missing Voices: visual of assessed vs missed endline children
- The Second Opinion: rule-based challenge to easy conclusions (clearly labelled, not presented as an LLM)
- Experiment builder with local save and copyable action plan
- Optional What-if Lab for hypothetical staffing ratios only (no learning predictions)
- Data quality summary with expandable validation detail
- Explore all data keeps the full descriptive findings view

## Optional AI configuration

The prototype uses a rule-based Second Opinion so it works without paid API keys. Aggregate findings stay in the browser for that path. No API keys are exposed in the frontend. Existing backend endpoints are unchanged: `/api/health`, `/api/sample`, `/api/analyze`.

## Data notes

- The sample programme is fictional
- Invalid rows are excluded; missing values are never converted to zero
- Small groups stay suppressed; rates need real denominators
- Findings are descriptive and do not claim programme causation
# impact-lens
