import { useState } from "react";

/** Hypothetical planning playground. Clearly separate from observed findings. */
export default function WhatIfLab() {
  const [children, setChildren] = useState(120);
  const [educators, setEducators] = useState(6);
  const [sessions, setSessions] = useState(16);

  const childrenPerEducator = educators === 0 ? null : children / educators;
  const sessionsPerEducator = educators === 0 ? null : sessions / educators;

  return (
    <section className="what-if">
      <div className="what-if-copy">
        <p className="eyebrow">Optional playground</p>
        <h3>What-if Lab</h3>
        <p>
          Adjust hypothetical planning inputs. These sliders are not your programme data and do not predict learning
          improvement.
        </p>
      </div>

      <div className="what-if-controls">
        <label className="slider-field">
          <span>Enrolled children · {children}</span>
          <input
            type="range"
            min={20}
            max={400}
            step={5}
            value={children}
            onChange={(e) => setChildren(Number(e.target.value))}
          />
        </label>
        <label className="slider-field">
          <span>Educators · {educators}</span>
          <input
            type="range"
            min={1}
            max={40}
            value={educators}
            onChange={(e) => setEducators(Number(e.target.value))}
          />
        </label>
        <label className="slider-field">
          <span>Planned sessions this month · {sessions}</span>
          <input
            type="range"
            min={1}
            max={40}
            value={sessions}
            onChange={(e) => setSessions(Number(e.target.value))}
          />
        </label>
      </div>

      <div className="ratio-board" aria-live="polite">
        <article>
          <p className="tiny-label">Children per educator</p>
          <p className="metric-value">{childrenPerEducator === null ? "n/a" : childrenPerEducator.toFixed(1)}</p>
        </article>
        <article>
          <p className="tiny-label">Sessions per educator</p>
          <p className="metric-value">{sessionsPerEducator === null ? "n/a" : sessionsPerEducator.toFixed(1)}</p>
        </article>
        <div className="ratio-visual" aria-hidden="true">
          {Array.from({ length: Math.min(24, educators) }).map((_, index) => (
            <span
              key={index}
              className="educator-block"
              style={{ flexGrow: Math.max(1, Math.round((childrenPerEducator ?? 1) / 5)) }}
            />
          ))}
        </div>
      </div>
      <p className="metric-note">Planning ratios only. No learning outcome is forecast from these inputs.</p>
    </section>
  );
}
