import csv
import difflib
import io
import re
from collections import Counter, defaultdict
from dataclasses import dataclass
from typing import Any

from app.generator import SCHOOL_PROFILES
from app.models import AssessmentStatus, HEADER

MAX_UPLOAD_BYTES = 2 * 1024 * 1024
MAX_DATA_ROWS = 5_000
KNOWN_SCHOOLS = tuple(profile.school for profile in SCHOOL_PROFILES)
MONTH_PATTERN = re.compile(r"^\d{4}-(0[1-9]|1[0-2])$")
REQUIRED_FIELDS = (
    "child_id",
    "school",
    "grade",
    "enrol_month",
    "month",
    "sessions_held",
    "sessions_attended",
    "assessment_status",
)


class CSVFileError(ValueError):
    def __init__(
        self,
        code: str,
        message: str,
        *,
        status_code: int = 400,
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code
        self.details = details or {}


@dataclass(frozen=True)
class ValidationResult:
    response: dict[str, Any]
    valid_rows: list[dict[str, str]]
    available_months: tuple[str, ...]


def _file_error(
    code: str,
    message: str,
    *,
    status_code: int = 400,
    **details: Any,
) -> CSVFileError:
    return CSVFileError(code, message, status_code=status_code, details=details)


def _valid_month(value: str) -> bool:
    return MONTH_PATTERN.fullmatch(value) is not None


def _school_issue(value: str, row_number: int) -> dict[str, Any] | None:
    normalized = value.strip().casefold()
    canonical_by_name = {school.casefold(): school for school in KNOWN_SCHOOLS}

    if normalized in canonical_by_name:
        canonical = canonical_by_name[normalized]
        if value == canonical:
            return None
        return {
            "row": row_number,
            "column": "school",
            "code": "UNKNOWN_SCHOOL",
            "severity": "warning",
            "message": "School name differs only by surrounding whitespace or case.",
            "suggestion": canonical,
        }

    suggestion = difflib.get_close_matches(
        normalized,
        list(canonical_by_name),
        n=1,
        cutoff=0.6,
    )
    issue: dict[str, Any] = {
        "row": row_number,
        "column": "school",
        "code": "UNKNOWN_SCHOOL",
        "severity": "error",
        "message": "School name is not in the known school list.",
    }
    if suggestion:
        issue["suggestion"] = canonical_by_name[suggestion[0]]
    return issue


def _add_issue(
    issues: list[dict[str, Any]],
    row_number: int,
    column: str,
    code: str,
    message: str,
    *,
    severity: str = "error",
    suggestion: str | None = None,
) -> None:
    issue: dict[str, Any] = {
        "row": row_number,
        "column": column,
        "code": code,
        "severity": severity,
        "message": message,
    }
    if suggestion is not None:
        issue["suggestion"] = suggestion
    issues.append(issue)


def _validate_row(
    row_number: int,
    values: dict[str, str],
) -> list[dict[str, Any]]:
    issues: list[dict[str, Any]] = []

    for field in REQUIRED_FIELDS:
        if not values[field].strip():
            _add_issue(
                issues,
                row_number,
                field,
                "BLANK_REQUIRED",
                f"{field} is required.",
            )

    school = values["school"]
    if school.strip():
        school_issue = _school_issue(school, row_number)
        if school_issue is not None:
            issues.append(school_issue)

    grade_text = values["grade"].strip()
    grade: int | None = None
    if grade_text:
        try:
            grade = int(grade_text)
        except ValueError:
            pass
        if grade is None or grade not in {3, 4, 5}:
            _add_issue(
                issues,
                row_number,
                "grade",
                "INVALID_GRADE",
                "grade must be an integer from 3 to 5.",
            )

    for field in ("enrol_month", "month"):
        month = values[field].strip()
        if month and not _valid_month(month):
            _add_issue(
                issues,
                row_number,
                field,
                "INVALID_MONTH",
                f"{field} must use YYYY-MM with a valid month.",
            )

    numeric_values: dict[str, int | None] = {}
    for field in ("sessions_held", "sessions_attended"):
        value = values[field].strip()
        number: int | None = None
        if value:
            try:
                number = int(value)
            except ValueError:
                _add_issue(
                    issues,
                    row_number,
                    field,
                    "NOT_NUMERIC",
                    f"{field} must be an integer.",
                )
            else:
                if number < 0:
                    _add_issue(
                        issues,
                        row_number,
                        field,
                        "NEGATIVE_VALUE",
                        f"{field} cannot be negative.",
                    )
        numeric_values[field] = number

    held = numeric_values["sessions_held"]
    attended = numeric_values["sessions_attended"]
    if held is not None and attended is not None and attended > held:
        _add_issue(
            issues,
            row_number,
            "sessions_attended",
            "ATTENDED_GT_HELD",
            "sessions_attended cannot exceed sessions_held.",
        )

    status_text = values["assessment_status"].strip()
    try:
        status = AssessmentStatus(status_text) if status_text else None
    except ValueError:
        status = None
        _add_issue(
            issues,
            row_number,
            "assessment_status",
            "INVALID_STATUS",
            "assessment_status must be ASSESSED, MISSED, or NOT_DUE.",
        )

    level_text = values["reading_level"].strip()
    if status is AssessmentStatus.ASSESSED:
        if not level_text:
            _add_issue(
                issues,
                row_number,
                "reading_level",
                "ASSESSED_MISSING_LEVEL",
                "An ASSESSED row requires a reading_level.",
            )
        else:
            try:
                level = int(level_text)
            except ValueError:
                _add_issue(
                    issues,
                    row_number,
                    "reading_level",
                    "LEVEL_NOT_NUMERIC",
                    "reading_level must be an integer from 0 to 4.",
                )
            else:
                if not 0 <= level <= 4:
                    _add_issue(
                        issues,
                        row_number,
                        "reading_level",
                        "LEVEL_OUT_OF_RANGE",
                        "reading_level must be from 0 to 4.",
                    )
    elif status is not None and level_text:
        _add_issue(
            issues,
            row_number,
            "reading_level",
            "LEVEL_ON_UNASSESSED_ROW",
            "reading_level must be blank unless assessment_status is ASSESSED.",
        )

    return issues


def validate_csv(content: bytes) -> ValidationResult:
    if not content.strip():
        raise _file_error("EMPTY_FILE", "The uploaded CSV is empty.")

    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError as error:
        raise _file_error("NOT_UTF8", "The uploaded file must be UTF-8 encoded.") from error

    reader = csv.reader(io.StringIO(text, newline=""), strict=True)
    try:
        header = next(reader, None)
        if header is None:
            raise _file_error("EMPTY_FILE", "The uploaded CSV has no header row.")
        if not header:
            raise _file_error("MISSING_COLUMNS", "The CSV header is empty.", columns=HEADER)

        header_counts = Counter(header)
        duplicates = [name for name, count in header_counts.items() if count > 1]
        missing = [name for name in HEADER if name not in header_counts]
        unexpected = [name for name in header if name not in HEADER]
        if missing:
            raise _file_error(
                "MISSING_COLUMNS",
                "The CSV is missing required columns.",
                columns=missing,
                unexpected_columns=unexpected,
            )
        if unexpected or duplicates:
            raise _file_error(
                "UNEXPECTED_COLUMNS",
                "The CSV contains unexpected or duplicate columns.",
                columns=unexpected,
                duplicate_columns=duplicates,
            )

        rows: list[tuple[int, dict[str, str], tuple[str, ...]]] = []
        previous_line = reader.line_num
        for raw_values in reader:
            row_number = previous_line + 1
            previous_line = reader.line_num
            if len(rows) >= MAX_DATA_ROWS:
                raise _file_error(
                    "TOO_MANY_ROWS",
                    f"The CSV may contain at most {MAX_DATA_ROWS} data rows.",
                    status_code=413,
                    max_rows=MAX_DATA_ROWS,
                )
            if len(raw_values) != len(header):
                raise _file_error(
                    "WRONG_FIELD_COUNT",
                    f"CSV row {row_number} has {len(raw_values)} fields; expected {len(header)}.",
                    row=row_number,
                    expected=len(header),
                    actual=len(raw_values),
                )
            rows.append(
                (
                    row_number,
                    dict(zip(header, raw_values)),
                    tuple(raw_values),
                )
            )
    except CSVFileError:
        raise
    except csv.Error as error:
        raise _file_error(
            "MALFORMED_CSV",
            f"The uploaded CSV could not be parsed: {error}",
            row=reader.line_num or 1,
        ) from error

    if not rows:
        raise _file_error("EMPTY_FILE", "The CSV contains a header but no data rows.")

    issues: list[dict[str, Any]] = []
    row_issues: dict[int, list[dict[str, Any]]] = {}
    for row_number, values, _ in rows:
        current_issues = _validate_row(row_number, values)
        row_issues[row_number] = current_issues
        issues.extend(current_issues)

    duplicate_groups: dict[tuple[str, str], list[tuple[int, tuple[str, ...]]]] = defaultdict(list)
    for row_number, values, raw_values in rows:
        child_id = values["child_id"].strip()
        month = values["month"].strip()
        if child_id and month:
            duplicate_groups[(child_id, month)].append((row_number, raw_values))

    for group in duplicate_groups.values():
        if len(group) < 2:
            continue
        unique_rows = {raw_values for _, raw_values in group}
        if len(unique_rows) > 1:
            for row_number, _ in group:
                duplicate_issue = {
                    "row": row_number,
                    "column": "child_id,month",
                    "code": "CONFLICTING_DUPLICATE",
                    "severity": "error",
                    "message": "This child has conflicting records for the same month.",
                }
                row_issues[row_number].append(duplicate_issue)
                issues.append(duplicate_issue)
        else:
            for row_number, _ in group[1:]:
                duplicate_issue = {
                    "row": row_number,
                    "column": "row",
                    "code": "DUPLICATE_ROW",
                    "severity": "error",
                    "message": "This row exactly duplicates an earlier child-month record.",
                }
                row_issues[row_number].append(duplicate_issue)
                issues.append(duplicate_issue)

    invalid_rows = {
        row_number
        for row_number, current_issues in row_issues.items()
        if any(issue["severity"] == "error" for issue in current_issues)
    }
    affected_children = {
        values["child_id"].strip()
        for row_number, values, _ in rows
        if row_number in invalid_rows and values["child_id"].strip()
    }
    issues.sort(key=lambda issue: (issue["row"], issue["column"], issue["code"]))
    summary_by_code = dict(sorted(Counter(issue["code"] for issue in issues).items()))
    valid_rows = [
        values for row_number, values, _ in rows if row_number not in invalid_rows
    ]
    available_months = tuple(
        sorted(
            {
                values["month"].strip()
                for _, values, _ in rows
                if _valid_month(values["month"].strip())
            }
        )
    )

    return ValidationResult(
        response={
            "file": {
                "rows_read": len(rows),
                "rows_valid": len(rows) - len(invalid_rows),
                "rows_excluded": len(invalid_rows),
                "affected_children": len(affected_children),
            },
            "validation": {
                "issues": issues,
                "summary_by_code": summary_by_code,
            },
        },
        valid_rows=valid_rows,
        available_months=available_months,
    )
