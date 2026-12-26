import argparse
import csv
import math
import random
from dataclasses import dataclass
from pathlib import Path
from typing import Callable, Sequence

from app.models import AssessmentStatus, HEADER, ProgrammeRecord, ReadingLevel

CLEAN_SEED = 20260601
MONTHS = ("2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11")
BASELINE_WEIGHTS = {
    3: (0.35, 0.35, 0.20, 0.08, 0.02),
    4: (0.20, 0.30, 0.28, 0.15, 0.07),
    5: (0.10, 0.20, 0.30, 0.27, 0.13),
}
DROPOUT_ATTENDANCE_FACTORS = (1.0, 1.0, 1.0, 0.55, 0.25, 0.12)
COHORT_2_GAIN_RATE = 0.15


@dataclass(frozen=True)
class SchoolProfile:
    school: str
    cohort1_size: int
    cohort2_size: int
    sessions_held: tuple[int, int, int, int, int, int]
    cohort1_early_attendance: float
    cohort1_late_attendance: float
    cohort2_attendance: float
    cohort1_gain_rate: float
    dropout_count: int = 0
    dropout_gain_rate: float = 0.25
    regular_baseline_missed: int = 0
    regular_midline_missed: int = 0
    regular_endline_missed: int = 0
    dropout_baseline_missed: int = 0
    dropout_midline_missed: int = 0
    dropout_endline_missed: int = 0


# The profiles deliberately encode differing attendance, learning, and missingness patterns.
SCHOOL_PROFILES = (
    SchoolProfile(
        school="School A",
        cohort1_size=35,
        cohort2_size=10,
        sessions_held=(8, 8, 7, 8, 7, 8),
        cohort1_early_attendance=0.80,
        cohort1_late_attendance=0.80,
        cohort2_attendance=0.80,
        cohort1_gain_rate=0.65,
        regular_baseline_missed=1,
        regular_midline_missed=2,
        regular_endline_missed=3,
    ),
    SchoolProfile(
        school="School B",
        cohort1_size=40,
        cohort2_size=15,
        sessions_held=(8, 8, 8, 7, 6, 7),
        cohort1_early_attendance=0.88,
        cohort1_late_attendance=0.88,
        cohort2_attendance=0.85,
        cohort1_gain_rate=0.25,
        regular_baseline_missed=2,
        regular_midline_missed=3,
        regular_endline_missed=4,
    ),
    SchoolProfile(
        school="School C",
        cohort1_size=35,
        cohort2_size=15,
        sessions_held=(8, 7, 8, 8, 6, 7),
        cohort1_early_attendance=0.85,
        cohort1_late_attendance=0.78,
        cohort2_attendance=0.75,
        cohort1_gain_rate=0.75,
        dropout_count=14,
        dropout_gain_rate=0.25,
        regular_baseline_missed=1,
        regular_midline_missed=1,
        regular_endline_missed=2,
        dropout_baseline_missed=1,
        dropout_midline_missed=4,
        dropout_endline_missed=12,
    ),
)


@dataclass(frozen=True)
class Child:
    child_id: str
    profile: SchoolProfile
    cohort: int
    grade: int
    enrol_month: str
    attendance_offset: float
    baseline_level: ReadingLevel
    dropout: bool = False


@dataclass(frozen=True)
class GenerationSummary:
    clean_rows: int
    messy_rows: int
    answer_key: dict[str, int]


def _round_quota(value: float) -> int:
    return math.floor(value + 0.5)


def _create_child(
    child_number: int,
    profile: SchoolProfile,
    cohort: int,
    dropout: bool,
    rng: random.Random,
) -> Child:
    grade = rng.randint(3, 5)
    baseline_level = ReadingLevel(
        rng.choices(
            population=list(ReadingLevel),
            weights=BASELINE_WEIGHTS[grade],
            k=1,
        )[0]
    )
    return Child(
        child_id=f"C{child_number:03d}",
        profile=profile,
        cohort=cohort,
        grade=grade,
        enrol_month="2026-06" if cohort == 1 else "2026-09",
        attendance_offset=rng.uniform(-0.08, 0.08),
        baseline_level=baseline_level,
        dropout=dropout,
    )


