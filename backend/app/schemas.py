from typing import Any, Literal

from pydantic import BaseModel, ConfigDict


class FileSummary(BaseModel):
    rows_read: int
    rows_valid: int
    rows_excluded: int
    affected_children: int


class ValidationIssue(BaseModel):
    row: int
    column: str
    code: str
    severity: Literal["error", "warning"]
    message: str
    suggestion: str | None = None


class ValidationSummary(BaseModel):
    issues: list[ValidationIssue]
    summary_by_code: dict[str, int]


class FindingsResponse(BaseModel):
    endline_month: str | None
    schedule_flags: list[dict[str, Any]]
    attendance: dict[str, Any]
    assessment_coverage: dict[str, Any]
    learning: dict[str, Any]
    attrition: dict[str, Any]
    reason_code: str | None = None


class AnalyzeResponse(BaseModel):
    file: FileSummary
    validation: ValidationSummary
    findings: FindingsResponse


class APIError(BaseModel):
    model_config = ConfigDict(extra="allow")

    code: str
    message: str


class APIErrorResponse(BaseModel):
    error: APIError
