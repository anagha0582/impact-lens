import { useMemo, useState } from "react";
import { pct } from "../format";
import type { FindingsAvailable } from "../types";

type Props = {
  findings: FindingsAvailable;
};

type Category = "assessed" | "missed";

const MAX_DOTS = 120;

export default function MissingVoices({ findings }: Props) {
  const endline = findings.assessment_coverage.endline.overall;
  const [active, setActive] = useState<Category | null>(null);

  const visual = useMemo(() => {
    const due = endline.denominator;
    const assessed = endline.assessed;
    const missed = endline.missed;
    if (due <= 0) return null;

    const proportional = due > MAX_DOTS;
    const scale = proportional ? MAX_DOTS / due : 1;
    const assessedDots = Math.max(assessed > 0 ? 1 : 0, Math.round(assessed * scale));
    const missedDots = Math.max(missed > 0 ? 1 : 0, Math.round(missed * scale));
    // Keep total near the scaled due count without inventing categories.
    const totalDots = Math.min(MAX_DOTS, assessedDots + missedDots);

    const dots: Category[] = [
      ...Array(Math.min(assessedDots, totalDots)).fill("assessed"),
      ...Array(Math.max(0, totalDots - Math.min(assessedDots, totalDots))).fill("missed"),
    ];

    return { due, assessed, missed, proportional, dots, scale };
  }, [endline]);

  if (!visual) {
    return (
      <section className="missing-voices empty-state">
        <h3>The Missing Voices</h3>
        <p>
          No children were due for an endline assessment in this file, so this view has nothing to represent yet.
        </p>
      </section>
    );
  }

  const assessedShare = visual.due === 0 ? null : visual.assessed / visual.due;
  const missedShare = visual.due === 0 ? null : visual.missed / visual.due;

  return (
    <section className="missing-voices">
      <div className="missing-copy">
        <p className="eyebrow">Signature view</p>
        <h3>The Missing Voices</h3>
        <p className="missing-statement">
          We know how some children progressed. But what about the children we couldn&apos;t assess?
        </p>
        <p>
          {visual.assessed} children were assessed at endline ({pct(assessedShare)}). {visual.missed} children due for
          assessment were not assessed ({pct(missedShare)}). Missing assessments limit how far any learning rate can
          speak for the whole programme.
        </p>
        <p className="metric-note">
          A missed assessment does not mean a child dropped out or failed to improve. It means their outcome is not in
          this dataset.
        </p>
        <div className="legend-row">
          <button
            type="button"
            className={active === "assessed" ? "legend-btn is-on" : "legend-btn"}
            onClick={() => setActive(active === "assessed" ? null : "assessed")}
            onMouseEnter={() => setActive("assessed")}
            onFocus={() => setActive("assessed")}
            onMouseLeave={() => setActive(null)}
            onBlur={() => setActive(null)}
          >
            <span className="swatch powder" aria-hidden="true" />
            Assessed · {visual.assessed}
          </button>
          <button
            type="button"
            className={active === "missed" ? "legend-btn is-on" : "legend-btn"}
            onClick={() => setActive(active === "missed" ? null : "missed")}
            onMouseEnter={() => setActive("missed")}
            onFocus={() => setActive("missed")}
            onMouseLeave={() => setActive(null)}
            onBlur={() => setActive(null)}
          >
            <span className="swatch butter" aria-hidden="true" />
            Missed · {visual.missed}
          </button>
        </div>
        {active === "assessed" && (
          <p className="hover-note" role="status">
            Assessed children have an endline reading level in the file. Improvement rates can include them when they
            also have a baseline and were below the top level.
          </p>
        )}
        {active === "missed" && (
          <p className="hover-note" role="status">
            Missed children were due an endline assessment but none was recorded. Their learning change is unknown here.
          </p>
        )}
      </div>

      <div className="voice-field" role="img" aria-label={`Visual of ${visual.due} children due for endline assessment`}>
        {visual.proportional && (
          <p className="proportional-tag">Proportional view · each mark stands for about {(1 / visual.scale).toFixed(1)} children</p>
        )}
        <div className="dot-field">
          {visual.dots.map((kind, index) => (
            <button
              key={`${kind}-${index}`}
              type="button"
              className={`voice-dot ${kind}${active && active !== kind ? " is-dim" : ""}${active === kind ? " is-hot" : ""}`}
              aria-label={kind === "assessed" ? "Assessed child mark" : "Missed assessment mark"}
              onClick={() => setActive(active === kind ? null : kind)}
              onMouseEnter={() => setActive(kind)}
              onFocus={() => setActive(kind)}
              onMouseLeave={() => setActive(null)}
              onBlur={() => setActive(null)}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
