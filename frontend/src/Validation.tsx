import { useMemo, useState } from "react";
import type { AnalyzeResponse } from "./types";

const PAGE = 100;

export default function Validation({ data }: { data: AnalyzeResponse }) {
  const { issues, summary_by_code } = data.validation;
  const [severity, setSeverity] = useState("all");
  const [code, setCode] = useState("all");
  const [text, setText] = useState("");
  const [shown, setShown] = useState(PAGE);

  const errors = issues.filter((i) => i.severity === "error").length;
  const warnings = issues.length - errors;

  const filtered = useMemo(() => {
    const t = text.trim().toLowerCase();
    return issues.filter((i) =>
      (severity === "all" || i.severity === severity) &&
      (code === "all" || i.code === code) &&
      (!t || `${i.message} ${i.column ?? ""} ${i.code}`.toLowerCase().includes(t)));
  }, [issues, severity, code, text]);

  return (
    <section className="block" aria-labelledby="validation-h">
      <p className="micro">Data check</p>
      <h2 id="validation-h">
        {issues.length === 0 ? "No problems found in the file" : `${errors} errors and ${warnings} warnings found`}
      </h2>
      {issues.length === 0 ? (
        <p>Every row passed the checks, so all {data.file.rows_valid} rows are used below.</p>
      ) : (
        <>
          <p>
            Rows with an error are left out of the findings. Nothing was corrected or guessed: suggestions are
            hints for you to check, never applied.
          </p>
          <ul className="chips" aria-label="Issues by type">
            {Object.entries(summary_by_code).map(([c, n]) => (
              <li key={c}>
                <button className={code === c ? "chip on" : "chip"} aria-pressed={code === c}
                  onClick={() => { setCode(code === c ? "all" : c); setShown(PAGE); }}>
                  <span className="mono">{c}</span> <b>{n}</b>
                </button>
              </li>
            ))}
          </ul>
          <div className="filters">
            <label>Severity
              <select value={severity} onChange={(e) => { setSeverity(e.target.value); setShown(PAGE); }}>
                <option value="all">All</option><option value="error">Errors</option><option value="warning">Warnings</option>
              </select>
            </label>
            <label>Search
              <input type="search" value={text} onChange={(e) => { setText(e.target.value); setShown(PAGE); }} placeholder="column or message" />
            </label>
            <p className="count" aria-live="polite">Showing {Math.min(shown, filtered.length)} of {filtered.length}</p>
          </div>
          <div className="tablewrap">
            <table>
              <caption className="visually-hidden">Validation issues</caption>
              <thead>
                <tr><th scope="col">Row</th><th scope="col">Severity</th><th scope="col">Column</th><th scope="col">Code</th><th scope="col">What is wrong</th><th scope="col">Suggestion (not applied)</th></tr>
              </thead>
              <tbody>
                {filtered.slice(0, shown).map((i, k) => (
                  <tr key={`${i.row}-${i.code}-${k}`}>
                    <td className="num">{i.row ?? "-"}</td>
                    <td><span className={`sev ${i.severity}`}>{i.severity === "error" ? "Error" : "Warning"}</span></td>
                    <td className="mono">{i.column ?? "-"}</td>
                    <td className="mono">{i.code}</td>
                    <td>{i.message}</td>
                    <td>{i.suggestion ? <>Possibly <b>{i.suggestion}</b></> : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {shown < filtered.length && <button className="quiet" onClick={() => setShown(shown + PAGE)}>Show {Math.min(PAGE, filtered.length - shown)} more</button>}
        </>
      )}
    </section>
  );
}
