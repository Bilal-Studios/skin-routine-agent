"use client";

import { useState } from "react";
import { type EvalReport, LATENCY_TOOLS, type Pair } from "../lib/evals-view.ts";
import { count } from "../lib/format.ts";
import { fill, theme } from "../theme.ts";

const copy = theme.copy.evals;

function Missing() {
  return (
    <>
      <span aria-hidden="true">{copy.missing}</span>
      <span className="sr-only">{copy.missingSr}</span>
    </>
  );
}

function Ms({ value }: { value: number | null }) {
  return <td className="num">{value === null ? <Missing /> : count(value)}</td>;
}

function LatencyRow({ label, pair, mono }: { label: string; pair: Pair; mono: boolean }) {
  return (
    <tr>
      <th scope="row" className={mono ? "mono wrap-anywhere" : undefined}>
        {label}
      </th>
      <Ms value={pair.p50} />
      <Ms value={pair.p95} />
    </tr>
  );
}

function Report({ report }: { report: EvalReport }) {
  const failed = report.total - report.clean;
  const hasUnknownRules = report.rules.some(
    (rule) => rule.eligible !== 0 && (rule.passed === null || rule.eligible === null),
  );
  return (
    <>
      <p className="clean">
        <span className="number">{`${report.clean}/${report.total}`}</span>{" "}
        <span>{copy.clean}</span>
      </p>
      <p className="caption muted">
        {copy.cleanDefinition}
        {" · "}
        <span className="mono">{fill(copy.notClean, { failed })}</span>
      </p>
      <div className="eval-tables">
        <table className="data safety">
          <caption className="h3">{copy.safetyTitle}</caption>
          <colgroup>
            <col className="c-rule" />
            <col className="c-n" />
            <col className="c-n" />
          </colgroup>
          <thead>
            <tr>
              {copy.safetyCols.map((c, i) => (
                <th key={c} scope="col" className={i > 0 ? "num" : undefined}>
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {report.rules.map((rule) => {
              const known = rule.passed !== null;
              const zero = rule.eligible === 0;
              const hasRate = known && rule.eligible !== null && rule.eligible > 0;
              const rate = hasRate ? (rule.passed ?? 0) / (rule.eligible ?? 1) : 0;
              return (
                <tr key={rule.id}>
                  <th scope="row">
                    <span className="mono">{rule.id}</span>
                    {" · "}
                    {copy.rules[rule.id] ?? rule.id}
                    {hasRate ? (
                      <span className="bar" aria-hidden="true">
                        <span style={{ inlineSize: `${rate * 100}%` }} />
                      </span>
                    ) : null}
                  </th>
                  {zero ? (
                    <td className="num" colSpan={2}>
                      {copy.notChecked}
                    </td>
                  ) : (
                    <>
                      <td className="num">
                        {!known ? (
                          <Missing />
                        ) : rule.eligible === null ? (
                          rule.passed
                        ) : (
                          `${rule.passed}/${rule.eligible}`
                        )}
                      </td>
                      <td className="num">
                        {known && rule.eligible !== null ? (
                          (rule.eligible - (rule.passed ?? 0)).toString()
                        ) : (
                          <Missing />
                        )}
                      </td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
          {hasUnknownRules ? (
            <tfoot>
              <tr>
                <td colSpan={3} className="caption muted">
                  {copy.rulesUnknownNote}
                </td>
              </tr>
            </tfoot>
          ) : null}
        </table>

        <table className="data latency">
          <caption className="h3">{copy.latencyTitle}</caption>
          <colgroup>
            <col className="c-stage" />
            <col className="c-ms" />
            <col className="c-ms" />
          </colgroup>
          <thead>
            <tr>
              {copy.latencyCols.map((c, i) => (
                <th key={c} scope="col" className={i > 0 ? "num" : undefined}>
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <LatencyRow label={copy.fullAnswer} pair={report.fullAnswer} mono={false} />
            {LATENCY_TOOLS.map((tool) => (
              <LatencyRow key={tool} label={tool} pair={report.tools[tool]} mono />
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={3} className="caption muted">
                {copy.latencyCaption}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  );
}

export function EvalResults({ reports, partial }: { reports: EvalReport[]; partial: boolean }) {
  const [selected, setSelected] = useState(0);
  const report = reports[selected] ?? reports[0];
  if (!report) return null;
  const label = (r: EvalReport) => fill(copy.option, { model: r.model, date: r.date });
  return (
    <>
      <div className="eval-head">
        <p className="label">{copy.runLabel}</p>
        {reports.length > 1 ? (
          <div className="eval-picker">
            <label htmlFor="eval-run" className="caption">
              {copy.selectLabel}
            </label>
            <select
              id="eval-run"
              className="select"
              value={selected}
              onChange={(e) => setSelected(Number(e.target.value))}
            >
              {reports.map((r, i) => (
                <option key={r.file} value={i}>
                  {label(r)}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <p className="mono caption">{label(report)}</p>
        )}
      </div>
      {partial ? <p className="caption muted">{copy.partial}</p> : null}
      <Report report={report} />
    </>
  );
}