def _create_children(rng: random.Random) -> list[Child]:
    children: list[Child] = []
    next_id = 1

    for profile in SCHOOL_PROFILES:
        dropout_indices = set(rng.sample(range(profile.cohort1_size), profile.dropout_count))
        for index in range(profile.cohort1_size):
            children.append(
                _create_child(next_id, profile, 1, index in dropout_indices, rng)
            )
            next_id += 1
        for _ in range(profile.cohort2_size):
            children.append(_create_child(next_id, profile, 2, False, rng))
            next_id += 1

    return children


def _assign_group_gains(
    children: Sequence[Child],
    gain_rate: float,
    paths: dict[str, tuple[ReadingLevel, ReadingLevel, ReadingLevel]],
    rng: random.Random,
) -> None:
    eligible = [child for child in children if child.baseline_level < ReadingLevel.STORY]
    gain_count = _round_quota(gain_rate * len(eligible))
    gainers = rng.sample(eligible, gain_count)
    early_gainers = set(rng.sample(gainers, _round_quota(0.5 * len(gainers))))
    gainer_ids = {child.child_id for child in gainers}
    early_ids = {child.child_id for child in early_gainers}

    for child in children:
        baseline = child.baseline_level
        if child.child_id not in gainer_ids:
            paths[child.child_id] = (baseline, baseline, baseline)
            continue

        gain = 1 if rng.random() < 0.80 else 2
        endline = ReadingLevel(min(int(ReadingLevel.STORY), int(baseline) + gain))
        midline = (
            ReadingLevel(min(int(baseline) + 1, int(endline)))
            if child.child_id in early_ids
            else baseline
        )
        paths[child.child_id] = (baseline, midline, endline)


def _build_learning_paths(
    children: Sequence[Child],
    rng: random.Random,
) -> dict[str, tuple[ReadingLevel, ReadingLevel, ReadingLevel]]:
    paths: dict[str, tuple[ReadingLevel, ReadingLevel, ReadingLevel]] = {}

    for profile in SCHOOL_PROFILES:
        school_children = [child for child in children if child.profile == profile]
        cohort1_regular = [
            child for child in school_children if child.cohort == 1 and not child.dropout
        ]
        cohort1_dropouts = [
            child for child in school_children if child.cohort == 1 and child.dropout
        ]
        cohort2 = [child for child in school_children if child.cohort == 2]

        _assign_group_gains(cohort1_regular, profile.cohort1_gain_rate, paths, rng)
        if cohort1_dropouts:
            _assign_group_gains(cohort1_dropouts, profile.dropout_gain_rate, paths, rng)
        _assign_group_gains(cohort2, COHORT_2_GAIN_RATE, paths, rng)

    return paths


def _sample_missed(
    children: Sequence[Child],
    count: int,
    month_index: int,
    missed: set[tuple[str, int]],
    rng: random.Random,
) -> None:
    selected = rng.sample(list(children), count)
    missed.update((child.child_id, month_index) for child in selected)


def _choose_missed_assessments(
    children: Sequence[Child],
    rng: random.Random,
) -> set[tuple[str, int]]:
    missed: set[tuple[str, int]] = set()

    for profile in SCHOOL_PROFILES:
        school_children = [child for child in children if child.profile == profile]
        cohort1_regular = [
            child for child in school_children if child.cohort == 1 and not child.dropout
        ]
        cohort1_dropouts = [
            child for child in school_children if child.cohort == 1 and child.dropout
        ]
        cohort2 = [child for child in school_children if child.cohort == 2]

        _sample_missed(cohort1_regular, profile.regular_baseline_missed, 0, missed, rng)
        _sample_missed(cohort1_regular, profile.regular_midline_missed, 3, missed, rng)
        _sample_missed(cohort1_regular, profile.regular_endline_missed, 5, missed, rng)
        _sample_missed(cohort1_dropouts, profile.dropout_baseline_missed, 0, missed, rng)
        _sample_missed(cohort1_dropouts, profile.dropout_midline_missed, 3, missed, rng)
        _sample_missed(cohort1_dropouts, profile.dropout_endline_missed, 5, missed, rng)
        _sample_missed(cohort2, 1, 3, missed, rng)
        _sample_missed(cohort2, 2, 5, missed, rng)

    return missed


