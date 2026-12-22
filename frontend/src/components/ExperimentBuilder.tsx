import { useEffect, useMemo, useState } from "react";
import type { InvestigationPattern } from "../lib/patterns";

type SavedExperiment = {
  patternId: string;
  hypothesis: string;
  action: string;
  who: string;
  evidence: string;
  reviewPeriod: string;
  decision: string;
  savedAt: string;
};

const STORAGE_KEY = "impactlens-experiment";

type Props = {
  patterns: InvestigationPattern[];
  selectedId: string | null;
};

export default function ExperimentBuilder({ patterns, selectedId }: Props) {
  const seed = useMemo(() => {
    const match = patterns.find((p) => p.id === selectedId) ?? patterns[0];
    return match?.experimentSeed ?? null;
  }, [patterns, selectedId]);

  const [patternId, setPatternId] = useState(selectedId ?? patterns[0]?.id ?? "");
  const [action, setAction] = useState(seed?.action ?? "");
  const [reviewPeriod, setReviewPeriod] = useState(seed?.reviewPeriod ?? "");
  const [saved, setSaved] = useState<SavedExperiment | null>(null);
  const [copied, setCopied] = useState(false);

  const active = patterns.find((p) => p.id === patternId) ?? patterns[0];

  useEffect(() => {
    if (selectedId) setPatternId(selectedId);
  }, [selectedId]);

  useEffect(() => {
    const match = patterns.find((p) => p.id === patternId);
    if (!match) return;
    setAction(match.experimentSeed.action);
    setReviewPeriod(match.experimentSeed.reviewPeriod);
  }, [patternId, patterns]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setSaved(JSON.parse(raw) as SavedExperiment);
    } catch {
      /* ignore */
    }
  }, []);

  if (!active) {
    return (
      <section className="stage-panel">
        <h2>Small steps. Better questions.</h2>
        <p>No investigation lead is available yet, so there is no experiment to shape from the findings.</p>
      </section>
    );
  }

  function save() {
    if (!active) return;
    const payload: SavedExperiment = {
      patternId: active.id,
      hypothesis: active.experimentSeed.hypothesis,
      action,
      who: active.experimentSeed.who,
      evidence: active.experimentSeed.evidence,
      reviewPeriod,
      decision: active.experimentSeed.decision,
      savedAt: new Date().toISOString(),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    setSaved(payload);
  }

  async function copyPlan() {
    if (!active) return;
    const text = [
      "ImpactLens action plan",
      `Lead: ${active.title}`,
      `Hypothesis: ${active.experimentSeed.hypothesis}`,
      `Action: ${action}`,
      `Who: ${active.experimentSeed.who}`,
      `Evidence to collect: ${active.experimentSeed.evidence}`,
      `Review period: ${reviewPeriod}`,
      `How to decide: ${active.experimentSeed.decision}`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="stage-panel act-stage">
      <header className="stage-header">
        <h2>Small steps. Better questions.</h2>
        <p>
          Shape one realistic learning experiment from the selected investigation. This is a next step to learn from,
          not a promise that outcomes will improve.
        </p>
      </header>

      <label className="field">
        <span className="tiny-label">Investigation lead</span>
        <select value={active.id} onChange={(e) => setPatternId(e.target.value)}>
          {patterns.map((pattern) => (
            <option key={pattern.id} value={pattern.id}>
              {pattern.title}
            </option>
          ))}
        </select>
      </label>

      <div className="experiment-grid">
        <article className="experiment-card">
          <h3>Hypothesis</h3>
          <p>{active.experimentSeed.hypothesis}</p>
        </article>
        <article className="experiment-card">
          <h3>Who could be involved</h3>
          <p>{active.experimentSeed.who}</p>
        </article>
        <article className="experiment-card">
          <h3>Evidence to collect</h3>
          <p>{active.experimentSeed.evidence}</p>
        </article>
        <article className="experiment-card">
          <h3>How to decide</h3>
          <p>{active.experimentSeed.decision}</p>
        </article>
      </div>

      <label className="field">
        <span className="tiny-label">Practical action</span>
        <textarea rows={3} value={action} onChange={(e) => setAction(e.target.value)} />
      </label>
      <label className="field">
        <span className="tiny-label">Review period</span>
        <input value={reviewPeriod} onChange={(e) => setReviewPeriod(e.target.value)} />
      </label>

      <div className="hero-actions">
        <button className="btn btn-primary" type="button" onClick={save}>
          Save locally
        </button>
        <button className="btn btn-secondary" type="button" onClick={copyPlan}>
          {copied ? "Copied" : "Copy action plan"}
        </button>
      </div>

      {saved && (
        <div className="completion" role="status">
          <h3>You&apos;ve turned data into a next step.</h3>
          <p>
            Saved experiment for &quot;{patterns.find((p) => p.id === saved.patternId)?.title ?? saved.patternId}&quot;.
            Review it with colleagues, then come back after {saved.reviewPeriod}.
          </p>
        </div>
      )}
    </section>
  );
}
