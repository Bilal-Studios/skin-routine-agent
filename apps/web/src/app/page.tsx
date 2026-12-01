import { Architecture } from "../components/Architecture.tsx";
import { STATUS_REGION_ID } from "../components/announce.ts";
import { CopyButton } from "../components/CopyButton.tsx";
import { DemoExperience } from "../components/DemoExperience.tsx";
import { EvalResults } from "../components/EvalResults.tsx";
import { HeroActions } from "../components/HeroActions.tsx";
import { ThemeSelect } from "../components/ThemeSelect.tsx";
import { loadEvals } from "../lib/evals.ts";
import { loadDemoBundle } from "../lib/scenarios.ts";
import { theme } from "../theme.ts";

export const dynamic = "force-static";

const { copy, identity, links } = theme;

function Logo() {
  const { logo } = identity;
  return (
    <svg
      className="logo"
      viewBox={logo.viewBox}
      width="22"
      height="22"
      aria-hidden="true"
      focusable="false"
    >
      <path d={logo.frame} strokeWidth={logo.strokeWidth} />
      <path d={logo.check} strokeWidth={logo.strokeWidth} />
    </svg>
  );
}

function Evals() {
  const load = loadEvals();
  return (
    <section className="ruled" aria-labelledby="evals-title">
      <h2 id="evals-title">{copy.section.evals}</h2>
      {load.status === "ok" ? (
        <EvalResults reports={load.reports} partial={load.partial} />
      ) : (
        <p className="muted">{load.status === "empty" ? copy.evals.empty : copy.evals.error}</p>
      )}
    </section>
  );
}

function Failures() {
  return (
    <section className="ruled" aria-labelledby="failures-title">
      <h2 id="failures-title">{copy.section.failures}</h2>
      <div className="cases">
        {theme.failures.map((f) => (
          <article key={f.heading} className="case">
            <h3 className="h3">{f.heading}</h3>
            <p>{f.body}</p>
            {f.href ? (
              <p className="caption">
                <a href={f.href} target="_blank" rel="noreferrer">
                  {copy.failures.source}
                  <span className="sr-only">: {f.heading}</span>
                </a>
              </p>
            ) : null}
          </article>
        ))}
      </div>
    </section>
  );
}

function Footer() {
  const c = copy.connect;
  const f = copy.footer;
  return (
    <footer className="shell footer">
      <div className="ruled">
        <div className="footer-head">
          <h2 id="connect-title">{copy.section.connect}</h2>
          <a href={links.github} target="_blank" rel="noreferrer">
            {c.github}
          </a>
        </div>
        <div className="connect">
          <div className="connect-col connect-card">
            <h3 className="h3">{c.claudeTitle}</h3>
            <p>{c.claudeIntro}</p>
            <pre className="code">
              <code>{c.claudeCommand}</code>
            </pre>
            <CopyButton value={c.claudeCommand} label={c.copyCommand} />
            <p className="caption muted">{c.claudeReplace}</p>
            <p className="caption muted">{c.claudeDesktop}</p>
            <p className="caption">
              <a href={links.connect} target="_blank" rel="noreferrer">
                {c.claudeGuide}
              </a>
            </p>
          </div>
          <div className="connect-col connect-card">
            <h3 className="h3">{c.chatGptTitle}</h3>
            <p>{c.chatGptIntro}</p>
            <p className="caption muted">{c.chatGptPlan}</p>
            <pre className="code">
              <code>{links.mcp}</code>
            </pre>
            <CopyButton value={links.mcp} label={c.copyEndpoint} />
            {theme.chatGptLiveCheck === "pending" ? (
              <p className="caption muted">{c.awaitingCheck}</p>
            ) : null}
            <p className="caption">
              <a href={links.chatGptHelp} target="_blank" rel="noreferrer">
                {c.chatGptGuide}
              </a>
            </p>
          </div>
        </div>
        <div className="legal">
          <p className="caption muted">{f.disclaimer}</p>
          <p className="caption muted">
            {f.dataPrefix}
            <a href={links.dataSource} target="_blank" rel="noreferrer">
              {f.dataSource}
            </a>
            {f.dataMiddle}
            <a href={links.dataLicense} target="_blank" rel="noreferrer">
              {f.dataLicense}
            </a>
            {f.dataEnd}
            <a href={links.dataSnapshot} target="_blank" rel="noreferrer">
              {f.dataSnapshot}
            </a>
            {f.dataTail}
          </p>
          <p className="caption muted">
            {f.agentDocsPrefix}
            <a href={links.llmsTxt}>{f.llmsTxtLabel}</a>
            {f.agentDocsSep}
            <a href={links.mcpDiscovery}>{f.mcpDiscoveryLabel}</a>
          </p>
        </div>
      </div>
    </footer>
  );
}

export default function Page() {
  const bundle = loadDemoBundle();
  return (
    <>
      <a className="skip" href="#demo-title">
        {copy.skip}
      </a>
      <div className="hero-backdrop">
        <header className="shell site-header">
          <p className="brand">
            <Logo />
            <span>{identity.name}</span>
          </p>
          <div className="header-actions">
            <ThemeSelect />
            <a href={links.github} className="header-link" target="_blank" rel="noreferrer">
              {copy.headerGithub}
            </a>
          </div>
        </header>
        <div className="shell hero">
          <h1>{identity.title}</h1>
          <p className="lead">{identity.description}</p>
          <HeroActions />
        </div>
      </div>
      <main className="shell">
        <DemoExperience
          scenarios={bundle.scenarios}
          availableStepImages={bundle.availableStepImages}
          basePath={bundle.basePath}
        />
        <section className="ruled" aria-labelledby="arch-title">
          <h2 id="arch-title">{copy.section.architecture}</h2>
          <Architecture />
        </section>
        <Evals />
        <Failures />
      </main>
      <Footer />
      <div id={STATUS_REGION_ID} className="sr-only" role="status" aria-live="polite" />
    </>
  );
}
