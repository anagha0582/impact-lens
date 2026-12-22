import { cohortLabel, pct, reasonText } from "./format";
import type {
  AttendanceComparisonGroup,
  AttendanceGroup,
  AttritionGroup,
  CoverageGroup,
  FindingsAvailable,
  LearningGroup,
} from "./types";

function RateBar({ num, den, rate, reason, unit, showCount = true }: {
  num: number;
  den: number;
  rate: number | null;
  reason?: string;
  unit?: string;
  showCount?: boolean;
}) {
  if (rate === null) {
    const small = reason === "insufficient_data";
    return (
      <div className="ratebar">
        <p className="nodata">
          <b>{small ? "Suppressed" : "Not available"}</b>
          {showCount && <span className="mono"> {num} of {den}{unit ? ` ${unit}` : ""}</span>}
          {small && <span className="smalltag">small group</span>}
          {reason && <span> ({reasonText[reason] ?? reason.replace(/_/g, " ")})</span>}
        </p>
      </div>
    );
  }
  return (
    <div className="ratebar">
      <div className="track" aria-hidden="true">
        <div className="fill" style={{ width: `${Math.min(100, rate * 100)}%` }} />
      </div>
      <p>
        <b>{pct(rate)}</b>
        {showCount && <span className="mono">{num} of {den}{unit ? ` ${unit}` : ""}</span>}
      </p>
    </div>
  );
}

function Spark({ school, rows }: { school: string; rows: AttendanceGroup[] }) {
  const points = rows.filter((row) => row.school === school && row.rate !== null);
  if (points.length === 0) return null;

  const width = 220;
  const height = 64;
  const padX = 8;
  const x = (index: number) => padX + (points.length === 1 ? 0 : (index * (width - 2 * padX)) / (points.length - 1));
  const y = (rate: number) => height - 8 - rate * (height - 20);
  const label = `${school} attendance by month: ${points.map((point) => `${point.month} ${pct(point.rate, 0)}`).join(", ")}`;

  return (
    <figure className="spark">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
        <line x1={padX} x2={width - padX} y1={y(1)} y2={y(1)} className="grid" />
        <line x1={padX} x2={width - padX} y1={y(0.5)} y2={y(0.5)} className="grid" />
        <polyline
          className="line"
          fill="none"
          points={points.map((point, index) => `${x(index)},${y(point.rate ?? 0)}`).join(" ")}
        />
        {points.map((point, index) => (
          <circle key={point.month} cx={x(index)} cy={y(point.rate ?? 0)} r="2.6" className="dot" />
        ))}
      </svg>
      <figcaption>
        <b>{school}</b>
        <span className="mono">{points[0].month?.slice(5)}: {pct(points[0].rate, 0)} → {points[points.length - 1].month?.slice(5)}: {pct(points[points.length - 1].rate, 0)}</span>
      </figcaption>
    </figure>
  );
}

function LearningDetails({ group }: { group: LearningGroup }) {
  const changes = group.level_change_distribution;
  return (
    <p className="mono tiny">
      Among {group.paired_children} children assessed twice: down {changes.declined} · same {changes.unchanged} ·
      up 1 level {changes.plus_1} · up 2+ {changes.plus_2_or_more}
      {group.paired_at_ceiling > 0 && ` · ${group.paired_at_ceiling} already at the top level, excluded from the rate`}
    </p>
  );
}

function coverageRows(findings: FindingsAvailable): CoverageGroup[] {
  const groups = new Map<string, CoverageGroup>();
  for (const row of [
    ...findings.assessment_coverage.baseline.by_school_cohort,
    ...findings.assessment_coverage.endline.by_school_cohort,
  ]) {
    groups.set(`${row.school}\u0000${row.cohort}`, row);
  }
  return [...groups.values()].sort((a, b) => a.school.localeCompare(b.school) || a.cohort.localeCompare(b.cohort));
}

function coverageFor(rows: CoverageGroup[], school: string, cohort: string): CoverageGroup | undefined {
  return rows.find((row) => row.school === school && row.cohort === cohort);
}

