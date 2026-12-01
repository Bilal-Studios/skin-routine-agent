"use client";

import type { Category } from "@skin-routine-agent/core";
import { useEffect, useState } from "react";
import { euro } from "../lib/format.ts";
import type {
  ChoiceExplanationView,
  RichRoutineView,
  RichStepView,
  ScenarioProfileView,
  WeekDayView,
} from "../lib/scenarios-view.ts";
import { buildRoutineSummary, profileItems } from "../lib/summary.ts";
import { fill, theme } from "../theme.ts";
import { StepIllustration } from "./StepIllustration.tsx";

const copy = theme.copy.routine;
const app = theme.copy.app;

type CheckedRoutine = Extract<RichRoutineView, { totalEur: number }>;
type Period = "am" | "pm";
type Night = "night_a" | "night_b";

export interface RoutineSectionProps {
  routine: RichRoutineView;
  profile: ScenarioProfileView | null;
  availableStepImages: Record<Category, boolean>;
  basePath: string;
  /** False while the recorded conversation is still playing: shows the placeholder. */
  ready: boolean;
  /** Decorative hero image URL, or null when the file is missing. */
  heroSrc: string | null;
}

function Icon({ name }: { name: "skin" | "shield" | "wallet" | "sun" | "moon" | "receipt" }) {
  const paths: Record<typeof name, string> = {
    skin: "M12 3.5c3.6 0 6 2.7 6 6.4 0 4.8-2.9 9.6-6 9.6s-6-4.8-6-9.6c0-3.7 2.4-6.4 6-6.4ZM9.5 10.5h.01M14.5 10.5h.01M10 14.5c1.2.9 2.8.9 4 0",
    shield:
      "M12 3.5 18.5 6v5.3c0 4-2.7 7.4-6.5 8.7-3.8-1.3-6.5-4.7-6.5-8.7V6L12 3.5ZM9 12l2.2 2.2L15.2 10",
    wallet:
      "M4.5 7.5h13a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2h11M15.5 13h.01",
    sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4",
    moon: "M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10Z",
    receipt: "M6.5 3.5h11v17l-2.75-1.6L12 20.5l-2.75-1.6L6.5 20.5v-17ZM9.5 8h5M9.5 11.5h5M9.5 15h3",
  };
  return (
    <svg
      className="icon"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={paths[name]} />
    </svg>
  );
}

export function StatusBadge({ status }: { status: CheckedRoutine["status"] }) {
  const ok = status === "passed";
  return (
    <span className={ok ? "badge-status badge-ok" : "badge-status badge-warn"}>
      {ok ? (
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
          <path
            d="M3.5 8.5 6.5 11.5 12.5 4.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ) : null}
      <span>
        {ok ? app.checksPassed : status === "over_budget" ? copy.overBudget : copy.unchecked}
      </span>
    </span>
  );
}

function StepRow({
  step,
  index,
  badge,
  priceNote,
  availableStepImages,
  basePath,
}: {
  step: RichStepView;
  index: number | null;
  badge: { label: string; tone: "a" | "b" | "daily" } | null;
  priceNote: string | null;
  availableStepImages: Record<Category, boolean>;
  basePath: string;
}) {
  return (
    <li className="step">
      <div className="step-row">
        {index !== null ? (
          <span className="step-num mono" aria-hidden="true">
            {index}
          </span>
        ) : null}
        <StepIllustration
          step={step.step}
          alt={step.categoryLabel}
          basePath={basePath}
          hasBuildImage={availableStepImages[step.step]}
        />
        <div className="step-main">
          {badge ? (
            <span className="night-badge" data-tone={badge.tone}>
              {badge.label}
            </span>
          ) : null}
          <p className="step-name">
            {step.categoryLabel}
            {step.activeBadges.map((b) => (
              <span key={b} className="active-tag">
                {b}
              </span>
            ))}
          </p>
          <p className="step-product">
            <a href={step.href} target="_blank" rel="noreferrer">
              {step.productName}
            </a>
          </p>
        </div>
        <span className="step-price">
          {priceNote ? <span className="step-price-note">{priceNote}</span> : euro(step.priceEur)}
        </span>
      </div>
      <details className="howto">
        <summary>
          <span>{app.howToUse}</span>
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
            <path
              d="m4 6 4 4 4-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </summary>
        <div className="howto-body">
          <p>{step.howToUse}</p>
          {step.activeTips.length > 0 ? (
            <ul>
              {step.activeTips.map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>
          ) : null}
        </div>
      </details>
    </li>
  );
}

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; icon?: "sun" | "moon" }[];
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <fieldset className={className ? `segmented ${className}` : "segmented"}>
      <legend className="sr-only">{label}</legend>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
        >
          {o.icon ? <Icon name={o.icon} /> : null}
          <span>{o.label}</span>
        </button>
      ))}
    </fieldset>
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

