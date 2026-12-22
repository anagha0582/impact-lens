import type { FindingsAvailable } from "../types";
import type { InvestigationPattern } from "../lib/patterns";
import EvidenceCard from "./EvidenceCard";
import {
  AssessedVsMissedChart,
  AssessmentCoverageChart,
  MonthlyAttendanceChart,
  ReadingChangeChart,
  SchoolAttendanceChart,
} from "./Charts";

type Props = {
  pattern: InvestigationPattern;
  findings: FindingsAvailable;
};

function ChartFor({ hint, findings }: { hint: InvestigationPattern["chartHints"][number]; findings: FindingsAvailable }) {
  switch (hint) {
    case "school_attendance":
      return <SchoolAttendanceChart findings={findings} />;
    case "monthly_attendance":
      return <MonthlyAttendanceChart findings={findings} />;
    case "assessment_coverage":
      return <AssessmentCoverageChart findings={findings} />;
    case "reading_change":
      return <ReadingChangeChart findings={findings} />;
    case "assessed_vs_missed":
      return <AssessedVsMissedChart findings={findings} />;
    default:
      return null;
  }
}

export default function InvestigationDetail({ pattern, findings }: Props) {
  return (
    <article className="notebook">
      <header className="notebook-head">
        <p className="eyebrow">Investigation notebook</p>
        <h3>{pattern.title}</h3>
      </header>

      <section className="notebook-section">
        <h4>What we noticed</h4>
        <p>{pattern.observation}</p>
        <p className="lead-question">{pattern.question}</p>
      </section>

      <section className="notebook-section">
        <h4>What the data tells us</h4>
        <div className="evidence-stack">
          {pattern.evidence.map((item) => (
            <EvidenceCard key={item.id} item={item} />
          ))}
        </div>
        <div className="notebook-charts">
          {pattern.chartHints.map((hint) => (
            <ChartFor key={hint} hint={hint} findings={findings} />
          ))}
        </div>
      </section>

      <section className="notebook-section butter-panel">
        <h4>What we still don&apos;t know</h4>
        <ul className="plain-list">
          <li>Why children missed sessions or assessments.</li>
          <li>Whether any change was caused by the programme.</li>
          <li>How children without endline assessments progressed.</li>
        </ul>
      </section>

      <section className="notebook-section">
        <h4>What we could explore next</h4>
        <p>{pattern.experimentSeed.hypothesis}</p>
        <p className="metric-note">Move to Act when you want to shape this into a small experiment.</p>
      </section>
    </article>
  );
}
