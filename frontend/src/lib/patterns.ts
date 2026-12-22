import { cohortLabel, pct } from "../format";
import type { FindingsAvailable, LearningGroup } from "../types";

export type EvidenceItem = {
  id: string;
  label: string;
  detail: string;
};

export type InvestigationPattern = {
  id: string;
  title: string;
  observation: string;
  question: string;
  evidence: EvidenceItem[];
  chartHints: Array<
    | "school_attendance"
    | "monthly_attendance"
    | "assessment_coverage"
    | "reading_change"
    | "assessed_vs_missed"
  >;
  experimentSeed: {
    hypothesis: string;
    action: string;
    who: string;
    evidence: string;
    reviewPeriod: string;
    decision: string;
  };
};

function improvementRate(group: LearningGroup): number | null {
  return group.improvement_rate;
}

function monthlyTrend(findings: FindingsAvailable): { school: string; first: number; last: number; drop: number } | null {
  const bySchool = new Map<string, { month: string; rate: number }[]>();
  for (const row of findings.attendance.by_school_month) {
    if (!row.school || row.rate === null || !row.month) continue;
    const list = bySchool.get(row.school) ?? [];
    list.push({ month: row.month, rate: row.rate });
    bySchool.set(row.school, list);
  }

  let strongest: { school: string; first: number; last: number; drop: number } | null = null;
  for (const [school, points] of bySchool) {
    const sorted = [...points].sort((a, b) => a.month.localeCompare(b.month));
    if (sorted.length < 2) continue;
    const first = sorted[0].rate;
    const last = sorted[sorted.length - 1].rate;
    const drop = first - last;
    if (drop >= 0.05 && (!strongest || drop > strongest.drop)) {
      strongest = { school, first, last, drop };
    }
  }
  return strongest;
}

function attendanceGap(findings: FindingsAvailable): {
  school: string;
  cohort: string;
  assessed: number;
  missed: number;
  gap: number;
} | null {
  let best: {
    school: string;
    cohort: string;
    assessed: number;
    missed: number;
    gap: number;
  } | null = null;

  for (const group of findings.attrition.by_school_cohort) {
    const window = group.attendance_comparison.all_enrolled_months;
    if (window.assessed.rate === null || window.missed.rate === null) continue;
    if ((window.assessed.n ?? 0) < 10 || (window.missed.n ?? 0) < 10) continue;
    const gap = window.assessed.rate - window.missed.rate;
    if (Math.abs(gap) < 0.05) continue;
    if (!best || Math.abs(gap) > Math.abs(best.gap)) {
      best = {
        school: group.school ?? "Unknown school",
        cohort: group.cohort ?? "",
        assessed: window.assessed.rate,
        missed: window.missed.rate,
        gap,
      };
    }
  }
  return best;
}

function cohortContrast(findings: FindingsAvailable): {
  high: LearningGroup;
  low: LearningGroup;
  gap: number;
} | null {
  const usable = findings.learning.by_school_cohort.filter(
    (g) => g.improvement_rate !== null && (g.eligible_below_ceiling ?? 0) >= 10,
  );
  if (usable.length < 2) return null;
  const sorted = [...usable].sort(
    (a, b) => (b.improvement_rate ?? 0) - (a.improvement_rate ?? 0),
  );
  const high = sorted[0];
  const low = sorted[sorted.length - 1];
  const gap = (high.improvement_rate ?? 0) - (low.improvement_rate ?? 0);
  if (gap < 0.15) return null;
  return { high, low, gap };
}

