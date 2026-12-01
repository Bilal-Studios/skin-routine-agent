import { euro } from "../lib/format.ts";
import type { RoutineView, StepView } from "../lib/transcript.ts";
import { fill, theme } from "../theme.ts";

const copy = theme.copy.routine;

function Steps({ title, steps, empty }: { title: string; steps: StepView[]; empty: string }) {
  return (
    <div className="steps-col">
      <h3 className="h3">{title}</h3>
      {steps.length === 0 ? (
        <p className="muted">{empty}</p>
      ) : (
        <ol className="steps">
          {steps.map((s, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: routine order is fixed
            <li key={i} className="step">
              <span className="step-n mono" aria-hidden="true">
                {i + 1}
              </span>
              <span className="step-body">
                <span className="label">{s.category}</span>
                <a href={s.href} className="product">
                  {s.label}
                </a>
                {s.night ? <span className="night caption">{s.night}</span> : null}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** The routine card's content below its heading, for every recorded outcome. */
export function RoutineCard({ routine }: { routine: RoutineView }) {
  if (routine.status === "empty") return <p className="muted">{copy.empty}</p>;
  if (routine.status === "invalid") return <p className="muted">{copy.invalid}</p>;
  if (routine.status === "failed") {
    return (
      <div className="routine-body">
        <p className="label">{copy.noChecked}</p>
        <ul className="notes">
          {routine.reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </div>
    );
  }
  return (
    <div className="routine-body">
      <div className="price-block">
        {routine.status === "passed" ? <p className="pill">{copy.passed}</p> : null}
        {routine.status === "over_budget" ? <p className="pill">{copy.overBudget}</p> : null}
        <p className="price">
          <span className="number">{euro(routine.totalEur)}</span>{" "}
          <span className="caption">
            {routine.budgetEur !== null
              ? fill(copy.ofBudget, { budget: euro(routine.budgetEur) })
              : copy.noBudget}
          </span>
        </p>
        <p className="caption muted">{copy.synthetic}</p>
        {routine.warnings.map((w) => (
          <p key={w} className="caption">
            {w}
          </p>
        ))}
      </div>

      <div className="steps-grid">
        <Steps title={copy.am} steps={routine.am} empty={copy.noAm} />
        <Steps title={copy.pm} steps={routine.pm} empty={copy.noPm} />
      </div>

      <div className="nights">
        <h3 className="label">{copy.nightSchedule}</h3>
        {routine.nights ? (
          <>
            <div className="night-cells">
              <div className="inset">
                <h4 className="label">{copy.nightA}</h4>
                <p>{routine.nights.a}</p>
              </div>
              <div className="inset">
                <h4 className="label">{copy.nightB}</h4>
                <p>{routine.nights.b}</p>
              </div>
            </div>
            <p className="caption muted">{copy.alternate}</p>
          </>
        ) : (
          <p>{copy.sameEachNight}</p>
        )}
      </div>

      <div className="why">
        <h3 className="label">{copy.whyNot}</h3>
        {routine.whyNot.length === 0 ? (
          <p className="muted">{copy.noExclusions}</p>
        ) : (
          <ul className="inset notes notes-ruled">
            {routine.whyNot.map((n) => (
              <li key={n.text}>
                {n.ruleId ? <span className="mono rule-id">{n.ruleId}</span> : null}
                <span>{n.text}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
