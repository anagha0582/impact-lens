export type Stage = "discover" | "investigate" | "act";

const STAGES: { id: Stage; label: string }[] = [
  { id: "discover", label: "Discover" },
  { id: "investigate", label: "Investigate" },
  { id: "act", label: "Act" },
];

type Props = {
  stage: Stage;
  onChange: (stage: Stage) => void;
  sourceLabel: string;
  fictional: boolean;
};

export default function JourneyNavigation({ stage, onChange, sourceLabel, fictional }: Props) {
  return (
    <div className="journey-bar">
      <div className="journey-meta">
        <p className="eyebrow">Investigation</p>
        <p className="journey-source">
          {sourceLabel}
          {fictional ? " (fictional sample)" : ""}
        </p>
      </div>
      <nav className="stage-tabs" aria-label="Investigation stages">
        {STAGES.map((item) => (
          <button
            key={item.id}
            type="button"
            className={stage === item.id ? "stage-tab is-active" : "stage-tab"}
            aria-current={stage === item.id ? "step" : undefined}
            onClick={() => onChange(item.id)}
          >
            {item.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
