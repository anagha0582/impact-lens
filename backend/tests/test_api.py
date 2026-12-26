import csv
import io
from pathlib import Path

from fastapi.testclient import TestClient

from app.generator import generate_dataset
from app.main import app
from app.models import HEADER
from app.validation import MAX_DATA_ROWS, MAX_UPLOAD_BYTES

client = TestClient(app)
SAMPLE_ROW = [
    "C001",
    "School A",
    "3",
    "2026-06",
    "2026-06",
    "8",
    "4",
    "ASSESSED",
    "2",
]


def _csv_bytes(rows: list[list[str]], *, header: list[str] | None = None) -> bytes:
    output = io.StringIO(newline="")
    writer = csv.writer(output, lineterminator="\n")
    writer.writerow(header or HEADER)
    writer.writerows(rows)
    return output.getvalue().encode("utf-8")


def _post(content: bytes, filename: str = "upload.csv"):
    return client.post(
        "/api/analyze",
        files={"file": (filename, content, "text/csv")},
    )


def test_local_frontend_origin_is_allowed() -> None:
    response = client.options(
        "/api/health",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
        },
    )

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"


def test_analyze_clean_sample_has_no_issues(tmp_path: Path) -> None:
    generate_dataset(tmp_path)

    response = _post((tmp_path / "sample_clean.csv").read_bytes())

    assert response.status_code == 200
    result = response.json()
    assert result["file"] == {
        "rows_read": 780,
        "rows_valid": 780,
        "rows_excluded": 0,
        "affected_children": 0,
    }
    assert result["validation"] == {"issues": [], "summary_by_code": {}}
    assert set(result) == {"file", "validation", "findings"}
    assert result["findings"]["endline_month"] == "2026-11"
    assert result["findings"]["schedule_flags"] == []


def test_findings_match_clean_sample_references(tmp_path: Path) -> None:
    generate_dataset(tmp_path)
    content = (tmp_path / "sample_clean.csv").read_bytes()

    result = _post(content).json()["findings"]

    improvement = {
        (row["school"], row["cohort"]): row
        for row in result["learning"]["by_school_cohort"]
    }
    assert (
        improvement[("School A", "Cohort 1")]["gained"],
        improvement[("School A", "Cohort 1")]["denominator"],
        improvement[("School A", "Cohort 1")]["improvement_rate"],
    ) == (18, 30, 0.6)
    assert (
        improvement[("School B", "Cohort 1")]["gained"],
        improvement[("School B", "Cohort 1")]["denominator"],
        improvement[("School B", "Cohort 1")]["improvement_rate"],
    ) == (9, 33, 0.2727)
    assert (
        improvement[("School C", "Cohort 1")]["gained"],
        improvement[("School C", "Cohort 1")]["denominator"],
        improvement[("School C", "Cohort 1")]["improvement_rate"],
    ) == (14, 20, 0.7)
    assert (
        improvement[("School B", "Cohort 2")]["gained"],
        improvement[("School B", "Cohort 2")]["denominator"],
        improvement[("School B", "Cohort 2")]["improvement_rate"],
    ) == (2, 12, 0.1667)
    assert (
        improvement[("School C", "Cohort 2")]["gained"],
        improvement[("School C", "Cohort 2")]["denominator"],
        improvement[("School C", "Cohort 2")]["improvement_rate"],
    ) == (1, 11, 0.0909)
    assert result["learning"]["overall"]["paired_at_ceiling"] == 3
    assert improvement[("School A", "Cohort 2")]["improvement_rate"] is None
    assert improvement[("School A", "Cohort 2")]["reason_code"] == "insufficient_data"

    school_c_cohort_1 = next(
        row
        for row in result["attrition"]["by_school_cohort"]
        if row["school"] == "School C" and row["cohort"] == "Cohort 1"
    )
    assert school_c_cohort_1["endline_missed"] == 14
    assert school_c_cohort_1["endline_due"] == 35
    assert school_c_cohort_1["missing_share"] == 0.4
    recent = school_c_cohort_1["attendance_comparison"]["last_three_months"]
    assert recent["missed"]["rate"] == 0.381
    assert recent["assessed"]["rate"] == 0.746

    all_school_c = next(
        row for row in result["attrition"]["by_school"] if row["school"] == "School C"
    )["attendance_comparison"]["all_enrolled_months"]
    assert all_school_c["missed"]["rate"] == 0.6101
    assert all_school_c["assessed"]["rate"] == 0.7932

    periods = {
        row["period"]: row["by_school_cohort"]
        for row in result["attendance"]["period_comparison"]
    }
    first_three = next(
        row
        for row in periods["first_three_months"]
        if row["school"] == "School C" and row["cohort"] == "Cohort 1"
    )
    last_three = next(
        row
        for row in periods["last_three_months"]
        if row["school"] == "School C" and row["cohort"] == "Cohort 1"
    )
    assert first_three["rate"] == 0.8273
    assert last_three["rate"] == 0.6


