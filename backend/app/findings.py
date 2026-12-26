from collections import defaultdict
from typing import Any, Sequence

import pandas as pd

from app.generator import SCHOOL_PROFILES
from app.models import AssessmentStatus, HEADER

MIN_COMPARISON_N = 10
ASSESSMENT_STATUSES = {
    AssessmentStatus.ASSESSED.value,
    AssessmentStatus.MISSED.value,
}
SCHOOL_CANONICAL = {
    school.school.casefold(): school.school for school in SCHOOL_PROFILES
}


def _rate(
    numerator: int | float,
    denominator: int,
    *,
    n: int,
    no_denominator_reason: str = "no_eligible_children",
) -> tuple[float | None, str | None]:
    if denominator == 0:
        return None, no_denominator_reason
    if n < MIN_COMPARISON_N:
        return None, "insufficient_data"
    return round(numerator / denominator, 4), None


def _with_reason(
    metric: dict[str, Any],
    reason: str | None,
) -> dict[str, Any]:
    if reason is not None:
        metric["reason_code"] = reason
    return metric


def _empty_attendance() -> dict[str, Any]:
    return {
        "sessions_attended": 0,
        "sessions_held": 0,
        "n": 0,
        "rate": None,
        "reason_code": "no_eligible_children",
    }


def _attendance_metric(group: pd.DataFrame) -> dict[str, Any]:
    if group.empty:
        return _empty_attendance()

    attended = int(group["sessions_attended"].sum())
    held = int(group["sessions_held"].sum())
    n = int(group["child_id"].nunique())
    rate, reason = _rate(
        attended,
        held,
        n=n,
        no_denominator_reason="no_sessions_held",
    )
    return _with_reason(
        {
            "sessions_attended": attended,
            "sessions_held": held,
            "n": n,
            "rate": rate,
        },
        reason,
    )


def _grouped_metrics(
    frame: pd.DataFrame,
    keys: Sequence[str],
    metric_factory: Any,
) -> list[dict[str, Any]]:
    if frame.empty:
        return []

    by: str | list[str] = keys[0] if len(keys) == 1 else list(keys)
    result: list[dict[str, Any]] = []
    for group_values, group in frame.groupby(by, sort=True, dropna=False):
        if len(keys) == 1:
            group_values = (group_values,)
        result.append(
            {
                **dict(zip(keys, group_values)),
                **metric_factory(group),
            }
        )
    return result


def _coverage_metric(group: pd.DataFrame) -> dict[str, Any]:
    due = group[group["assessment_status"].isin(ASSESSMENT_STATUSES)]
    assessed = int(
        (due["assessment_status"] == AssessmentStatus.ASSESSED.value).sum()
    )
    missed = int((due["assessment_status"] == AssessmentStatus.MISSED.value).sum())
    denominator = assessed + missed
    n = int(due["child_id"].nunique())
    rate, reason = _rate(assessed, denominator, n=n)
    return _with_reason(
        {
            "assessed": assessed,
            "missed": missed,
            "numerator": assessed,
            "denominator": denominator,
            "n": n,
            "rate": rate,
        },
        reason,
    )


def _coverage(frame: pd.DataFrame) -> dict[str, Any]:
    if frame.empty:
        overall = _coverage_metric(frame)
        return {
            "overall": overall,
            "by_school": [],
            "by_cohort": [],
            "by_grade": [],
            "by_school_cohort": [],
        }

    due = frame[frame["assessment_status"].isin(ASSESSMENT_STATUSES)]
    return {
        "overall": _coverage_metric(due),
        "by_school": _grouped_metrics(due, ["school"], _coverage_metric),
        "by_cohort": _grouped_metrics(due, ["cohort"], _coverage_metric),
        "by_grade": _grouped_metrics(due, ["grade"], _coverage_metric),
        "by_school_cohort": _grouped_metrics(
            due, ["school", "cohort"], _coverage_metric
        ),
    }


def _change_distribution(changes: pd.Series) -> dict[str, int]:
    return {
        "declined": int((changes < 0).sum()),
        "unchanged": int((changes == 0).sum()),
        "plus_1": int((changes == 1).sum()),
        "plus_2_or_more": int((changes >= 2).sum()),
    }


