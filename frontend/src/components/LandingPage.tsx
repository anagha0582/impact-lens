import HeroArt from "./HeroArt";
import Logo from "./Logo";

type Props = {
  busy: boolean;
  onSample: () => void;
  onUpload: () => void;
};

export default function LandingPage({ busy, onSample, onUpload }: Props) {
  return (
    <div className="landing">
      <header className="site-nav">
        <a className="brand-link" href="#top" onClick={(e) => e.preventDefault()}>
          <Logo />
        </a>
        <nav aria-label="Page">
          <a href="#how">How it works</a>
          <a href="#about-data">About the data</a>
        </nav>
        <button className="btn btn-primary" type="button" disabled={busy} onClick={onSample}>
          Start exploring
        </button>
      </header>

      <section className="hero" id="top">
        <div className="hero-copy">
          <p className="eyebrow">A little curiosity. A greater impact.</p>
          <h1>
            Every number has a story.
            <span className="hero-sub">Let&apos;s find yours.</span>
          </h1>
          <p className="hero-lede">
            Discover what&apos;s working, what&apos;s missing, and what your programme could do differently.
          </p>
          <div className="hero-actions">
            <button className="btn btn-primary" type="button" disabled={busy} onClick={onSample}>
              Explore a sample programme
            </button>
            <button className="btn btn-secondary" type="button" disabled={busy} onClick={onUpload}>
              Upload your own data
            </button>
          </div>
          <p className="fine-print">The sample programme is fictional. No account needed.</p>
        </div>
        <div className="hero-visual" aria-hidden="false">
          <HeroArt />
        </div>
      </section>

      <section className="stage-intro" id="how">
        <h2>How an investigation unfolds</h2>
        <p className="section-lede">
          ImpactLens walks you through programme data as questions, not as a wall of charts.
        </p>
        <div className="stage-grid">
          <article>
            <h3>Discover</h3>
            <p>Understand your programme at a glance and notice patterns worth a closer look.</p>
          </article>
          <article>
            <h3>Investigate</h3>
            <p>Open evidence, see who is missing from the picture, and challenge easy conclusions.</p>
          </article>
          <article>
            <h3>Act</h3>
            <p>Turn a finding into a small learning experiment you can try with your team.</p>
          </article>
        </div>
      </section>

      <section className="about-data" id="about-data">
        <div className="about-panel butter-panel">
          <h2>About the data</h2>
          <p>
            Upload a programme CSV with attendance, assessment and reading-level fields. ImpactLens checks the file,
            excludes invalid rows, and only reports rates when denominators make sense.
          </p>
          <p>
            Findings stay descriptive. They do not claim that the programme caused change, and they do not fill in
            missing assessments with zeros.
          </p>
        </div>
      </section>
    </div>
  );
}