function Placeholder() {
  return (
    <div className="routine-placeholder" aria-busy="true">
      <div className="skeleton-head">
        <span className="sk sk-title" />
        <span className="sk sk-line" />
        <span className="sk sk-line sk-short" />
      </div>
      <div className="skeleton-grid">
        <span className="sk sk-card" />
        <span className="sk sk-card" />
      </div>
      <div className="placeholder-copy">
        <p className="placeholder-title">{app.placeholderTitle}</p>
        <p className="caption muted">{app.placeholderBody}</p>
      </div>
    </div>
  );
}

function nightSteps(pm: RichStepView[], night: Night): RichStepView[] {
  return pm.filter((s) => s.schedule === "daily" || s.schedule === night);
}

function CheckedRoutineCard({
  routine,
  profile,
  availableStepImages,
  basePath,
  heroSrc,
}: Omit<RoutineSectionProps, "routine" | "ready"> & { routine: CheckedRoutine }) {
  const [period, setPeriod] = useState<Period>("am");
  // Open the evening card on the night that carries the active, so the treatment is visible first.
  const activeNight: Night =
    routine.pm.some((s) => s.schedule === "night_a" && s.activeBadges.length > 0) ||
    !routine.pm.some((s) => s.schedule === "night_b" && s.activeBadges.length > 0)
      ? "night_a"
      : "night_b";
  const [night, setNight] = useState<Night>(activeNight);
  useEffect(() => setNight(activeNight), [activeNight]);
  const items = profileItems(profile, routine.budgetEur);
  const summary = buildRoutineSummary(profile, routine);
  const amIds = new Set(routine.am.map((s) => s.productId));
  const pmShown = routine.hasAlternatingNights ? nightSteps(routine.pm, night) : routine.pm;
  const nightActive = (n: Night) =>
    routine.pm
      .filter((s) => s.schedule === n)
      .flatMap((s) => s.activeBadges)
      .join(", ");
  const nightLabel = (n: Night) => {
    const base = n === "night_a" ? copy.nightA : copy.nightB;
    const active = nightActive(n);
    return active ? `${base} · ${active}` : base;
  };
  const budget = routine.budgetEur;
  const pct = budget ? Math.min(100, Math.round((routine.totalEur / budget) * 100)) : 100;

  return (
    <div className="routine-ready">
      <article className="hero-card" aria-labelledby="routine-title">
        {heroSrc ? (
          <div className="hero-media" aria-hidden="true">
            {/* biome-ignore lint/performance/noImgElement: static decorative image in a static export */}
            <img
              className="hero-img"
              src={heroSrc}
              alt=""
              width={1200}
              height={800}
              decoding="async"
            />
          </div>
        ) : null}
        <header className="hero-head">
          <div className="title-row">
            <h2 id="routine-title" className="card-title">
              {app.checkedRoutine}
            </h2>
            <StatusBadge status={routine.status} />
          </div>
          <p className="summary">{summary}</p>
          <dl className="profile-row" aria-label={app.profileLabel}>
            <div>
              <Icon name="skin" />
              <dt>{app.skinType}</dt>
              <dd>{items.skinType}</dd>
            </div>
            <div>
              <Icon name="shield" />
              <dt>{app.exclusions}</dt>
              <dd>{items.exclusions}</dd>
            </div>
            <div>
              <Icon name="wallet" />
              <dt>{app.budget}</dt>
              <dd>{items.budget}</dd>
            </div>
          </dl>
        </header>

        {routine.warnings.length > 0 ? (
          <div className="warnings">
            {routine.warnings.map((w) => (
              <p key={w} className="caption">
                {w}
              </p>
            ))}
          </div>
        ) : null}

        <Segmented<Period>
          className="period-switch"
          label={app.periodLabel}
          value={period}
          onChange={setPeriod}
          options={[
            { value: "am", label: app.am, icon: "sun" },
            { value: "pm", label: app.pm, icon: "moon" },
          ]}
        />

        <div className="routine-grid">
          <section className="period-card" data-active={period === "am"} aria-labelledby="am-title">
            <div className="period-head">
              <Icon name="sun" />
              <h3 id="am-title">
                {app.morningTitle} <span className="period-tag">({app.morningTag})</span>
              </h3>
            </div>
            <p className="period-sub caption">{app.morningSub}</p>
            {routine.am.length === 0 ? (
              <p className="muted">{copy.noAm}</p>
            ) : (
              <ol className="steps">
                {routine.am.map((s, i) => (
                  <StepRow
                    key={`am-${s.step}-${s.productId}`}
                    step={s}
                    index={i + 1}
                    badge={null}
                    priceNote={null}
                    availableStepImages={availableStepImages}
                    basePath={basePath}
                  />
                ))}
              </ol>
            )}
          </section>

          <section className="period-card" data-active={period === "pm"} aria-labelledby="pm-title">
            <div className="period-head">
              <Icon name="moon" />
              <h3 id="pm-title">
                {app.eveningTitle}{" "}
                <span className="period-tag">
                  ({routine.hasAlternatingNights ? app.eveningTagAlternating : app.eveningTagDaily})
                </span>
              </h3>
            </div>
            {routine.hasAlternatingNights ? (
              <Segmented<Night>
                className="night-switch"
                label={app.nightsLabel}
                value={night}
                onChange={setNight}
                options={[
                  { value: "night_a", label: nightLabel("night_a") },
                  { value: "night_b", label: nightLabel("night_b") },
                ]}
              />
            ) : null}
            <p className="period-sub caption">
              {routine.hasAlternatingNights ? app.nightAlternating : app.nightSame}
            </p>
            {pmShown.length === 0 ? (
              <p className="muted">{copy.noPm}</p>
            ) : (
              <ol className="steps">
                {pmShown.map((s) => (
                  <StepRow
                    key={`pm-${s.step}-${s.productId}-${s.schedule}`}
                    step={s}
                    index={null}
                    badge={
                      routine.hasAlternatingNights
                        ? s.schedule === "night_a"
                          ? { label: copy.nightA, tone: "a" }
                          : s.schedule === "night_b"
                            ? { label: copy.nightB, tone: "b" }
                            : null
                        : null
                    }
                    priceNote={amIds.has(s.productId) ? app.sameAsAm : null}
                    availableStepImages={availableStepImages}
                    basePath={basePath}
                  />
                ))}
              </ol>
            )}
          </section>
        </div>

        <div className="total-card">
          <Icon name="receipt" />
          <div className="total-label">
            <p className="total-title">{app.totalCost}</p>
            <p className="caption mono muted">{copy.synthetic}</p>
          </div>
          <div className="total-value">
            <p>
              <span className="total-amount">{euro(routine.totalEur)}</span>{" "}
              <span className="total-of">
                {budget !== null ? fill(app.ofBudget, { budget: euro(budget) }) : copy.noBudget}
              </span>
            </p>
            {budget !== null ? (
              <div
                className="budget-bar"
                aria-hidden="true"
                data-over={routine.totalEur > budget ? "true" : undefined}
              >
                <span style={{ width: `${pct}%` }} />
              </div>
            ) : null}
          </div>
        </div>
      </article>

      <div className="extras">
        <WeekGrid week={routine.week} hasAlternatingNights={routine.hasAlternatingNights} />
        <ChoicesGrid choices={routine.choices} />
      </div>
      <p className="routine-footer caption muted">{copy.footerNote}</p>
    </div>
  );
}

export function RoutineSection(props: RoutineSectionProps) {
  const { routine, ready } = props;
  if (routine.status === "empty" || routine.status === "invalid") {
    return (
      <div className="hero-card">
        <h2 id="routine-title" className="card-title">
          {app.checkedRoutine}
        </h2>
        <p className="muted">{routine.status === "empty" ? copy.empty : copy.invalid}</p>
      </div>
    );
  }
  if (!ready) return <Placeholder />;
  if (routine.status === "failed") {
    return (
      <div className="hero-card">
        <h2 id="routine-title" className="card-title">
          {copy.noChecked}
        </h2>
        <ul className="notes">
          {routine.reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </div>
    );
  }
  return <CheckedRoutineCard {...props} routine={routine} />;
}