def _attendance_probability(child: Child, month_index: int) -> float:
    profile = child.profile
    if child.dropout:
        base = profile.cohort1_early_attendance * DROPOUT_ATTENDANCE_FACTORS[month_index]
    elif child.cohort == 1:
        base = (
            profile.cohort1_early_attendance
            if month_index < 3
            else profile.cohort1_late_attendance
        )
    else:
        base = profile.cohort2_attendance

    return min(0.99, max(0.02, base + child.attendance_offset))


def generate_clean_records(seed: int = CLEAN_SEED) -> list[ProgrammeRecord]:
    rng = random.Random(seed)
    children = _create_children(rng)
    learning_paths = _build_learning_paths(children, rng)
    missed_assessments = _choose_missed_assessments(children, rng)

    records: list[ProgrammeRecord] = []
    for month_index, month in enumerate(MONTHS):
        for child in children:
            if month < child.enrol_month:
                continue

            if child.cohort == 1:
                assessment_path_index = {0: 0, 3: 1, 5: 2}.get(month_index)
            else:
                assessment_path_index = {3: 0, 5: 2}.get(month_index)

            if assessment_path_index is None:
                status = AssessmentStatus.NOT_DUE
                reading_level = None
            elif (child.child_id, month_index) in missed_assessments:
                status = AssessmentStatus.MISSED
                reading_level = None
            else:
                status = AssessmentStatus.ASSESSED
                reading_level = learning_paths[child.child_id][assessment_path_index]

            sessions_held = child.profile.sessions_held[month_index]
            probability = _attendance_probability(child, month_index)
            sessions_attended = sum(
                rng.random() < probability for _ in range(sessions_held)
            )
            if status is AssessmentStatus.ASSESSED and sessions_attended == 0:
                sessions_attended = 1

            records.append(
                ProgrammeRecord(
                    child_id=child.child_id,
                    school=child.profile.school,
                    grade=child.grade,
                    enrol_month=child.enrol_month,
                    month=month,
                    sessions_held=sessions_held,
                    sessions_attended=sessions_attended,
                    assessment_status=status,
                    reading_level=reading_level,
                )
            )

    return records


def _select_indices(
    rows: list[list[str]],
    used: set[int],
    count: int,
    predicate: Callable[[list[str]], bool],
    rng: random.Random,
) -> list[int]:
    candidates = [
        index
        for index, row in enumerate(rows)
        if index not in used and predicate(row)
    ]
    if len(candidates) < count:
        raise ValueError(f"Not enough eligible rows to plant {count} errors")
    selected = rng.sample(candidates, count)
    used.update(selected)
    return selected