/** Derive investigation leads only when the analysed findings support them. */
export function derivePatterns(findings: FindingsAvailable): InvestigationPattern[] {
  if (findings.reason_code === "no_valid_rows") return [];

  const patterns: InvestigationPattern[] = [];
  const attendance = findings.attendance.overall;
  const learning = findings.learning.overall;
  const endline = findings.assessment_coverage.endline.overall;
  const attrition = findings.attrition.overall;

  if (
    attendance.rate !== null &&
    attendance.rate >= 0.75 &&
    learning.improvement_rate !== null &&
    learning.improvement_rate < 0.5 &&
    (learning.eligible_below_ceiling ?? 0) >= 10
  ) {
    patterns.push({
      id: "attendance-vs-learning",
      title: "Present in class, quieter progress",
      observation: `Attendance sits at ${pct(attendance.rate)}, yet only ${pct(learning.improvement_rate)} of eligible children moved up at least one reading level.`,
      question: "If children are showing up, what happens in the sessions that might slow reading gains?",
      evidence: [
        {
          id: "F1",
          label: "Overall attendance",
          detail: `${attendance.sessions_attended} of ${attendance.sessions_held} sessions attended (${pct(attendance.rate)}), across ${attendance.n} children.`,
        },
        {
          id: "F2",
          label: "Reading improvement",
          detail: `${learning.gained} of ${learning.eligible_below_ceiling} eligible children improved (${pct(learning.improvement_rate)}). Children already at the top level are excluded.`,
        },
        {
          id: "F3",
          label: "Who this covers",
          detail: `Improvement only includes children assessed at baseline and endline. Missing assessments can change the picture.`,
        },
      ],
      chartHints: ["school_attendance", "reading_change"],
      experimentSeed: {
        hypothesis:
          "Children attend regularly but reading gains are small — the constraint may be what happens inside sessions (grouping, time on task, feedback), not whether children show up.",
        action:
          "Pick one school. For two weeks, have the educator log after each session: group size, minutes spent on reading, and one thing that worked or did not. Then change one thing — for example smaller reading groups or a fixed 15-minute guided-reading slot — and keep logging.",
        who: "One educator, the programme lead, and a peer observer for one joint session.",
        evidence:
          "Session logs for 10 sessions, attendance for the same weeks, and reading levels for a small group assessed mid-way.",
        reviewPeriod: "4 weeks",
        decision:
          "If the adjusted sessions show more time on reading and the small group's mid-check improves, expand the change to a second school. If the logs show no difference, stop and test a different constraint.",
      },
    });
  }

  if (
    endline.denominator > 0 &&
    endline.rate !== null &&
    endline.rate < 0.85 &&
    endline.missed > 0
  ) {
    patterns.push({
      id: "missing-endline",
      title: "The story stops before endline",
      observation: `${endline.missed} of ${endline.denominator} children due for an endline assessment were not assessed (${pct(1 - (endline.rate ?? 0))} missing).`,
      question: "Whose progress are we unable to see, and what would it take to hear from them?",
      evidence: [
        {
          id: "F1",
          label: "Endline coverage",
          detail: `${endline.assessed} assessed, ${endline.missed} missed, of ${endline.denominator} due (${pct(endline.rate)} coverage).`,
        },
        {
          id: "F2",
          label: "Attrition view",
          detail:
            attrition.missing_share === null
              ? `Endline due: ${attrition.endline_due}. Assessed: ${attrition.endline_assessed}. Missed: ${attrition.endline_missed}.`
              : `${pct(attrition.missing_share)} of children due for endline have no assessment recorded.`,
        },
        {
          id: "F3",
          label: "What missing means",
          detail: "A missed assessment is not evidence of dropout or of no learning. It only means the outcome is unknown.",
        },
      ],
      chartHints: ["assessment_coverage", "assessed_vs_missed"],
      experimentSeed: {
        hypothesis:
          "Many missed endlines may be scheduling or access problems rather than children leaving — a short catch-up window could recover a real share of the data.",
        action:
          "Pull the list of children due but missed at the school with the most misses. Contact each family within one week to offer a catch-up assessment slot, and record the reason for every remaining miss.",
        who: "Assessment lead plus one school contact who knows the families.",
        evidence:
          "Number of catch-up assessments completed, reasons recorded for remaining misses, and how many families were reached.",
        reviewPeriod: "3 weeks",
        decision:
          "If catch-up recovers a useful share of misses, build a standing catch-up week into each cycle. If misses persist, the recorded reasons become the next investigation.",
      },
    });
  }

  const contrast = cohortContrast(findings);
  if (contrast) {
    const { high, low, gap } = contrast;
    patterns.push({
      id: "cohort-contrast",
      title: "Same programme, different paths",
      observation: `${high.school} ${cohortLabel(high.cohort ?? "")} improved at ${pct(improvementRate(high))}, while ${low.school} ${cohortLabel(low.cohort ?? "")} improved at ${pct(improvementRate(low))} (a ${pct(gap)} gap).`,
      question: "What differs between these groups besides the headline rate?",
      evidence: [
        {
          id: "F1",
          label: "Higher rate group",
          detail: `${high.school} ${cohortLabel(high.cohort ?? "")}: ${high.gained} of ${high.eligible_below_ceiling} improved (${pct(high.improvement_rate)}).`,
        },
        {
          id: "F2",
          label: "Lower rate group",
          detail: `${low.school} ${cohortLabel(low.cohort ?? "")}: ${low.gained} of ${low.eligible_below_ceiling} improved (${pct(low.improvement_rate)}).`,
        },
        {
          id: "F3",
          label: "Caution",
          detail: "A higher rate does not prove a school is best-performing. Exposure, assessment coverage and starting levels can differ.",
        },
      ],
      chartHints: ["reading_change", "school_attendance", "assessment_coverage"],
      experimentSeed: {
        hypothesis:
          "The gap between high- and low-improvement groups may come from differences in session practice, grouping, or assessment completion — not from the schools themselves.",
        action:
          "For one fortnight, have educators in the higher-rate and lower-rate groups each log: session length, how children are grouped, and how many endline assessments were completed on time. Compare the two logs side by side.",
        who: "M&E lead plus one educator from each group.",
        evidence: "The two practice logs and endline completion counts for the same fortnight.",
        reviewPeriod: "1 month",
        decision:
          "If one practice difference stands out — grouping, session length, or completion — trial it in the lower-rate group for a month. If coverage is too uneven to compare fairly, fix assessment tracking first.",
      },
    });
  }

  const trend = monthlyTrend(findings);
  if (trend) {
    patterns.push({
      id: "attendance-decline",
      title: "Attendance slipping over months",
      observation: `At ${trend.school}, attendance moved from ${pct(trend.first)} early in the period to ${pct(trend.last)} later (a ${pct(trend.drop)} drop).`,
      question: "What changed for children or educators across those months?",
      evidence: [
        {
          id: "F1",
          label: "Monthly change",
          detail: `${trend.school}: ${pct(trend.first)} to ${pct(trend.last)}.`,
        },
        {
          id: "F2",
          label: "Overall attendance",
          detail:
            attendance.rate === null
              ? "Overall attendance rate is not available for this file."
              : `Programme-wide attendance is ${pct(attendance.rate)} (${attendance.sessions_attended} of ${attendance.sessions_held} sessions).`,
        },
        {
          id: "F3",
          label: "Limit",
          detail: "A decline describes the record. It does not explain why children missed sessions.",
        },
      ],
      chartHints: ["monthly_attendance", "school_attendance"],
      experimentSeed: {
        hypothesis:
          "The attendance drop at this school may line up with a specific change — holidays, staffing, transport, or a programme change — that educators and families can name.",
        action:
          "Hold a 30-minute call or visit with the school lead and two educators covering the low-attendance months. Ask what changed, then pick one barrier and trial one support for three sessions, such as a reminder call to caregivers or a make-up slot.",
        who: "School lead, one educator, and the programme coordinator.",
        evidence:
          "Attendance for the next three sessions, plus a short note listing the barriers families named and which support was tried.",
        reviewPeriod: "3 weeks",
        decision:
          "If attendance stabilises or rises and the notes point to a repeatable fix, keep the support and share it with other schools. If not, document the barriers and escalate to programme management.",
      },
    });
  }

  const gap = attendanceGap(findings);
  if (gap) {
    patterns.push({
      id: "assessed-vs-missed-attendance",
      title: "Different attendance, different visibility",
      observation: `In ${gap.school} ${cohortLabel(gap.cohort)}, children assessed at endline had ${pct(gap.assessed)} mean attendance, while those who missed endline had ${pct(gap.missed)}.`,
      question: "Are we learning most about the children who already attend more steadily?",
      evidence: [
        {
          id: "F1",
          label: "Assessed group attendance",
          detail: `${gap.school} ${cohortLabel(gap.cohort)}: mean attendance ${pct(gap.assessed)} among children assessed at endline.`,
        },
        {
          id: "F2",
          label: "Missed group attendance",
          detail: `Mean attendance ${pct(gap.missed)} among children with a missed endline assessment.`,
        },
        {
          id: "F3",
          label: "Interpretation limit",
          detail: "This comparison cannot explain why assessments were missed. Missing is not the same as no improvement.",
        },
      ],
      chartHints: ["assessed_vs_missed", "assessment_coverage"],
      experimentSeed: {
        hypothesis:
          "Children who miss endline assessments may be the same children with lower attendance — meaning results may over-represent the easiest-to-reach children.",
        action:
          "At one school, list children with missed endlines alongside their recent attendance. Have the assessment lead and a community volunteer attempt contact for each — a call, home visit, or make-up slot — and log the outcome.",
        who: "Assessment lead and one community volunteer.",
        evidence:
          "Number of missed children reached, number assessed after outreach, and attendance in the two weeks before each attempt.",
        reviewPeriod: "1 month",
        decision:
          "If outreach recovers a useful share of missed assessments, make outreach to low-attendance children standard practice. If contact fails, record why — moved, no phone, refused — because that list is itself the finding.",
      },
    });
  }

  return patterns;
}
