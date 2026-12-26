# ImpactLens Python Backend

Requires Python 3.11 or newer. The commands below use the project-root
`.venv` and do not require activating it.

## Setup

Run these commands from the project root in PowerShell. Create the virtual
environment only if it does not already exist:

```powershell
py -3.14 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
Set-Location backend
& ..\.venv\Scripts\python.exe -m app.generator
& ..\.venv\Scripts\python.exe -m pytest
```

## Run the backend

In a PowerShell terminal with the current directory set to `backend`:

```powershell
& ..\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

## Run the frontend

In a second PowerShell terminal, from the project root:

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run dev
```

The Vite development server proxies `/api` requests to the backend on port
8000. Open `http://localhost:5173`.

The generator writes `sample_clean.csv` and `sample_messy.csv` to `backend/sample/`.
To use another output directory, run
`& ..\.venv\Scripts\python.exe -m app.generator path\to\output` from `backend`.

The API runs on port 8000. It exposes `GET /api/health`, `GET /api/sample`, and
`POST /api/analyze`. The sample endpoint downloads the clean synthetic CSV. The
analyze endpoint accepts a CSV upload in the multipart `file` field and returns
row-level validation issues, counts, and descriptive findings.

Uploads are limited to 2 MiB and 5,000 data rows. The CSV must contain the
columns in `app.models.HEADER`; columns may be reordered. UTF-8 files with a BOM
are accepted. File-level errors use an `error` object with a code and message.
Rows with validation errors are excluded from `rows_valid`; warnings are
reported but do not exclude a row. Similar school names are suggestions only:
the uploaded values are never rewritten.

Findings use only valid rows. Cohorts are derived from `enrol_month`; baseline
is the enrolment-month assessment and endline is the latest valid-format month
in the uploaded file. Attendance rates use pooled attended/held sessions.
Assessment coverage is assessed/(assessed + missed). Improvement compares
paired baseline/endline assessments among children below STORY; no levels are
imputed or averaged. Comparison rates with fewer than 10 children are suppressed
with reason code `insufficient_data`. Attrition includes all-month and latest
three-month attendance comparisons using the mean of per-child pooled rates.
Findings are descriptive and do not claim causality.

Interactive API documentation is available at `http://localhost:8000/docs`.
