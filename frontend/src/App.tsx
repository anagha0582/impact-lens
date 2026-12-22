import { useEffect, useMemo, useState } from "react";
import { analyze, analyzeSample, ApiError } from "./api";
import type { AnalyzeResponse } from "./types";
import { derivePatterns } from "./lib/patterns";
import LandingPage from "./components/LandingPage";
import UploadPanel from "./components/UploadPanel";
import Logo from "./components/Logo";
import JourneyNavigation, { type Stage } from "./components/JourneyNavigation";
import ProgrammeOverview from "./components/ProgrammeOverview";
import InvestigationCard from "./components/InvestigationCard";
import InvestigationDetail from "./components/InvestigationDetail";
import MissingVoices from "./components/MissingVoices";
import SecondOpinion from "./components/SecondOpinion";
import ExperimentBuilder from "./components/ExperimentBuilder";
import DataQualityPanel from "./components/DataQualityPanel";
import WhatIfLab from "./components/WhatIfLab";
import Findings from "./Findings";

type AppState =
  | { screen: "landing" | "upload" }
  | { screen: "loading"; label: string }
  | { screen: "error"; code: string; message: string }
  | { screen: "journey"; source: string; fictional: boolean; data: AnalyzeResponse };

export default function App() {
  const [state, setState] = useState<AppState>({ screen: "landing" });
  const [stage, setStage] = useState<Stage>("discover");
  const [activePatternId, setActivePatternId] = useState<string | null>(null);
  const [showAllData, setShowAllData] = useState(false);

  const busy = state.screen === "loading";
  const journeyData = state.screen === "journey" ? state.data : null;
  const patterns = useMemo(
    () => (journeyData ? derivePatterns(journeyData.findings) : []),
    [journeyData],
  );
  const activePattern = patterns.find((p) => p.id === activePatternId) ?? patterns[0] ?? null;

  async function run(label: string, source: string, fictional: boolean, job: () => Promise<AnalyzeResponse>) {
    setState({ screen: "loading", label });
    setStage("discover");
    setActivePatternId(null);
    setShowAllData(false);
    try {
      const data = await job();
      setState({ screen: "journey", source, fictional, data });
      const nextPatterns = derivePatterns(data.findings);
      setActivePatternId(nextPatterns[0]?.id ?? null);
    } catch (e) {
      const err = e instanceof ApiError ? e : new ApiError("UNEXPECTED", "Something unexpected went wrong.");
      setState({ screen: "error", code: err.code, message: err.message });
    }
  }

  useEffect(() => {
    if (state.screen !== "journey") return;
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [stage, state.screen]);

  function goToStage(next: Stage) {
    setStage(next);
  }

  function openInvestigate(id: string) {
    setActivePatternId(id);
    goToStage("investigate");
  }

  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>

      {state.screen === "landing" && (
        <LandingPage
          busy={busy}
          onSample={() => run("Loading the sample programme…", "Sample programme", true, analyzeSample)}
          onUpload={() => setState({ screen: "upload" })}
        />
      )}

      {state.screen === "upload" && (
        <div className="app-shell">
          <header className="site-nav compact">
            <button className="brand-link" type="button" onClick={() => setState({ screen: "landing" })}>
              <Logo />
            </button>
          </header>
          <main id="main">
            <UploadPanel
              busy={busy}
              onBack={() => setState({ screen: "landing" })}
              onSample={() => run("Loading the sample programme…", "Sample programme", true, analyzeSample)}
              onAnalyze={(file) => run(`Analysing ${file.name}…`, file.name, false, () => analyze(file, file.name))}
            />
          </main>
        </div>
      )}

      {state.screen === "loading" && (
        <div className="app-shell centered">
          <main id="main" className="status-screen">
            <p className="eyebrow">Working</p>
            <h1>{state.label}</h1>
            <p>Checking the file and calculating findings.</p>
          </main>
        </div>
      )}

      {state.screen === "error" && (
        <div className="app-shell centered">
          <main id="main" className="status-screen error" role="alert">
            <p className="eyebrow">Could not analyse · {state.code}</p>
            <h1>{state.message}</h1>
            <p>Nothing was analysed, so no figures are shown.</p>
            <div className="hero-actions">
              <button className="btn btn-primary" type="button" onClick={() => setState({ screen: "landing" })}>
                Back to home
              </button>
              <button className="btn btn-secondary" type="button" onClick={() => setState({ screen: "upload" })}>
                Try another file
              </button>
            </div>
          </main>
        </div>
      )}

      {state.screen === "journey" && (
        <div className="app-shell">
          <header className="site-nav compact">
            <button className="brand-link" type="button" onClick={() => setState({ screen: "landing" })}>
              <Logo />
            </button>
            <div className="nav-actions">
              <button
                className="btn btn-secondary"
                type="button"
                onClick={() => run("Loading the sample programme…", "Sample programme", true, analyzeSample)}
              >
                New sample
              </button>
              <button className="btn btn-secondary" type="button" onClick={() => setState({ screen: "upload" })}>
                Upload
              </button>
            </div>
          </header>

          <main id="main" className="journey">
            <JourneyNavigation
              stage={stage}
              onChange={goToStage}
              sourceLabel={state.source}
              fictional={state.fictional}
            />

            <DataQualityPanel data={state.data} />

            {state.data.findings.reason_code === "no_valid_rows" ? (
              <section className="stage-panel">
                <h2>No findings can be shown</h2>
                <p className="callout">
                  Every row had at least one validation error. Fix the issues in the data quality section and upload
                  again.
                </p>
              </section>
            ) : (
              <>
                {stage === "discover" && (
                  <ProgrammeOverview
                    data={state.data}
                    patterns={patterns}
                    onInvestigate={openInvestigate}
                  />
                )}

                {stage === "investigate" && (
                  <section className="stage-panel investigate-stage">
                    <header className="stage-header">
                      <h2>Look beyond the numbers</h2>
                      <p>
                        Open a lead, follow the evidence tags, and sit with what the file cannot yet say.
                      </p>
                    </header>

                    <div className="investigate-layout">
                      <aside className="lead-rail" aria-label="Investigation leads">
                        {patterns.length === 0 ? (
                          <p className="muted">No automatic leads were available for this file.</p>
                        ) : (
                          patterns.map((pattern) => (
                            <InvestigationCard
                              key={pattern.id}
                              pattern={pattern}
                              selected={activePattern?.id === pattern.id}
                              onInvestigate={(id) => setActivePatternId(id)}
                            />
                          ))
                        )}
                      </aside>
                      <div className="investigate-main">
                        {activePattern ? (
                          <InvestigationDetail pattern={activePattern} findings={state.data.findings} />
                        ) : (
                          <p className="muted">Select a lead to open the notebook.</p>
                        )}
                        <MissingVoices findings={state.data.findings} />
                        <SecondOpinion findings={state.data.findings} activePattern={activePattern} />
                      </div>
                    </div>
                  </section>
                )}

                {stage === "act" && (
                  <>
                    <ExperimentBuilder patterns={patterns} selectedId={activePattern?.id ?? null} />
                    <WhatIfLab />
                  </>
                )}
              </>
            )}

            <section className="explore-all">
              <button
                className="btn btn-secondary"
                type="button"
                aria-expanded={showAllData}
                onClick={() => setShowAllData((value) => !value)}
              >
                {showAllData ? "Hide all data view" : "Explore all data"}
              </button>
              {showAllData && state.data.findings.reason_code !== "no_valid_rows" && (
                <div className="all-data">
                  <Findings findings={state.data.findings} />
                </div>
              )}
            </section>
          </main>
        </div>
      )}
    </>
  );
}
