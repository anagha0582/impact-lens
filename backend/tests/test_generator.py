import csv
import random
from collections import Counter, defaultdict
from pathlib import Path

from app.generator import (
    CLEAN_SEED,
    MONTHS,
    SCHOOL_PROFILES,
    _build_learning_paths,
    _create_children,
    generate_dataset,
    main,
)
from app.models import AssessmentStatus, HEADER, ReadingLevel

EXPECTED_ANSWER_KEY = {
    "attended_greater_than_held": 5,
    "reading_level_out_of_range": 4,
    "assessed_but_level_blank": 3,
    "level_on_unassessed_row": 3,
    "invalid_assessment_status": 3,
    "misspelled_or_unknown_school": 6,
    "blank_school": 2,
    "blank_sessions_held": 3,
    "non_numeric_sessions_attended": 2,
    "invalid_grade": 2,
    "invalid_month_format": 2,
    "duplicate_rows": 5,
}


def read_csv(path: Path) -> list[dict[str, str]]:
    with path.open(newline="", encoding="utf-8") as source:
        reader = csv.DictReader(source)
        assert reader.fieldnames == HEADER
        return list(reader)


def test_clean_data_shape_and_month_counts(tmp_path: Path) -> None:
    generate_dataset(tmp_path)
    records = read_csv(tmp_path / "sample_clean.csv")

    assert len(records) == 780
    assert {row["child_id"] for row in records} == {
        f"C{number:03d}" for number in range(1, 151)
    }

    children_by_school: dict[str, set[str]] = defaultdict(set)
    for row in records:
        children_by_school[row["school"]].add(row["child_id"])
    assert {school: len(children) for school, children in children_by_school.items()} == {
        "School A": 45,
        "School B": 55,
        "School C": 50,
    }

    assert Counter(row["month"] for row in records) == {
        "2026-06": 110,
        "2026-07": 110,
        "2026-08": 110,
        "2026-09": 150,
        "2026-10": 150,
        "2026-11": 150,
    }


def test_clean_records_are_consistent_and_levels_do_not_decrease(tmp_path: Path) -> None:
    generate_dataset(tmp_path)
    records = read_csv(tmp_path / "sample_clean.csv")
    profile_sessions = {
        profile.school: dict(zip(MONTHS, profile.sessions_held))
        for profile in SCHOOL_PROFILES
    }
    by_child: dict[str, list[dict[str, str]]] = defaultdict(list)

    for row in records:
        attended = int(row["sessions_attended"])
        held = int(row["sessions_held"])
        assert attended <= held
        assert held == profile_sessions[row["school"]][row["month"]]

        if row["assessment_status"] == AssessmentStatus.ASSESSED.value:
            assert row["reading_level"] != ""
            assert int(row["reading_level"]) in range(5)
        else:
            assert row["reading_level"] == ""

        by_child[row["child_id"]].append(row)

    for child_rows in by_child.values():
        observed_levels = [
            int(row["reading_level"])
            for row in child_rows
            if row["assessment_status"] == AssessmentStatus.ASSESSED.value
        ]
        assert observed_levels == sorted(observed_levels)

        baseline = next(
            (
                row
                for row in child_rows
                if row["month"] == row["enrol_month"]
                and row["assessment_status"] == AssessmentStatus.ASSESSED.value
            ),
            None,
        )
        if baseline is not None and int(baseline["reading_level"]) == ReadingLevel.STORY:
            assert all(level == ReadingLevel.STORY for level in observed_levels)


def test_hidden_progression_respects_story_ceiling() -> None:
    rng = random.Random(CLEAN_SEED)
    children = _create_children(rng)
    paths = _build_learning_paths(children, rng)

    for child in children:
        if child.baseline_level is ReadingLevel.STORY:
            assert paths[child.child_id] == (
                ReadingLevel.STORY,
                ReadingLevel.STORY,
                ReadingLevel.STORY,
            )


def test_same_seed_produces_byte_identical_files(tmp_path: Path) -> None:
    first_dir = tmp_path / "first"
    second_dir = tmp_path / "second"
    generate_dataset(first_dir, seed=CLEAN_SEED)
    generate_dataset(second_dir, seed=CLEAN_SEED)

    for file_name in ("sample_clean.csv", "sample_messy.csv"):
        assert (first_dir / file_name).read_bytes() == (second_dir / file_name).read_bytes()


def test_messy_row_count_and_console_answer_key(
    tmp_path: Path,
    capsys,
) -> None:
    summary = main([str(tmp_path)])
    output = capsys.readouterr().out
    printed_counts: dict[str, int] = {}
    for line in output.splitlines():
        stripped = line.strip()
        if ":" in stripped:
            name, count = stripped.split(":", maxsplit=1)
            if name in EXPECTED_ANSWER_KEY:
                printed_counts[name] = int(count.strip())

    messy_records = read_csv(tmp_path / "sample_messy.csv")
    assert len(messy_records) == 785
    assert summary.clean_rows == 780
    assert summary.messy_rows == 785
    assert summary.answer_key == EXPECTED_ANSWER_KEY
    assert printed_counts == summary.answer_key
