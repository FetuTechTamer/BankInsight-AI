import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BrainCircuit,
  ChartNoAxesCombined,
  Landmark,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

const features = [
  {
    icon: ChartNoAxesCombined,
    title: "See the full picture",
    description: "Track assets, deposits, loans, and profitability in one clear portfolio view.",
  },
  {
    icon: Landmark,
    title: "Compare institutions",
    description: "Explore bank performance side by side and spot meaningful changes over time.",
  },
  {
    icon: BrainCircuit,
    title: "Ask better questions",
    description: "Use the AI assistant to explore financial data and get concise explanations.",
  },
];

export default function LandingPage() {
  return (
    <main className="landing-page">
      <header className="landing-nav">
        <Link href="/" className="landing-brand" aria-label="FinSight AI home">
          <span className="landing-brand-mark"><BarChart3 size={21} strokeWidth={2.5} /></span>
          <span>FinSight <b>AI</b></span>
        </Link>
        <nav className="landing-nav-links" aria-label="Main navigation">
          <a href="#features">Features</a>
          <Link href="/dashboard">Explore demo</Link>
        </nav>
        <div className="landing-nav-actions">
          <Link className="landing-login-link" href="/dashboard">Log in</Link>
          <Link className="button button-primary landing-nav-cta" href="/signup">Create account <ArrowRight size={15} /></Link>
        </div>
      </header>

      <section className="landing-hero">
        <div className="landing-hero-copy">
          <div className="landing-eyebrow"><span /><Sparkles size={14} /> FINANCIAL INTELLIGENCE, MADE CLEAR</div>
          <h1>Make confident decisions with <span>better financial insight.</span></h1>
          <p>Bring your banking data into focus. FinSight AI helps you understand performance, compare institutions, and find the signals that matter.</p>
          <div className="landing-hero-actions">
            <Link href="/signup" className="button button-primary landing-primary-cta">Get started <ArrowRight size={16} /></Link>
            <Link href="/dashboard" className="landing-secondary-cta"><span className="landing-play">↗</span> Explore the demo</Link>
          </div>
          <div className="landing-trust"><ShieldCheck size={15} /> Built for clear, responsible financial analysis</div>
        </div>

        <div className="landing-preview-wrap" aria-label="Illustrative FinSight portfolio dashboard preview">
          <div className="landing-preview-glow" />
          <div className="landing-preview">
            <div className="preview-topline">
              <div><span className="preview-mark"><BarChart3 size={15} /></span><b>Portfolio overview</b></div>
              <span className="preview-period">FY 2024 <span>⌄</span></span>
            </div>
            <div className="preview-greeting">Your portfolio at a glance</div>
            <div className="preview-summary">A clear view of your financial landscape.</div>
            <div className="preview-metrics">
              <div><span>Total assets</span><b>ETB 4.82B</b><small className="preview-positive">↗ 8.4% <i>vs. last year</i></small></div>
              <div><span>Net profit</span><b>ETB 216M</b><small className="preview-positive">↗ 5.2% <i>vs. last year</i></small></div>
            </div>
            <div className="preview-chart-heading"><b>Portfolio performance</b><span>2022 — 2024</span></div>
            <div className="preview-chart">
              <div className="preview-y-labels"><span>5B</span><span>3B</span><span>1B</span></div>
              <div className="preview-graph">
                <i /><i /><i />
                <svg viewBox="0 0 420 125" preserveAspectRatio="none" role="img" aria-label="Illustrative rising portfolio trend">
                  <defs><linearGradient id="portfolio-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#5269ed" stopOpacity=".18" /><stop offset="100%" stopColor="#5269ed" stopOpacity="0" /></linearGradient></defs>
                  <path d="M0 104 C35 98 48 78 83 85 S135 75 165 68 S215 79 247 54 S297 59 329 35 S380 42 420 12 L420 125 L0 125 Z" fill="url(#portfolio-fill)" />
                  <path d="M0 104 C35 98 48 78 83 85 S135 75 165 68 S215 79 247 54 S297 59 329 35 S380 42 420 12" fill="none" stroke="#5269ed" strokeWidth="3" vectorEffect="non-scaling-stroke" />
                </svg>
                <div className="preview-x-labels"><span>2022</span><span>2023</span><span>2024</span></div>
              </div>
            </div>
            <div className="preview-disclaimer"><span /> Sample data for demonstration only</div>
          </div>
          <div className="landing-floating-note"><span className="floating-icon"><ChartNoAxesCombined size={17} /></span><span><b>Trends made visible</b><small>Explore performance over time</small></span></div>
        </div>
      </section>

      <section className="landing-features" id="features">
        <div className="landing-section-heading">
          <div className="landing-eyebrow">A CLEARER WAY TO ANALYZE</div>
          <h2>Everything you need to see what’s next.</h2>
          <p>Practical tools to turn complex financial information into a clearer view.</p>
        </div>
        <div className="landing-feature-grid">
          {features.map(({ icon: Icon, title, description }, index) => (
            <article className="landing-feature-card" key={title}>
              <span className={`feature-icon feature-icon-${index}`}><Icon size={20} /></span>
              <h3>{title}</h3>
              <p>{description}</p>
              <Link href="/dashboard">Explore feature <ArrowRight size={14} /></Link>
            </article>
          ))}
        </div>
      </section>

      <footer className="landing-footer">
        <Link href="/" className="landing-brand"><span className="landing-brand-mark"><BarChart3 size={18} /></span><span>FinSight <b>AI</b></span></Link>
        <span>Financial clarity starts with better insight.</span>
        <small>Demo figures are illustrative and do not represent actual bank financial information.</small>
      </footer>
    </main>
  );
}