def test_analyze_messy_sample_matches_planted_issue_counts(tmp_path: Path) -> None:
    generate_dataset(tmp_path)

    response = _post((tmp_path / "sample_messy.csv").read_bytes())

    assert response.status_code == 200
    result = response.json()
    assert result["file"]["rows_read"] == 785
    assert result["file"]["rows_valid"] == 746
    assert result["file"]["rows_excluded"] == 39
    assert result["validation"]["summary_by_code"] == {
        "ASSESSED_MISSING_LEVEL": 3,
        "ATTENDED_GT_HELD": 5,
        "BLANK_REQUIRED": 5,
        "DUPLICATE_ROW": 5,
        "INVALID_GRADE": 2,
        "INVALID_MONTH": 2,
        "INVALID_STATUS": 3,
        "LEVEL_ON_UNASSESSED_ROW": 3,
        "LEVEL_OUT_OF_RANGE": 4,
        "NOT_NUMERIC": 2,
        "UNKNOWN_SCHOOL": 6,
    }
    school_warnings = [
        issue
        for issue in result["validation"]["issues"]
        if issue["code"] == "UNKNOWN_SCHOOL" and issue["severity"] == "warning"
    ]
    assert len(school_warnings) == 1


def test_school_case_variant_is_a_warning_and_not_rewritten() -> None:
    source = _csv_bytes([SAMPLE_ROW[:1] + ["school b"] + SAMPLE_ROW[2:]])

    response = _post(source)

    assert response.status_code == 200
    result = response.json()
    assert result["file"]["rows_valid"] == 1
    assert result["file"]["rows_excluded"] == 0
    assert result["validation"]["issues"] == [
        {
            "row": 2,
            "column": "school",
            "code": "UNKNOWN_SCHOOL",
            "severity": "warning",
            "message": "School name differs only by surrounding whitespace or case.",
            "suggestion": "School B",
        }
    ]
    assert b"school b" in source


def test_conflicting_child_month_records_exclude_both_rows() -> None:
    conflicting_row = SAMPLE_ROW.copy()
    conflicting_row[6] = "5"

    response = _post(_csv_bytes([SAMPLE_ROW, conflicting_row]))

    assert response.status_code == 200
    result = response.json()
    assert result["file"]["rows_valid"] == 0
    assert result["file"]["rows_excluded"] == 2
    assert result["validation"]["summary_by_code"] == {"CONFLICTING_DUPLICATE": 2}


def test_accepts_utf8_bom_and_reordered_columns() -> None:
    reordered_header = HEADER[1:] + HEADER[:1]
    reordered_row = SAMPLE_ROW[1:] + SAMPLE_ROW[:1]

    response = _post(b"\xef\xbb\xbf" + _csv_bytes([reordered_row], header=reordered_header))

    assert response.status_code == 200
    assert response.json()["file"]["rows_valid"] == 1


