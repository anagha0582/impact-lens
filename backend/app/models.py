from dataclasses import dataclass
from enum import Enum, IntEnum
from typing import ClassVar

HEADER: list[str] = [
    "child_id",
    "school",
    "grade",
    "enrol_month",
    "month",
    "sessions_held",
    "sessions_attended",
    "assessment_status",
    "reading_level",
]


class ReadingLevel(IntEnum):
    BEGINNER = 0
    LETTER = 1
    WORD = 2
    PARAGRAPH = 3
    STORY = 4


class AssessmentStatus(str, Enum):
    ASSESSED = "ASSESSED"
    MISSED = "MISSED"
    NOT_DUE = "NOT_DUE"


@dataclass(frozen=True)
class ProgrammeRecord:
    HEADER: ClassVar[list[str]] = HEADER

    child_id: str
    school: str
    grade: int
    enrol_month: str
    month: str
    sessions_held: int
    sessions_attended: int
    assessment_status: AssessmentStatus
    reading_level: ReadingLevel | None

    def __post_init__(self) -> None:
        if not 0 <= self.sessions_attended <= self.sessions_held:
            raise ValueError("Sessions attended must be between zero and sessions held")
        if self.assessment_status is AssessmentStatus.ASSESSED:
            if self.reading_level is None:
                raise ValueError("Assessed records require a reading level")
        elif self.reading_level is not None:
            raise ValueError("Non-assessed records cannot have a reading level")

    def to_csv_row(self) -> list[str]:
        return [
            self.child_id,
            self.school,
            str(self.grade),
            self.enrol_month,
            self.month,
            str(self.sessions_held),
            str(self.sessions_attended),
            self.assessment_status.value,
            "" if self.reading_level is None else str(int(self.reading_level)),
        ]
