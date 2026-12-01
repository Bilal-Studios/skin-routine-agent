import { Architecture } from "../components/Architecture.tsx";
import { STATUS_REGION_ID } from "../components/announce.ts";
import { CopyButton } from "../components/CopyButton.tsx";
import { DemoReplay } from "../components/DemoReplay.tsx";
import { EvalResults } from "../components/EvalResults.tsx";
import { RoutineCard } from "../components/RoutineCard.tsx";
import { ThemeSelect } from "../components/ThemeSelect.tsx";
import { loadEvals } from "../lib/evals.ts";
import { count, euro, longDate } from "../lib/format.ts";
import { Markdown } from "../lib/markdown.tsx";
import { type DemoView, loadDemoView } from "../lib/transcript.ts";
import { fill, theme } from "../theme.ts";

export const dynamic = "force-static";

const { copy, identity, links } = theme;

function Logo() {
  const { logo } = identity;
  return (
    <svg
      className="logo"
      viewBox={logo.viewBox}
      width="20"
      height="20"
      aria-hidden="true"
      focusable="false"
    >
      <path d={logo.frame} strokeWidth={logo.strokeWidth} />
      <path d={logo.check} strokeWidth={logo.strokeWidth} />
    </svg>
  );
}

function Demo({ view }: { view: DemoView }) {
  if (view.status !== "ok") {
    const message = view.status === "empty" ? copy.demo.empty : copy.demo.invalid;
    return (
      <div className="split">
        <section className="panel" aria-labelledby="demo-title">
          <h2 id="demo-title" tabIndex={-1}>
            {copy.section.demo}
          </h2>
          <p className="muted">{message}</p>
        </section>
        <section className="panel routine" aria-labelledby="routine-title">
          <h2 id="routine-title">{copy.section.routine}</h2>
          <p className="muted">{copy.routine.empty}</p>
        </section>
      </div>
    );
  }
  const meta =
    view.durationMs !== null
      ? fill(copy.demo.meta, {
          client: view.clientLabel,
          date: longDate(view.date),
          duration: count(view.durationMs),
        })
      : `${view.clientLabel} · ${longDate(view.date)}`;
  const r = view.routine;
  const summary =
    r.status === "passed" && r.budgetEur !== null
      ? fill(theme.recording.replySummary, {
          total: euro(r.totalEur),
          budget: euro(r.budgetEur),
        })
      : null;
  return (
    <DemoReplay
      meta={meta}
      durationMs={view.durationMs}
      userPrompt={view.userPrompt}
      chips={view.chips}
      midMessage={view.midMessage}
      midAfter={view.midAfter}
      summary={summary}
      fullReply={
        view.fullReply !== null ? (
          <Markdown source={view.fullReply} tableClass="reply-table" />
        ) : null
      }
      routineBody={<RoutineCard routine={view.routine} />}
    />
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
                <a href={f.href}>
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
          <a href={links.github}>{c.github}</a>
        </div>
        <div className="connect">
          <div className="connect-col">
            <h3 className="h3">{c.claudeTitle}</h3>
            <p>{c.claudeIntro}</p>
            <pre className="code">
              <code>{c.claudeCommand}</code>
            </pre>
            <CopyButton value={c.claudeCommand} label={c.copyCommand} />
            <p className="caption muted">{c.claudeReplace}</p>
            <p className="caption muted">{c.claudeDesktop}</p>
            <p className="caption">
              <a href={links.connect}>{c.claudeGuide}</a>
            </p>
          </div>
          <div className="connect-col">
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
              <a href={links.chatGptHelp}>{c.chatGptGuide}</a>
            </p>
          </div>
        </div>
        <div className="legal">
          <p className="caption muted">{f.disclaimer}</p>
          <p className="caption muted">
            {f.dataPrefix}
            <a href={links.dataSource}>{f.dataSource}</a>
            {f.dataMiddle}
            <a href={links.dataLicense}>{f.dataLicense}</a>
            {f.dataEnd}
            <a href={links.dataSnapshot}>{f.dataSnapshot}</a>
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
  const view = loadDemoView();
  return (
    <>
      <a className="skip" href="#demo-title">
        {copy.skip}
      </a>
      <header className="shell site-header">
        <p className="brand">
          <Logo />
          <span>{identity.name}</span>
        </p>
        <ThemeSelect />
      </header>
      <main className="shell">
        <div className="hero">
          <h1>{identity.title}</h1>
          <p className="lead">{identity.description}</p>
        </div>
        <Demo view={view} />
        <section className="section" aria-labelledby="arch-title">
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