function CoverageBlock({ findings }: { findings: FindingsAvailable }) {
  const baseline = findings.assessment_coverage.baseline.by_school_cohort;
  const endline = findings.assessment_coverage.endline.by_school_cohort;

  return (
    <section className="block" aria-labelledby="cov-h">
      <p className="micro">Assessment coverage</p>
      <h2 id="cov-h">How many assessments were actually recorded</h2>
      <div className="tablewrap">
        <table>
          <caption className="visually-hidden">Assessment coverage by school and cohort</caption>
          <thead>
            <tr><th scope="col">Group</th><th scope="col">Baseline</th><th scope="col">Endline ({findings.endline_month ?? "not available"})</th></tr>
          </thead>
          <tbody>
            {coverageRows(findings).map((group) => {
              const start = coverageFor(baseline, group.school, group.cohort);
              const finish = coverageFor(endline, group.school, group.cohort);
              return (
                <tr key={`${group.school}-${group.cohort}`}>
                  <th scope="row">{group.school}<br /><span className="tiny">{cohortLabel(group.cohort)}</span></th>
                  {[start, finish].map((point, index) => (
                    <td key={index}>
                      {point
                        ? <RateBar num={point.assessed} den={point.denominator} rate={point.rate} reason={point.reason_code} unit="assessed" />
                        : <p className="nodata">No assessment due</p>}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="tiny">Coverage is assessed ÷ (assessed + missed) among children due an assessment.</p>
    </section>
  );
}

function attendanceLabel(metric: AttendanceComparisonGroup) {
  return metric.reason_code === "insufficient_data"
    ? `suppressed (${metric.n} children; fewer than 10)`
    : pct(metric.rate);
}

function AttritionBlock({ group }: { group: AttritionGroup }) {
  const comparisons = group.attendance_comparison;
  const windows = [
    ["Across all enrolled months", comparisons.all_enrolled_months],
    ["Latest three months", comparisons.last_three_months],
  ] as const;

  return (
    <article className="attr">
      <h4>{group.school} · {cohortLabel(group.cohort ?? "")}</h4>
      <p>{group.endline_missed} of {group.endline_due} children due had no endline assessment recorded; {group.endline_assessed} were assessed.</p>
      {windows.map(([title, window]) => {
        const missed = window.missed;
        const assessed = window.assessed;
        const gap = missed.rate !== null && assessed.rate !== null
          ? (assessed.rate - missed.rate) * 100
          : null;
        return (
          <div key={title} className="pair">
            <p className="micro">{title}</p>
            <p className="tiny">Assessed at endline (n={assessed.n}): mean attendance {attendanceLabel(assessed)}</p>
            <p className="tiny">Missed endline (n={missed.n}): mean attendance {attendanceLabel(missed)}</p>
            <p className="tiny">Gap: {gap === null ? "not available for groups under 10" : `${gap.toFixed(1)} percentage points`}</p>
          </div>
        );
      })}
    </article>
  );
}

function LearningRate({ group }: { group: LearningGroup }) {
  return (
    <RateBar
      num={group.gained}
      den={group.eligible_below_ceiling}
      rate={group.improvement_rate}
      reason={group.reason_code}
      unit="children"
    />
  );
}

export default function Findings({ findings: f }: { findings: FindingsAvailable }) {
  const learning = f.learning;
  const overall = learning.overall;
  const attrition = f.attrition.by_school_cohort.filter((group) => group.endline_missed > 0);

  return (
    <>
      <section className="block" aria-labelledby="how-h">
        <p className="micro">How to read this</p>
        <h2 id="how-h">Descriptive, not causal</h2>
        <p className="callout">
          These figures describe the uploaded data. They cannot show that the programme caused any change, and missing
          assessments limit what the rates mean: improvement covers only children assessed at both points and below
          the top reading level. {f.attendance.overall.n} children across {f.attendance.by_school.length} schools.
          Endline is the latest month in the valid data: {f.endline_month ?? "not available"}.
        </p>
      </section>

      <section className="block" aria-labelledby="att-h">
        <p className="micro">Attendance</p>
        <h2 id="att-h">Sessions attended, by school</h2>
        <ul className="plain">
          {f.attendance.by_school.map((school) => (
            <li key={school.school} className="line">
              <span className="lead">{school.school}</span>
              <RateBar
                num={school.sessions_attended}
                den={school.sessions_held}
                rate={school.rate}
                reason={school.reason_code}
                unit="sessions"
              />
              <span className="mono tiny">{school.n} children</span>
            </li>
          ))}
        </ul>
        <div className="sparks" role="group" aria-label="Attendance by month, each school, on a 0 to 100 percent scale">
          {f.attendance.by_school.map((school) => (
            <Spark key={school.school} school={school.school ?? ""} rows={f.attendance.by_school_month} />
          ))}
        </div>
        <p className="tiny">Rates are pooled attended / held sessions. Each monthly chart uses the same 0-100% scale.</p>
      </section>

      <CoverageBlock findings={f} />

      <section className="block" aria-labelledby="learn-h">
        <p className="micro">Change in reading level</p>
        <h2 id="learn-h">Children who moved up at least one level</h2>
        <p>
          Only children assessed at both baseline and endline, and not already at the top level, are counted.
          Comparison rates for groups with fewer than 10 eligible children are suppressed.
        </p>
        <h3>By cohort</h3>
        <ul className="plain">
          {learning.by_cohort.map((group) => (
            <li key={group.cohort} className="line">
              <span className="lead">{cohortLabel(group.cohort ?? "")}</span>
              <LearningRate group={group} />
            </li>
          ))}
        </ul>
        <h3>By school and cohort</h3>
        <ul className="plain">
          {learning.by_school_cohort.map((group) => (
            <li key={`${group.school}-${group.cohort}`} className="line stack">
              <span className="lead">{group.school} · {cohortLabel(group.cohort ?? "")}</span>
              <LearningRate group={group} />
              <LearningDetails group={group} />
            </li>
          ))}
        </ul>
        <p className="tiny">
          All groups pooled: {overall.gained} of {overall.eligible_below_ceiling} eligible children improved
          ({pct(overall.improvement_rate)}). Pooling mixes groups with different exposure, so compare the rows above
          rather than relying on this single figure.
        </p>
        <details>
          <summary>By grade</summary>
          <div className="tablewrap">
            <table>
              <caption className="visually-hidden">Improvement by grade</caption>
              <thead><tr><th scope="col">Grade</th><th scope="col">Improved</th></tr></thead>
              <tbody>
                {learning.by_grade.map((group) => (
                  <tr key={group.grade}>
                    <th scope="row">{group.grade}</th>
                    <td><LearningRate group={group} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>

      <section className="block" aria-labelledby="attr-h">
        <p className="micro">Who is missing</p>
        <h2 id="attr-h">Children without an endline assessment</h2>
        {attrition.length === 0
          ? <p>No child has a missed endline assessment in this data.</p>
          : (
            <>
              <p>
                Where children are missing from the endline, these comparisons show their mean attendance alongside
                children who were assessed. They cannot explain why children are missing. Rates for groups under 10
                children are suppressed.
              </p>
              <div className="attrgrid">{attrition.map((group) => <AttritionBlock key={`${group.school}-${group.cohort}`} group={group} />)}</div>
            </>
          )}
      </section>

      <section className="block" aria-labelledby="sched-h">
        <p className="micro">Schedule flags</p>
        <h2 id="sched-h">Records that do not fit the expected schedule</h2>
        {f.schedule_flags.length === 0
          ? <p>No schedule flags were found for the valid rows.</p>
          : (
            <ul className="plain">
              {f.schedule_flags.map((flag) => (
                <li key={flag.code} className="line">
                  <span className="lead">{flag.code.replace(/_/g, " ").toLowerCase()}</span>
                  <span className="mono tiny">{flag.children} children</span>
                </li>
              ))}
            </ul>
          )}
      </section>

      <section className="block" aria-labelledby="lim-h">
        <p className="micro">Limits</p>
        <h2 id="lim-h">What this report cannot tell you</h2>
        <ul>
          <li>There is no comparison group, so these results cannot show that the programme caused any change.</li>
          <li>Improvement rates describe only children assessed at baseline and endline; missing assessments may change the picture.</li>
          <li>Attendance and assessment records cannot explain the reasons behind absences or differences between groups.</li>
        </ul>
        <details>
          <summary>How each number is defined</summary>
          <dl className="defs">
            <div><dt className="mono">attendance rate</dt><dd>Sessions attended divided by sessions held, pooled within each group.</dd></div>
            <div><dt className="mono">assessment coverage</dt><dd>Assessed divided by assessed plus missed among assessments due.</dd></div>
            <div><dt className="mono">improvement rate</dt><dd>Paired children who gained at least one level, divided by paired children below the top level at baseline.</dd></div>
            <div><dt className="mono">attendance comparison</dt><dd>Mean of each child's pooled attendance rate over the stated months.</dd></div>
          </dl>
        </details>
      </section>
    </>
  );
}
