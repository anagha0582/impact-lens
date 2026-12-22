import { pct } from "../format";
import type { AnalyzeResponse } from "../types";
import type { InvestigationPattern } from "../lib/patterns";
import InvestigationCard from "./InvestigationCard";

type Props = {
  data: AnalyzeResponse;
  patterns: InvestigationPattern[];
  onInvestigate: (id: string) => void;
};

function Metric({
  label,
  value,
  detail,
  note,
}: {
  label: string;
  value: string;
  detail: string;
  note: string;
}) {
  return (
    <article className="metric-tile">
      <p className="tiny-label">{label}</p>
      <p className="metric-value">{value}</p>
      <p className="metric-detail mono">{detail}</p>
      <p className="metric-note">{note}</p>
    </article>
  );
}

export default function ProgrammeOverview({ data, patterns, onInvestigate }: Props) {
  const f = data.findings;
  const attendance = f.attendance.overall;
  const learning = f.learning.overall;
  const endline = f.assessment_coverage.endline.overall;
  const attrition = f.attrition.overall;

  return (
    <section className="stage-panel">
      <header className="stage-header">
        <h2>Programme at a glance</h2>
        <p>
          {attendance.n} children across {f.attendance.by_school.length} schools. Endline month:{" "}
          {f.endline_month ?? "not available"}. These figures describe the file. They do not prove the programme caused
          change.
        </p>
      </header>

      <div className="metric-grid">
        <Metric
          label="Attendance"
          value={attendance.rate === null ? "n/a" : pct(attendance.rate)}
          detail={`${attendance.sessions_attended} of ${attendance.sessions_held} sessions`}
          note={attendance.reason_code ? "Rate unavailable for this group size or denominator." : "Pooled sessions attended."}
        />
        <Metric
          label="Reading improvement"
          value={learning.improvement_rate === null ? "n/a" : pct(learning.improvement_rate)}
          detail={`${learning.gained} of ${learning.eligible_below_ceiling} eligible children`}
          note="Only children assessed twice and below the top level."
        />
        <Metric
          label="Endline coverage"
          value={endline.rate === null ? "n/a" : pct(endline.rate)}
          detail={`${endline.assessed} assessed · ${endline.missed} missed · ${endline.denominator} due`}
          note="Coverage among children due an endline assessment."
        />
        <Metric
          label="Missing at endline"
          value={attrition.missing_share === null ? "n/a" : pct(attrition.missing_share)}
          detail={`${attrition.endline_missed} of ${attrition.endline_due} due`}
          note="Missing is unknown outcome, not proven dropout."
        />
      </div>

      <div className="worth-block">
        <div className="worth-copy">
          <h3>Something worth looking into...</h3>
          <p>
            {patterns.length === 0
              ? "No strong investigation leads stood out from the available rates. You can still open Investigate to review evidence and missing voices."
              : "These leads come from the analysed findings only. Pick one to open the investigation notebook."}
          </p>
        </div>
        <div className="lead-grid">
          {patterns.map((pattern) => (
            <InvestigationCard key={pattern.id} pattern={pattern} onInvestigate={onInvestigate} />
          ))}
        </div>
      </div>
    </section>
  );
}
