import type { InvestigationPattern } from "../lib/patterns";

type Props = {
  pattern: InvestigationPattern;
  onInvestigate: (id: string) => void;
  selected?: boolean;
};

export default function InvestigationCard({ pattern, onInvestigate, selected }: Props) {
  return (
    <article className={selected ? "lead-card is-selected" : "lead-card"}>
      <h4>{pattern.title}</h4>
      <p>{pattern.observation}</p>
      <p className="lead-question">
        <span className="tiny-label">Question</span>
        {pattern.question}
      </p>
      <button className="btn btn-primary" type="button" onClick={() => onInvestigate(pattern.id)}>
        Investigate this
      </button>
    </article>
  );
}
