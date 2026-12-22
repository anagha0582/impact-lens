import { pct } from "../format";
import type { FindingsAvailable } from "../types";
import type { EvidenceItem, InvestigationPattern } from "./patterns";

export type SecondOpinionResult = {
  mode: "rule-based";
  supports: string;
  doesNotSupport: string;
  evidence: EvidenceItem[];
  betterQuestion: string;
};

export const SUGGESTED_STATEMENTS = [
  "High attendance means our programme is successful.",
  "Children who missed assessments probably did not improve.",
  "The school with the highest improvement rate is our best-performing school.",
  "Missing endline assessments mean children dropped out.",
] as const;

function pushUnique(items: EvidenceItem[], item: EvidenceItem) {
  if (!items.some((existing) => existing.id === item.id && existing.detail === item.detail)) {
    items.push(item);
  }
}

/** Rule-based second opinion using only aggregate findings. Clearly not an LLM. */
export function ruleBasedSecondOpinion(
  statement: string,
  findings: FindingsAvailable,
  active?: InvestigationPattern | null,
): SecondOpinionResult {
  const text = statement.trim().toLowerCase();
  const evidence: EvidenceItem[] = [];
  const attendance = findings.attendance.overall;
  const learning = findings.learning.overall;
  const endline = findings.assessment_coverage.endline.overall;

  if (active) {
    for (const item of active.evidence.slice(0, 3)) pushUnique(evidence, item);
  }

  if (text.includes("attendance") && (text.includes("success") || text.includes("successful"))) {
    pushUnique(evidence, {
      id: "F1",
      label: "Attendance in the file",
      detail:
        attendance.rate === null
          ? "Overall attendance rate is not available."
          : `Attendance is ${pct(attendance.rate)} (${attendance.sessions_attended} of ${attendance.sessions_held} sessions).`,
    });
    pushUnique(evidence, {
      id: "F2",
      label: "Learning change",
      detail:
        learning.improvement_rate === null
          ? "An overall improvement rate is not available for eligible children."
          : `Among eligible children assessed twice, ${pct(learning.improvement_rate)} improved by at least one level.`,
    });
    return {
      mode: "rule-based",
      supports: "The data can describe how often children attended recorded sessions.",
      doesNotSupport:
        "Attendance alone cannot show that the programme caused success. Learning change, assessment coverage and missing voices still matter.",
      evidence,
      betterQuestion: "Where is attendance strong, and what else do we know about learning and assessment coverage there?",
    };
  }

  if (
    (text.includes("missed") || text.includes("missing")) &&
    (text.includes("improve") || text.includes("did not") || text.includes("didn't"))
  ) {
    pushUnique(evidence, {
      id: "F1",
      label: "Endline coverage",
      detail:
        endline.denominator === 0
          ? "No children were due for an endline assessment in this file."
          : `${endline.missed} of ${endline.denominator} due children were not assessed.`,
    });
    pushUnique(evidence, {
      id: "F2",
      label: "What improvement covers",
      detail: "Improvement rates only include children assessed at baseline and endline and below the top reading level.",
    });
    return {
      mode: "rule-based",
      supports: "The file shows which children due for endline were assessed or missed.",
      doesNotSupport:
        "A missed assessment does not show that a child failed to improve. It only means their outcome is unknown in this dataset.",
      evidence,
      betterQuestion: "What would it take to assess more of the children whose outcomes are currently invisible?",
    };
  }

  if (text.includes("best") || text.includes("highest improvement") || text.includes("best-performing")) {
    const ranked = findings.learning.by_school_cohort
      .filter((g) => g.improvement_rate !== null && (g.eligible_below_ceiling ?? 0) >= 10)
      .sort((a, b) => (b.improvement_rate ?? 0) - (a.improvement_rate ?? 0));
    if (ranked[0]) {
      pushUnique(evidence, {
        id: "F1",
        label: "Highest available rate",
        detail: `${ranked[0].school} ${ranked[0].cohort ?? ""}: ${pct(ranked[0].improvement_rate)} (${ranked[0].gained} of ${ranked[0].eligible_below_ceiling}).`,
      });
    }
    pushUnique(evidence, {
      id: "F2",
      label: "Comparison limit",
      detail: "Rates can differ because of coverage, starting level, cohort timing or small samples, not only programme quality.",
    });
    return {
      mode: "rule-based",
      supports: "You can compare descriptive improvement rates where enough eligible children were assessed twice.",
      doesNotSupport:
        "The highest rate does not prove a school is best-performing, and it cannot show that the programme caused the difference.",
      evidence,
      betterQuestion: "What else differs between the higher-rate and lower-rate groups besides the headline percentage?",
    };
  }

  if (text.includes("drop out") || text.includes("dropped out") || text.includes("dropout")) {
    pushUnique(evidence, {
      id: "F1",
      label: "Missed endline",
      detail:
        endline.denominator === 0
          ? "No endline assessments were due."
          : `${endline.missed} missed endline assessments are recorded among ${endline.denominator} due.`,
    });
    return {
      mode: "rule-based",
      supports: "The data can show that an endline assessment was not recorded.",
      doesNotSupport:
        "A missed assessment is not evidence that a child dropped out. Attendance and assessment records cannot confirm exit reasons.",
      evidence,
      betterQuestion: "Which children are missing from endline, and what contact attempts are still possible?",
    };
  }

  pushUnique(evidence, {
    id: "F1",
    label: "What the file contains",
    detail: `Valid rows describe attendance, assessment coverage and reading-level change for ${attendance.n} children across ${findings.attendance.by_school.length} schools.`,
  });
  pushUnique(evidence, {
    id: "F2",
    label: "Descriptive limit",
    detail: "These figures describe the uploaded data. They cannot show causation or fill gaps where assessments are missing.",
  });

  return {
    mode: "rule-based",
    supports: "The available findings can check parts of a claim against attendance, coverage or learning rates where denominators exist.",
    doesNotSupport:
      "The data cannot confirm programme effectiveness, invent missing outcomes, or turn a single rate into a full success story.",
    evidence,
    betterQuestion: "Which part of this claim can be checked with a denominator in the current file, and which part stays unknown?",
  };
}