def _learning_metric(group: pd.DataFrame) -> dict[str, Any]:
    if group.empty:
        return {
            "paired_children": 0,
            "paired_at_ceiling": 0,
            "eligible_below_ceiling": 0,
            "gained": 0,
            "numerator": 0,
            "denominator": 0,
            "improvement_rate": None,
            "level_change_distribution": _change_distribution(
                pd.Series(dtype="int64")
            ),
            "reason_code": "no_eligible_children",
        }

    changes = group["endline_level"] - group["baseline_level"]
    paired = len(group)
    ceiling = int((group["baseline_level"] == 4).sum())
    eligible = group[group["baseline_level"] < 4]
    gained = int((eligible["endline_level"] > eligible["baseline_level"]).sum())
    rate, reason = _rate(gained, len(eligible), n=len(eligible))
    return _with_reason(
        {
            "paired_children": paired,
            "paired_at_ceiling": ceiling,
            "eligible_below_ceiling": len(eligible),
            "gained": gained,
            "numerator": gained,
            "denominator": len(eligible),
            "improvement_rate": rate,
            "level_change_distribution": _change_distribution(changes),
        },
        reason,
    )


def _paired_children(
    frame: pd.DataFrame,
    endline_month: str | None,
) -> pd.DataFrame:
    columns = ["child_id", "school", "grade", "cohort", "baseline_level", "endline_level"]
    if frame.empty or endline_month is None:
        return pd.DataFrame(columns=columns)

    baseline = frame[
        (frame["month"] == frame["enrol_month"])
        & (frame["assessment_status"] == AssessmentStatus.ASSESSED.value)
    ][["child_id", "school", "grade", "cohort", "reading_level"]].rename(
        columns={"reading_level": "baseline_level"}
    )
    endline = frame[
        (frame["month"] == endline_month)
        & (frame["assessment_status"] == AssessmentStatus.ASSESSED.value)
    ][["child_id", "reading_level"]].rename(
        columns={"reading_level": "endline_level"}
    )
    return baseline.merge(endline, on="child_id", how="inner")[columns]


def _learning(frame: pd.DataFrame, endline_month: str | None) -> dict[str, Any]:
    paired = _paired_children(frame, endline_month)
    if paired.empty:
        return {
            "overall": _learning_metric(paired),
            "by_school": [],
            "by_cohort": [],
            "by_grade": [],
            "by_school_cohort": [],
        }
    return {
        "overall": _learning_metric(paired),
        "by_school": _grouped_metrics(paired, ["school"], _learning_metric),
        "by_cohort": _grouped_metrics(paired, ["cohort"], _learning_metric),
        "by_grade": _grouped_metrics(paired, ["grade"], _learning_metric),
        "by_school_cohort": _grouped_metrics(
            paired, ["school", "cohort"], _learning_metric
        ),
    }


def _attendance_comparison(
    history: pd.DataFrame,
    endline: pd.DataFrame,
    months: set[str],
) -> dict[str, Any]:
    result: dict[str, Any] = {}
    relevant_endline = endline[
        endline["assessment_status"].isin(ASSESSMENT_STATUSES)
    ]
    for status in (
        AssessmentStatus.MISSED.value,
        AssessmentStatus.ASSESSED.value,
    ):
        children = relevant_endline.loc[
            relevant_endline["assessment_status"] == status, "child_id"
        ].unique()
        child_history = history[
            history["child_id"].isin(children) & history["month"].isin(months)
        ]
        if child_history.empty:
            rates = pd.Series(dtype="float64")
            sessions_attended = 0
            sessions_held = 0
        else:
            per_child = child_history.groupby("child_id").agg(
                sessions_attended=("sessions_attended", "sum"),
                sessions_held=("sessions_held", "sum"),
            )
            per_child = per_child[per_child["sessions_held"] > 0]
            rates = per_child["sessions_attended"] / per_child["sessions_held"]
            sessions_attended = int(per_child["sessions_attended"].sum())
            sessions_held = int(per_child["sessions_held"].sum())

        n = len(rates)
        rate_numerator = float(rates.sum())
        rate, reason = _rate(rate_numerator, n, n=n)
        result[status.lower()] = _with_reason(
            {
                "rate": rate,
                "n": n,
                "rate_numerator": round(rate_numerator, 6),
                "rate_denominator": n,
                "sessions_attended": sessions_attended,
                "sessions_held": sessions_held,
            },
            reason,
        )
    return result


