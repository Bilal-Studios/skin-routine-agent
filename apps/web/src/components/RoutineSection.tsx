import type { Category } from "@skin-routine-agent/core";
import { euro } from "../lib/format.ts";
import type {
  ChoiceExplanationView,
  RichRoutineView,
  RichStepView,
  WeekDayView,
} from "../lib/scenarios-view.ts";
import { fill, theme } from "../theme.ts";
import { StepIllustration } from "./StepIllustration.tsx";

const copy = theme.copy.routine;

export interface RoutineSectionProps {
  routine: RichRoutineView;
  scenarioLabel: string;
  availableStepImages: Record<Category, boolean>;
  basePath: string;
  highlighted: boolean;
}

function StepTimeline({
  title,
  periodTag,
  steps,
  empty,
  availableStepImages,
  basePath,
}: {
  title: string;
  periodTag: string;
  steps: RichStepView[];
  empty: string;
  availableStepImages: Record<Category, boolean>;
  basePath: string;
}) {
  return (
    <div className="routine-col">
      <div className="routine-col-head">
        <span className="period-pill mono">{periodTag}</span>
        <h3 className="h3">{title}</h3>
      </div>
      {steps.length === 0 ? (
        <p className="muted">{empty}</p>
      ) : (
        <ol className="timeline">
          {steps.map((s, i) => (
            <li key={`${s.step}-${s.productId}-${s.schedule}`} className="timeline-item">
              <div className="timeline-rail" aria-hidden="true">
                <span className="timeline-num mono">{i + 1}</span>
                {i < steps.length - 1 ? <span className="timeline-line" /> : null}
              </div>
              <article className="step-card">
                <StepIllustration
                  step={s.step}
                  alt={s.categoryLabel}
                  basePath={basePath}
                  hasBuildImage={availableStepImages[s.step]}
                />
                <div className="step-card-body">
                  <div className="step-card-top">
                    <span className="step-category">{s.categoryLabel}</span>
                    <span className="step-price mono">{euro(s.priceEur)}</span>
                  </div>
                  <p className="step-product">
                    <a href={s.href} target="_blank" rel="noreferrer">
                      {s.productName}
                    </a>
                  </p>
                  {s.brand ? <p className="caption muted step-brand">{s.brand}</p> : null}

                  <div className="step-badges">
                    <span
                      className={
                        s.schedule === "daily"
                          ? "badge badge-schedule"
                          : "badge badge-schedule badge-night"
                      }
                    >
                      {s.scheduleLabel}
                    </span>
                    {s.activeBadges.map((badge) => (
                      <span key={badge} className="badge badge-active">
                        {badge}
                      </span>
                    ))}
                  </div>

                  <p className="step-howto caption">{s.howToUse}</p>

                  {s.activeTips.length > 0 ? (
                    <ul className="step-tips">
                      {s.activeTips.map((tip) => (
                        <li key={tip} className="step-tip caption">
                          {tip}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </article>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function WeekGrid({
  week,
  hasAlternatingNights,
}: {
  week: WeekDayView[];
  hasAlternatingNights: boolean;
}) {
  return (
    <div className="week-block">
      <div className="week-head">
        <h3 className="h3">{copy.weekTitle}</h3>
        <p className="caption muted">
          {hasAlternatingNights ? copy.alternate : copy.sameEachNight}
        </p>
      </div>
      <div className="week-scroll">
        <ol className="week-grid" aria-label={copy.weekTitle}>
          {week.map((day) => (
            <li key={day.dayLabel} className="week-day">
              <div className="week-day-top">
                <span className="week-day-name mono">{day.dayLabel}</span>
                {hasAlternatingNights ? (
                  <span
                    className={
                      day.night === "night_a"
                        ? "week-night-tag mono week-night-a"
                        : "week-night-tag mono week-night-b"
                    }
                    title={day.night === "night_a" ? copy.nightA : copy.nightB}
                  >
                    {day.night === "night_a" ? "A" : "B"}
                  </span>
                ) : null}
              </div>
              <div className="week-dots-group">
                <span className="week-period mono">{copy.weekAmLabel}</span>
                <span className="week-dots">
                  {day.amSteps.map((s, idx) => (
                    <span
                      // biome-ignore lint/suspicious/noArrayIndexKey: ordered daily step dots
                      key={`${day.dayIndex}-am-${idx}`}
                      className="week-dot week-dot-am"
                      title={`AM: ${s.label}`}
                    />
                  ))}
                  <span className="sr-only">
                    {`${copy.weekAmLabel}: ${day.amSteps.map((s) => s.label).join(", ")}`}
                  </span>
                </span>
              </div>
              <div className="week-dots-group">
                <span className="week-period mono">{copy.weekPmLabel}</span>
                <span className="week-dots">
                  {day.pmSteps.map((s, idx) => (
                    <span
                      // biome-ignore lint/suspicious/noArrayIndexKey: ordered daily step dots
                      key={`${day.dayIndex}-pm-${idx}`}
                      className={s.isAlternating ? "week-dot week-dot-alt" : "week-dot week-dot-pm"}
                      title={`PM: ${s.label}`}
                    />
                  ))}
                  <span className="sr-only">
                    {`${copy.weekPmLabel}: ${day.pmSteps.map((s) => s.label).join(", ")}`}
                  </span>
                </span>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function ChoicesGrid({ choices }: { choices: ChoiceExplanationView[] }) {
  if (choices.length === 0) return null;
  return (
    <div className="choices-block">
      <h3 className="h3">{copy.whyChoicesTitle}</h3>
      <ul className="choices-grid">
        {choices.map((c, idx) => (
          <li
            // biome-ignore lint/suspicious/noArrayIndexKey: deterministic explanation list
            key={`${c.kind}-${c.ruleId ?? "none"}-${idx}`}
            className={c.muted ? "choice-card choice-card-muted" : "choice-card"}
          >
            {c.ruleId || c.muted ? (
              <div className="choice-card-meta">
                {c.ruleId ? <span className="rule-chip mono">{c.ruleId}</span> : null}
                {c.muted ? <span className="caption muted">{copy.whyNot}</span> : null}
              </div>
            ) : null}
            <p className="choice-card-text caption">{c.text}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function RoutineSection({
  routine,
  scenarioLabel,
  availableStepImages,
  basePath,
  highlighted,
}: RoutineSectionProps) {
  if (routine.status === "empty" || routine.status === "invalid") {
    return (
      <section className="section routine-section" aria-labelledby="routine-title">
        <h2 id="routine-title">{theme.copy.section.routine}</h2>
        <p className="muted">{routine.status === "empty" ? copy.empty : copy.invalid}</p>
      </section>
    );
  }

  if (routine.status === "failed") {
    return (
      <section className="section routine-section" aria-labelledby="routine-title">
        <h2 id="routine-title">{theme.copy.section.routine}</h2>
        <div className="routine-card">
          <p className="label">{copy.noChecked}</p>
          <ul className="notes">
            {routine.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>
      </section>
    );
  }

  const statusText =
    routine.status === "passed"
      ? copy.passed
      : routine.status === "over_budget"
        ? copy.overBudget
        : copy.unchecked;

  const statusClass =
    routine.status === "passed" ? "status-badge status-badge-ok" : "status-badge status-badge-warn";

  return (
    <section
      id="routine"
      className={
        highlighted ? "section routine-section routine-highlighted" : "section routine-section"
      }
      aria-labelledby="routine-title"
    >
      <div className="routine-card">
        <div className="routine-header">
          <div className="routine-header-left">
            <div className="routine-title-row">
              <h2 id="routine-title">{theme.copy.section.routine}</h2>
              <span className="scenario-pill caption">{scenarioLabel}</span>
            </div>
            <p className={statusClass}>
              {routine.status === "passed" ? (
                <svg
                  viewBox="0 0 16 16"
                  width="14"
                  height="14"
                  aria-hidden="true"
                  focusable="false"
                >
                  <path
                    d="M3.5 8.5 6.5 11.5 12.5 4.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              ) : null}
              <span>{statusText}</span>
            </p>
          </div>
          <div className="routine-budget">
            <p className="routine-total">
              <span className="number">{euro(routine.totalEur)}</span>{" "}
              <span className="caption muted">
                {routine.budgetEur !== null
                  ? fill(copy.ofBudget, { budget: euro(routine.budgetEur) })
                  : copy.noBudget}
              </span>
            </p>
            <p className="caption muted">{copy.synthetic}</p>
          </div>
        </div>

        {routine.warnings.length > 0 ? (
          <div className="routine-warnings">
            {routine.warnings.map((w) => (
              <p key={w} className="caption">
                {w}
              </p>
            ))}
          </div>
        ) : null}

        <div className="routine-columns">
          <StepTimeline
            title={copy.am}
            periodTag={copy.weekAmLabel}
            steps={routine.am}
            empty={copy.noAm}
            availableStepImages={availableStepImages}
            basePath={basePath}
          />
          <StepTimeline
            title={copy.pm}
            periodTag={copy.weekPmLabel}
            steps={routine.pm}
            empty={copy.noPm}
            availableStepImages={availableStepImages}
            basePath={basePath}
          />
        </div>

        <WeekGrid week={routine.week} hasAlternatingNights={routine.hasAlternatingNights} />

        <ChoicesGrid choices={routine.choices} />

        <p className="routine-footer caption muted">{copy.footerNote}</p>
      </div>
    </section>
  );
}
