import { cohortLabel, pct } from "../format";
import type { FindingsAvailable } from "../types";

export function SchoolAttendanceChart({ findings }: { findings: FindingsAvailable }) {
  const rows = findings.attendance.by_school.filter((s) => s.school);
  if (rows.length === 0) return <p className="muted">No school attendance figures are available.</p>;

  return (
    <figure className="chart-block">
      <figcaption>Sessions attended by school</figcaption>
      <ul className="bar-list">
        {rows.map((school) => {
          const width = school.rate === null ? 0 : Math.min(100, school.rate * 100);
          return (
            <li key={school.school}>
              <div className="bar-meta">
                <span>{school.school}</span>
                <span className="mono">
                  {school.rate === null ? "n/a" : pct(school.rate)}
                  {" · "}
                  {school.sessions_attended}/{school.sessions_held}
                </span>
              </div>
              <div className="bar-track" role="img" aria-label={`${school.school} attendance ${pct(school.rate)}`}>
                <div className="bar-fill powder" style={{ width: `${width}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
      <p className="chart-note">Pooled attended sessions divided by sessions held.</p>
    </figure>
  );
}

export function MonthlyAttendanceChart({ findings }: { findings: FindingsAvailable }) {
  const schools = findings.attendance.by_school.map((s) => s.school).filter(Boolean) as string[];
  if (schools.length === 0) return <p className="muted">No monthly attendance series is available.</p>;

  return (
    <div className="spark-grid">
      {schools.map((school) => {
        const points = findings.attendance.by_school_month
          .filter((row) => row.school === school && row.rate !== null && row.month)
          .sort((a, b) => (a.month ?? "").localeCompare(b.month ?? ""));
        if (points.length === 0) return null;

        const width = 240;
        const height = 72;
        const padX = 10;
        const x = (i: number) => padX + (points.length === 1 ? 0 : (i * (width - 2 * padX)) / (points.length - 1));
        const y = (rate: number) => height - 10 - rate * (height - 22);
        const label = `${school} monthly attendance`;

        return (
          <figure key={school} className="spark-card">
            <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
              <polyline
                className="spark-line"
                fill="none"
                points={points.map((p, i) => `${x(i)},${y(p.rate ?? 0)}`).join(" ")}
              />
              {points.map((p, i) => (
                <circle key={p.month} cx={x(i)} cy={y(p.rate ?? 0)} r="3" className="spark-dot" />
              ))}
            </svg>
            <figcaption>
              <strong>{school}</strong>
              <span className="mono">
                {pct(points[0].rate, 0)} to {pct(points[points.length - 1].rate, 0)}
              </span>
            </figcaption>
          </figure>
        );
      })}
    </div>
  );
}

export function AssessmentCoverageChart({ findings }: { findings: FindingsAvailable }) {
  const rows = findings.assessment_coverage.endline.by_school_cohort;
  if (rows.length === 0) return <p className="muted">No endline coverage groups are available.</p>;

  return (
    <figure className="chart-block">
      <figcaption>Endline assessment coverage by school and cohort</figcaption>
      <ul className="bar-list">
        {rows.map((row) => {
          const width = row.rate === null ? 0 : Math.min(100, row.rate * 100);
          return (
            <li key={`${row.school}-${row.cohort}`}>
              <div className="bar-meta">
                <span>
                  {row.school} · {cohortLabel(row.cohort)}
                </span>
                <span className="mono">
                  {row.rate === null ? "n/a" : pct(row.rate)} · {row.assessed}/{row.denominator}
                </span>
              </div>
              <div className="bar-track" role="img" aria-label={`Coverage ${pct(row.rate)}`}>
                <div className="bar-fill butter" style={{ width: `${width}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
      <p className="chart-note">Assessed divided by assessed plus missed among children due.</p>
    </figure>
  );
}

export function ReadingChangeChart({ findings }: { findings: FindingsAvailable }) {
  const dist = findings.learning.overall.level_change_distribution;
  const items = [
    { label: "Declined", value: dist.declined, tone: "ink" as const },
    { label: "Unchanged", value: dist.unchanged, tone: "powder" as const },
    { label: "Up 1 level", value: dist.plus_1, tone: "butter" as const },
    { label: "Up 2+", value: dist.plus_2_or_more, tone: "powder" as const },
  ];
  const max = Math.max(...items.map((i) => i.value), 1);

  return (
    <figure className="chart-block">
      <figcaption>Reading-level change among children assessed twice</figcaption>
      <ul className="bar-list">
        {items.map((item) => (
          <li key={item.label}>
            <div className="bar-meta">
              <span>{item.label}</span>
              <span className="mono">{item.value}</span>
            </div>
            <div className="bar-track" role="img" aria-label={`${item.label}: ${item.value}`}>
              <div className={`bar-fill ${item.tone}`} style={{ width: `${(item.value / max) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
      <p className="chart-note">
        Improvement rate uses children below the top level only. {findings.learning.overall.paired_at_ceiling} children
        were already at the highest level.
      </p>
    </figure>
  );
}

export function AssessedVsMissedChart({ findings }: { findings: FindingsAvailable }) {
  const groups = findings.attrition.by_school_cohort.filter(
    (g) =>
      g.attendance_comparison.all_enrolled_months.assessed.rate !== null ||
      g.attendance_comparison.all_enrolled_months.missed.rate !== null,
  );
  if (groups.length === 0) {
    return <p className="muted">No assessed versus missed attendance comparison is available.</p>;
  }

  return (
    <figure className="chart-block">
      <figcaption>Mean attendance for assessed and missed endline groups</figcaption>
      <ul className="compare-list">
        {groups.map((group) => {
          const a = group.attendance_comparison.all_enrolled_months.assessed;
          const m = group.attendance_comparison.all_enrolled_months.missed;
          return (
            <li key={`${group.school}-${group.cohort}`}>
              <p className="compare-title">
                {group.school} · {cohortLabel(group.cohort ?? "")}
              </p>
              <div className="compare-pair">
                <div>
                  <span className="tiny-label">Assessed</span>
                  <strong>{a.rate === null ? "n/a" : pct(a.rate)}</strong>
                  <span className="mono tiny">n={a.n}</span>
                </div>
                <div>
                  <span className="tiny-label">Missed</span>
                  <strong>{m.rate === null ? "n/a" : pct(m.rate)}</strong>
                  <span className="mono tiny">n={m.n}</span>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="chart-note">Groups under 10 children are suppressed by the backend.</p>
    </figure>
  );
}
