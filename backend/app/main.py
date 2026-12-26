import os
from pathlib import Path
from typing import Any

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse

from app.findings import compute_findings
from app.schemas import AnalyzeResponse, APIErrorResponse
from app.validation import CSVFileError, MAX_UPLOAD_BYTES, validate_csv

app = FastAPI(
    title="ImpactLens Backend",
)
frontend_origins = [
    origin.strip()
    for origin in os.getenv("FRONTEND_ORIGINS", "").split(",")
    if origin.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://localhost:4173",
        "https://impact-lens-kappa.vercel.app",
        *frontend_origins,
    ],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)
SAMPLE_CSV = Path(__file__).resolve().parents[1] / "sample" / "sample_clean.csv"


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok", "message": "ImpactLens Backend is running!"}


@app.get("/api/sample", response_class=FileResponse)
def sample() -> FileResponse:
    if not SAMPLE_CSV.is_file():
        raise HTTPException(status_code=404, detail="Clean sample CSV is unavailable.")
    return FileResponse(
        SAMPLE_CSV,
        media_type="text/csv",
        filename="sample_clean.csv",
    )


@app.post(
    "/api/analyze",
    response_model=AnalyzeResponse,
    response_model_exclude_none=True,
    responses={
        400: {"model": APIErrorResponse},
        413: {"model": APIErrorResponse},
    },
)
async def analyze(file: UploadFile = File(...)) -> Any:
    content = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(content) > MAX_UPLOAD_BYTES:
        return JSONResponse(
            status_code=413,
            content={
                "error": {
                    "code": "FILE_TOO_LARGE",
                    "message": "The uploaded CSV exceeds the 2 MB limit.",
                    "max_bytes": MAX_UPLOAD_BYTES,
                }
            },
        )

    try:
        validation = validate_csv(content)
    except CSVFileError as error:
        return JSONResponse(
            status_code=error.status_code,
            content={
                "error": {
                    "code": error.code,
                    "message": error.message,
                    **error.details,
                }
            },
        )

    return {
        **validation.response,
        "findings": compute_findings(
            validation.valid_rows,
            validation.available_months,
        ),
    }
