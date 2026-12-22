import { useRef, useState } from "react";
import type { DragEvent } from "react";
import { MAX_BYTES } from "../api";
import { bytes } from "../format";

type Props = {
  busy: boolean;
  onAnalyze: (file: File) => void;
  onBack: () => void;
  onSample: () => void;
};

function checkFile(file: File): string | null {
  if (!/\.csv$/i.test(file.name)) return "Please choose a .csv file.";
  if (file.size === 0) return "That file is empty.";
  if (file.size > MAX_BYTES) return `That file is ${bytes(file.size)}. The limit is ${bytes(MAX_BYTES)}.`;
  return null;
}

export default function UploadPanel({ busy, onAnalyze, onBack, onSample }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [fileProblem, setFileProblem] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  function pick(f: File | undefined) {
    if (!f) return;
    setFile(f);
    setFileProblem(checkFile(f));
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    pick(e.dataTransfer.files[0]);
  }

  return (
    <section className="upload-screen">
      <button className="text-link" type="button" onClick={onBack}>
        Back to home
      </button>
      <div className="upload-layout">
        <div>
          <p className="eyebrow">Your programme file</p>
          <h1>Upload a CSV and we will read it carefully.</h1>
          <p className="hero-lede">
            Invalid rows stay out of the findings. Suggestions are hints only. Nothing is rewritten or stored.
          </p>
        </div>

        <div
          className={`dropzone${dragging ? " is-active" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <input
            ref={input}
            id="csv"
            className="visually-hidden"
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => pick(e.target.files?.[0])}
          />
          <label htmlFor="csv" className="dropzone-label">
            <strong>Drop a CSV here</strong>
            <span>or browse for a file. Up to {bytes(MAX_BYTES)}, 5,000 rows.</span>
            <span className="browse-btn">Browse files</span>
          </label>
        </div>

        {file && (
          <dl className="file-meta">
            <div>
              <dt>File</dt>
              <dd>{file.name}</dd>
            </div>
            <div>
              <dt>Size</dt>
              <dd>{bytes(file.size)}</dd>
            </div>
          </dl>
        )}
        {fileProblem && (
          <p className="problem" role="alert">
            {fileProblem}
          </p>
        )}

        <div className="hero-actions">
          <button
            className="btn btn-primary"
            type="button"
            disabled={!file || !!fileProblem || busy}
            onClick={() => file && onAnalyze(file)}
          >
            Analyse selected file
          </button>
          <button className="btn btn-secondary" type="button" disabled={busy} onClick={onSample}>
            Use fictional sample instead
          </button>
        </div>
      </div>
    </section>
  );
}