def _attrition_metric(
    history: pd.DataFrame,
    endline: pd.DataFrame,
    recent_months: set[str],
) -> dict[str, Any]:
    due = endline[endline["assessment_status"].isin(ASSESSMENT_STATUSES)]
    missed = int((due["assessment_status"] == AssessmentStatus.MISSED.value).sum())
    assessed = int(
        (due["assessment_status"] == AssessmentStatus.ASSESSED.value).sum()
    )
    due_count = missed + assessed
    rate, reason = _rate(missed, due_count, n=due["child_id"].nunique())
    return _with_reason(
        {
            "endline_due": due_count,
            "endline_missed": missed,
            "endline_assessed": assessed,
            "numerator": missed,
            "denominator": due_count,
            "n": int(due["child_id"].nunique()),
            "missing_share": rate,
            "attendance_comparison": {
                "all_enrolled_months": _attendance_comparison(
                    history,
                    due,
                    set(history["month"].unique()),
                ),
                "last_three_months": _attendance_comparison(
                    history,
                    due,
                    recent_months,
                ),
            },
        },
        reason,
    )


def _attrition(
    frame: pd.DataFrame,
    endline_month: str | None,
    available_months: Sequence[str],
) -> dict[str, Any]:
    if frame.empty or endline_month is None:
        empty = _attrition_metric(frame, frame, set())
        return {
            "overall": empty,
            "by_school": [],
            "by_cohort": [],
            "by_grade": [],
            "by_school_cohort": [],
        }

    endline = frame[frame["month"] == endline_month]
    recent_months = set(available_months[-3:])
    return {
        "overall": _attrition_metric(frame, endline, recent_months),
        "by_school": _grouped_metrics(
            endline,
            ["school"],
            lambda group: _attrition_metric(
                frame[frame["school"] == group["school"].iloc[0]],
                group,
                recent_months,
            ),
        ),
        "by_cohort": _grouped_metrics(
            endline,
            ["cohort"],
            lambda group: _attrition_metric(
                frame[frame["cohort"] == group["cohort"].iloc[0]],
                group,
                recent_months,
            ),
        ),
        "by_grade": _grouped_metrics(
            endline,
            ["grade"],
            lambda group: _attrition_metric(
                frame[frame["grade"] == group["grade"].iloc[0]],
                group,
                recent_months,
            ),
        ),
        "by_school_cohort": _grouped_metrics(
            endline,
            ["school", "cohort"],
            lambda group: _attrition_metric(
                frame[
                    (frame["school"] == group["school"].iloc[0])
                    & (frame["cohort"] == group["cohort"].iloc[0])
                ],
                group,
                recent_months,
            ),
        ),
    }


def _attendance_periods(
    all_rows: pd.DataFrame,
    cohort_rows: pd.DataFrame,
    available_months: Sequence[str],
) -> list[dict[str, Any]]:
    periods = (
        ("first_three_months", list(available_months[:3])),
        ("last_three_months", list(available_months[-3:])),
    )
    result: list[dict[str, Any]] = []
    for period, months in periods:
        month_set = set(months)
        all_period_rows = all_rows[all_rows["month"].isin(month_set)]
        cohort_period_rows = cohort_rows[cohort_rows["month"].isin(month_set)]
        result.append(
            {
                "period": period,
                "months": months,
                "overall": _attendance_metric(all_period_rows),
                "by_school_cohort": _grouped_metrics(
                    cohort_period_rows,
                    ["school", "cohort"],
                    _attendance_metric,
                ),
            }
        )
    return result