def inject_messy_errors(
    clean_records: Sequence[ProgrammeRecord],
    seed: int,
) -> tuple[list[list[str]], dict[str, int]]:
    rng = random.Random(seed)
    rows = [record.to_csv_row() for record in clean_records]
    used: set[int] = set()
    answer_key: dict[str, int] = {}
    column = {name: index for index, name in enumerate(HEADER)}

    selected = _select_indices(rows, used, 5, lambda row: True, rng)
    for index in selected:
        held = int(rows[index][column["sessions_held"]])
        rows[index][column["sessions_attended"]] = str(held + rng.randint(1, 3))
    answer_key["attended_greater_than_held"] = 5

    selected = _select_indices(
        rows,
        used,
        4,
        lambda row: row[column["assessment_status"]] == AssessmentStatus.ASSESSED.value,
        rng,
    )
    for index, value in zip(selected, rng.sample([7, -1, 5, 9], 4)):
        rows[index][column["reading_level"]] = str(value)
    answer_key["reading_level_out_of_range"] = 4

    selected = _select_indices(
        rows,
        used,
        3,
        lambda row: row[column["assessment_status"]] == AssessmentStatus.ASSESSED.value,
        rng,
    )
    for index in selected:
        rows[index][column["reading_level"]] = ""
    answer_key["assessed_but_level_blank"] = 3

    selected = _select_indices(
        rows,
        used,
        3,
        lambda row: row[column["assessment_status"]] != AssessmentStatus.ASSESSED.value,
        rng,
    )
    for index in selected:
        rows[index][column["reading_level"]] = "2"
    answer_key["level_on_unassessed_row"] = 3

    selected = _select_indices(
        rows,
        used,
        3,
        lambda row: row[column["assessment_status"]] != AssessmentStatus.ASSESSED.value,
        rng,
    )
    for index, value in zip(selected, rng.sample(["DONE", "Pending", "N/A"], 3)):
        rows[index][column["assessment_status"]] = value
    answer_key["invalid_assessment_status"] = 3

    selected = _select_indices(rows, used, 6, lambda row: True, rng)
    for index, value in zip(
        selected,
        rng.sample(["Schol A", "school b", "SchoolC", "Skool B", "School D", "School  C"], 6),
    ):
        rows[index][column["school"]] = value
    answer_key["misspelled_or_unknown_school"] = 6

    selected = _select_indices(rows, used, 2, lambda row: True, rng)
    for index in selected:
        rows[index][column["school"]] = ""
    answer_key["blank_school"] = 2

    selected = _select_indices(rows, used, 3, lambda row: True, rng)
    for index in selected:
        rows[index][column["sessions_held"]] = ""
    answer_key["blank_sessions_held"] = 3

    selected = _select_indices(rows, used, 2, lambda row: True, rng)
    for index, value in zip(selected, rng.sample(["six", "N/A"], 2)):
        rows[index][column["sessions_attended"]] = value
    answer_key["non_numeric_sessions_attended"] = 2

    selected = _select_indices(rows, used, 2, lambda row: True, rng)
    for index, value in zip(selected, rng.sample(["9", "three"], 2)):
        rows[index][column["grade"]] = value
    answer_key["invalid_grade"] = 2

    selected = _select_indices(rows, used, 2, lambda row: True, rng)
    for index, value in zip(selected, rng.sample(["Jul-2026", "2026-13"], 2)):
        rows[index][column["month"]] = value
    answer_key["invalid_month_format"] = 2

    duplicate_indices = _select_indices(rows, used, 5, lambda row: True, rng)
    for index in sorted(duplicate_indices, reverse=True):
        rows.insert(index + 1, rows[index].copy())
    answer_key["duplicate_rows"] = 5

    return rows, answer_key


def _write_csv(path: Path, rows: Sequence[Sequence[str]]) -> None:
    with path.open("w", encoding="utf-8", newline="") as output:
        writer = csv.writer(output, lineterminator="\n")
        writer.writerow(HEADER)
        writer.writerows(rows)


def generate_dataset(
    output_dir: Path,
    seed: int = CLEAN_SEED,
) -> GenerationSummary:
    output_dir.mkdir(parents=True, exist_ok=True)
    clean_records = generate_clean_records(seed)
    clean_rows = [record.to_csv_row() for record in clean_records]
    messy_rows, answer_key = inject_messy_errors(clean_records, seed + 1)

    _write_csv(output_dir / "sample_clean.csv", clean_rows)
    _write_csv(output_dir / "sample_messy.csv", messy_rows)

    return GenerationSummary(
        clean_rows=len(clean_rows),
        messy_rows=len(messy_rows),
        answer_key=answer_key,
    )


def main(argv: list[str] | None = None) -> GenerationSummary:
    parser = argparse.ArgumentParser(description="Generate ReadAhead Foundation sample CSV files")
    default_output_dir = Path(__file__).resolve().parents[1] / "sample"
    parser.add_argument(
        "output_dir",
        nargs="?",
        type=Path,
        default=default_output_dir,
        help="directory for generated CSV files (default: backend/sample)",
    )
    args = parser.parse_args(argv)
    summary = generate_dataset(args.output_dir)

    print(f"Generated sample_clean.csv: {summary.clean_rows} rows")
    print(f"Generated sample_messy.csv: {summary.messy_rows} rows")
    print("Answer key (planted-error counts):")
    for error, count in summary.answer_key.items():
        print(f"  {error}: {count}")
    return summary


if __name__ == "__main__":
    main()