def test_rejects_empty_and_header_only_files_with_empty_file_code() -> None:
    for content in (b"", (",".join(HEADER) + "\n").encode()):
        response = _post(content)
        assert response.status_code == 400
        assert response.json()["error"]["code"] == "EMPTY_FILE"


def test_file_errors_have_consistent_error_envelope() -> None:
    cases = (
        (b"one,two\n1,2\n", "MISSING_COLUMNS"),
        (_csv_bytes([SAMPLE_ROW], header=HEADER + ["extra"]), "UNEXPECTED_COLUMNS"),
        (b"\xff\xfe", "NOT_UTF8"),
        (b'"unterminated\n', "MALFORMED_CSV"),
    )

    for content, expected_code in cases:
        response = _post(content)
        assert response.status_code == 400
        assert response.json()["error"]["code"] == expected_code
        assert set(response.json()) == {"error"}


def test_wrong_field_count_reports_csv_row_number() -> None:
    content = (",".join(HEADER) + "\n" + ",".join(SAMPLE_ROW[:-1]) + "\n").encode()

    response = _post(content)

    assert response.status_code == 400
    assert response.json()["error"]["code"] == "WRONG_FIELD_COUNT"
    assert response.json()["error"]["row"] == 2


def test_upload_size_and_row_limits() -> None:
    too_large = _post(b"x" * (MAX_UPLOAD_BYTES + 1))
    assert too_large.status_code == 413
    assert too_large.json()["error"]["code"] == "FILE_TOO_LARGE"

    many_rows = _csv_bytes([SAMPLE_ROW] * (MAX_DATA_ROWS + 1))
    too_many_rows = _post(many_rows)
    assert too_many_rows.status_code == 413
    assert too_many_rows.json()["error"]["code"] == "TOO_MANY_ROWS"


def test_row_values_are_not_logged_or_echoed(caplog) -> None:
    sentinel = "PRIVATE_CHILD_SENTINEL"
    invalid_row = SAMPLE_ROW.copy()
    invalid_row[0] = sentinel
    invalid_row[6] = "99"

    response = _post(_csv_bytes([invalid_row]))

    assert response.status_code == 200
    assert sentinel not in response.text
    assert sentinel not in caplog.text
    assert response.json()["findings"]["reason_code"] == "no_valid_rows"


def test_derives_baseline_and_endline_for_other_year_and_four_months() -> None:
    rows = []
    for month, status, level in (
        ("2023-10", "ASSESSED", "1"),
        ("2023-11", "NOT_DUE", ""),
        ("2024-01", "NOT_DUE", ""),
        ("2024-02", "ASSESSED", "2"),
    ):
        row = SAMPLE_ROW.copy()
        row[3] = "2023-10"
        row[4] = month
        row[7] = status
        row[8] = level
        rows.append(row)

    result = _post(_csv_bytes(rows)).json()["findings"]

    assert result["endline_month"] == "2024-02"
    assert result["schedule_flags"] == []
    assert result["learning"]["overall"]["paired_children"] == 1
    assert result["learning"]["overall"]["gained"] == 1
    assert result["learning"]["overall"]["improvement_rate"] is None
    assert result["learning"]["overall"]["reason_code"] == "insufficient_data"


def test_flags_not_due_status_at_endline() -> None:
    endline_row = SAMPLE_ROW.copy()
    endline_row[4] = "2026-07"
    endline_row[7] = "NOT_DUE"
    endline_row[8] = ""

    result = _post(_csv_bytes([SAMPLE_ROW, endline_row])).json()["findings"]

    assert result["endline_month"] == "2026-07"
    assert result["schedule_flags"] == [
        {"code": "ENDLINE_NOT_DUE", "children": 1}
    ]


def test_docs_and_openapi_are_enabled() -> None:
    assert client.get("/docs").status_code == 200
    assert client.get("/openapi.json").status_code == 200


def test_sample_endpoint_downloads_clean_csv() -> None:
    response = client.get("/api/sample")

    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/csv")
    assert "sample_clean.csv" in response.headers["content-disposition"]
    assert len(response.content.splitlines()) == 781