def _schedule_flags(
    frame: pd.DataFrame,
    endline_month: str | None,
) -> tuple[list[dict[str, Any]], set[str]]:
    flagged_children: dict[str, set[str]] = defaultdict(set)
    inconsistent_enrolment: set[str] = set()

    if frame.empty:
        return [], inconsistent_enrolment

    for child_id, child_rows in frame.groupby("child_id", sort=True):
        enrol_months = child_rows["enrol_month"].unique()
        if len(enrol_months) != 1:
            flagged_children["INCONSISTENT_ENROL_MONTH"].add(child_id)
            inconsistent_enrolment.add(child_id)
            continue

        enrol_month = enrol_months[0]
        if endline_month is None:
            continue
        if enrol_month > endline_month:
            flagged_children["ENROL_AFTER_ENDLINE"].add(child_id)
            continue

        baseline = child_rows[child_rows["month"] == enrol_month]
        if baseline.empty:
            flagged_children["BASELINE_ROW_MISSING"].add(child_id)
        elif (
            baseline.iloc[0]["assessment_status"]
            == AssessmentStatus.NOT_DUE.value
        ):
            flagged_children["BASELINE_NOT_DUE"].add(child_id)

        endline = child_rows[child_rows["month"] == endline_month]
        if endline.empty:
            flagged_children["ENDLINE_ROW_MISSING"].add(child_id)
        elif (
            endline.iloc[0]["assessment_status"]
            == AssessmentStatus.NOT_DUE.value
        ):
            flagged_children["ENDLINE_NOT_DUE"].add(child_id)

        if (child_rows["month"] < enrol_month).any():
            flagged_children["ROW_BEFORE_ENROLMENT"].add(child_id)

    return (
        [
            {"code": code, "children": len(children)}
            for code, children in sorted(flagged_children.items())
        ],
        inconsistent_enrolment,
    )


def _prepare_frame(rows: Sequence[dict[str, str]]) -> pd.DataFrame:
    frame = pd.DataFrame.from_records(rows, columns=HEADER)
    if frame.empty:
        return frame

    frame["child_id"] = frame["child_id"].str.strip()
    frame["month"] = frame["month"].str.strip()
    frame["enrol_month"] = frame["enrol_month"].str.strip()
    frame["assessment_status"] = frame["assessment_status"].str.strip()
    frame["school"] = frame["school"].str.strip().map(
        lambda value: SCHOOL_CANONICAL.get(value.casefold(), value)
    )
    for column in ("grade", "sessions_held", "sessions_attended", "reading_level"):
        frame[column] = pd.to_numeric(frame[column], errors="coerce")

    enrol_months = sorted(frame["enrol_month"].dropna().unique())
    cohort_names = {
        month: f"Cohort {index + 1}" for index, month in enumerate(enrol_months)
    }
    frame["cohort"] = frame["enrol_month"].map(cohort_names)
    return frame


def compute_findings(
    valid_rows: Sequence[dict[str, str]],
    available_months: Sequence[str],
) -> dict[str, Any]:
    frame = _prepare_frame(valid_rows)
    endline_month = max(available_months) if available_months else None
    schedule_flags, inconsistent_enrolment = _schedule_flags(frame, endline_month)

    consistent = frame[~frame["child_id"].isin(inconsistent_enrolment)].copy()
    if endline_month is not None:
        consistent = consistent[
            consistent["enrol_month"] <= endline_month
        ]

    attendance_months = list(available_months)
    recent_months = set(attendance_months[-3:])
    attendance = {
        "overall": _attendance_metric(frame),
        "by_school": _grouped_metrics(frame, ["school"], _attendance_metric),
        "by_cohort": _grouped_metrics(consistent, ["cohort"], _attendance_metric),
        "by_grade": _grouped_metrics(frame, ["grade"], _attendance_metric),
        "by_school_month": _grouped_metrics(
            frame, ["school", "month"], _attendance_metric
        ),
        "by_school_cohort": _grouped_metrics(
            consistent, ["school", "cohort"], _attendance_metric
        ),
        "cohort_periods": {
            "first_three_months": sorted(attendance_months[:3]),
            "last_three_months": sorted(recent_months),
        },
        "period_comparison": _attendance_periods(
            frame,
            consistent,
            available_months,
        ),
    }

    baseline_rows = consistent[
        consistent["month"] == consistent["enrol_month"]
    ]
    endline_rows = (
        consistent[consistent["month"] == endline_month]
        if endline_month is not None
        else consistent.iloc[0:0]
    )
    coverage = {
        "baseline": _coverage(baseline_rows),
        "endline": _coverage(endline_rows),
    }

    paired = _paired_children(consistent, endline_month)
    learning = _learning(consistent, endline_month)
    if not paired.empty:
        for column in ("school", "cohort"):
            paired[column] = paired[column].astype(str)

    attrition = _attrition(consistent, endline_month, available_months)

    result: dict[str, Any] = {
        "endline_month": endline_month,
        "schedule_flags": schedule_flags,
        "attendance": attendance,
        "assessment_coverage": coverage,
        "learning": learning,
        "attrition": attrition,
    }
    if frame.empty:
        result["reason_code"] = "no_valid_rows"
    return result
