import { useState } from "react";
import type { EvidenceItem } from "../lib/patterns";

type Props = {
  item: EvidenceItem;
};

export default function EvidenceCard({ item }: Props) {
  const [open, setOpen] = useState(true);

  return (
    <div className="evidence-card">
      <button
        type="button"
        className="evidence-toggle"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="evidence-id">{item.id}</span>
        <span>{item.label}</span>
        <span className="evidence-caret" aria-hidden="true">
          {open ? "−" : "+"}
        </span>
      </button>
      {open && <p className="evidence-detail">{item.detail}</p>}
    </div>
  );
}
