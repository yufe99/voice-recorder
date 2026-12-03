import type { ReactNode } from "react";
import { SiteHeader, SiteFooter, type ChromeConfig } from "../site/SiteChrome";
import VoiceRecorder from "./VoiceRecorder";
import { uiStringsFor } from "../../lib/ui-strings";
import type { AnyRecord } from "../site/content-blocks";
import type { PageProps } from "./page-props";

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function renderInline(value: string, keyPrefix: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const pattern = /\[([^\]]+)\]\(([^)]+)\)/g;
  let lastIndex = 0;
  let match = pattern.exec(value);
  let index = 0;
  while (match) {
    if (match.index > lastIndex) parts.push(value.slice(lastIndex, match.index));
    parts.push(
      <a key={`${keyPrefix}-link-${index}`} href={match[2]}>
        {match[1]}
      </a>,
    );
    lastIndex = match.index + match[0].length;
    match = pattern.exec(value);
    index += 1;
  }
  if (lastIndex < value.length) parts.push(value.slice(lastIndex));
  return parts;
}

function Cell({ value }: { value: unknown }) {
  if (value === null || value === undefined) return <td>—</td>;
  if (typeof value === "string") return <td>{value}</td>;
  const record = value as AnyRecord;
  const label = text(record.label) || text(record.value) || text(record.text);
  const href = text(record.sourceUrl);
  const sourceLabel = text(record.sourceLabel) || text(record.source);
  if (href && /^https?:\/\//.test(href) && !/^https?:\/\/site\.example/.test(href)) {
    return (
      <td>
        {label}{" "}
        <a href={href} rel="noopener noreferrer" target="_blank">
          {sourceLabel || "source"}
        </a>
      </td>
    );
  }
  return <td>{label}</td>;
}

const WAVE_BARS = [12, 26, 18, 34, 22, 40, 16, 30, 24, 38, 14, 28, 20, 32, 18];

/**
 * The path one take takes: the microphone feeds this tab, the tab draws the
 * take and holds the trim handles, and the finished file is written to the
 * visitor's own downloads folder. Drawn in the site's own colours, from the
 * recorder's own vocabulary.
 */
function PathFigure() {
  const barWidth = 6;
  const barGap = 8;
  const startX = 486;
  const baseY = 120;
  const nodes = [
    { label: "Microphone", y: 44 },
    { label: "This tab", y: 104 },
    { label: "Your downloads", y: 164 },
  ];
  return (
    <figure className="vr-fig">
      <svg
        className="vr-fig-svg"
        viewBox="0 0 720 240"
        role="img"
        aria-label="A diagram: the microphone feeds this browser tab, the tab draws the take and holds the trim handles, and the exported file is written to the visitor's own downloads folder."
      >
        <text x="470" y="20" fontSize="14" fill="#3A4A4D">
          The take, with its trim handles
        </text>
        <rect x="470" y="30" width="230" height="180" rx="12" fill="#10262B" />
        {WAVE_BARS.map((height, index) => (
          <rect
            key={index}
            x={startX + index * (barWidth + barGap)}
            y={baseY - height / 2}
            width={barWidth}
            height={height}
            rx={barWidth / 2}
            fill="#E8A93C"
          />
        ))}
        <line x1="540" y1="44" x2="540" y2="196" stroke="#8FD8CB" strokeWidth="3" />
        <line x1="632" y1="44" x2="632" y2="196" stroke="#8FD8CB" strokeWidth="3" />
        {nodes.map((node) => (
          <g key={node.label}>
            <rect x="20" y={node.y} width="280" height="48" rx="10" fill="#E7EDEA" />
            <text x="44" y={node.y + 30} fontSize="16" fill="#10262B">
              {node.label}
            </text>
          </g>
        ))}
        <line x1="160" y1="92" x2="160" y2="100" stroke="#0E5A63" strokeWidth="2" />
        <polygon points="160,104 154,96 166,96" fill="#0E5A63" />
        <line x1="160" y1="152" x2="160" y2="160" stroke="#0E5A63" strokeWidth="2" />
        <polygon points="160,164 154,156 166,156" fill="#0E5A63" />
        <line x1="300" y1="128" x2="452" y2="120" stroke="#0E5A63" strokeWidth="2" strokeDasharray="7 6" />
        <polygon points="466,120 454,114 454,126" fill="#0E5A63" />
      </svg>
      <figcaption>
        Where the audio goes: the microphone, this tab, the trim handles, then your own downloads folder.
      </figcaption>
    </figure>
  );
}

export function SectionBlocks({ content }: { content: AnyRecord }) {
  const sections = (content.sections ?? []) as AnyRecord[];
  return (
    <>
      {sections.map((section) => {
        const id = text(section.id);
        const title = text(section.title);
        const body = text(section.body);
        const steps = (section.steps ?? []) as AnyRecord[];
        const items = (section.items ?? []) as AnyRecord[];
        const table = section.table as AnyRecord | undefined;

        if (table) {
          const columns = (table.columns ?? []) as string[];
          const rows = (table.rows ?? []) as AnyRecord[];
          return (
            <section className="vr-section" key={id} id={id}>
              <div className="container">
                {title ? <h2>{title}</h2> : null}
                {body ? <p className="lead">{renderInline(body, `${id}-lead`)}</p> : null}
                <div className="vr-table-wrap">
                  <table className="table">
                    {columns.length ? (
                      <thead>
                        <tr>
                          {columns.map((column) => (
                            <th key={column} scope="col">
                              {column}
                            </th>
                          ))}
                        </tr>
                      </thead>
                    ) : null}
                    <tbody>
                      {rows.map((row, rowIndex) => (
                        <tr key={rowIndex}>
                          {((row.cells as unknown[] | undefined) ?? []).map((value, cellIndex) => (
                            <Cell key={cellIndex} value={value} />
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          );
        }

        const head = (
          <>
            {title ? <h2>{title}</h2> : null}
            {body ? <p>{renderInline(body, `${id}-body`)}</p> : null}
          </>
        );

        if (id === "how-it-works") {
          return (
            <section className="vr-section" key={id} id={id}>
              <div className="container">
                <div className="vr-split">
                  <div className="vr-read">
                    {head}
                    {steps.length ? (
                      <ol className="steps">
                        {steps.map((step) => (
                          <li key={text(step.title)}>
                            <h3>{text(step.title)}</h3>
                            <p>{renderInline(text(step.body), `${id}-step`)}</p>
                          </li>
                        ))}
                      </ol>
                    ) : null}
                  </div>
                  <div className="vr-side">
                    <PathFigure />
                  </div>
                </div>
              </div>
            </section>
          );
        }

        if (id === "formats-and-export") {
          return (
            <section className="vr-section" key={id} id={id}>
              <div className="container">
                <div className="vr-read">{head}</div>
                <div className="vr-tiles">
                  {steps.map((step) => (
                    <div className="vr-tile" key={text(step.title)}>
                      <h3>{text(step.title)}</h3>
                      <p>{renderInline(text(step.body), `${id}-step`)}</p>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          );
        }

        if (id === "privacy-local-only") {
          return (
            <section className="vr-section" key={id} id={id}>
              <div className="container">
                <div className="vr-read">{head}</div>
                <ul className="vr-keys">
                  {items.map((item) => (
                    <li key={text(item.title)}>
                      <strong>{text(item.title)}</strong>
                      <p>{renderInline(text(item.body), `${id}-item`)}</p>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          );
        }

        return (
          <section className="vr-section" key={id} id={id}>
            <div className="container">
              <div className="vr-read">
                {head}
                {steps.length ? (
                  <ol className="steps">
                    {steps.map((step) => (
                      <li key={text(step.title)}>
                        <h3>{text(step.title)}</h3>
                        <p>{renderInline(text(step.body), `${id}-step`)}</p>
                      </li>
                    ))}
                  </ol>
                ) : null}
                {items.length ? (
                  <ul className="vr-list">
                    {items.map((item) => (
                      <li key={text(item.title)}>
                        <strong>{text(item.title)}</strong>
                        {text(item.body) ? <span> — {renderInline(text(item.body), `${id}-item`)}</span> : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </div>
          </section>
        );
      })}
    </>
  );
}

export function FaqBlock({ content, title }: { content: AnyRecord; title: string }) {
  const faq = (content.faq ?? []) as AnyRecord[];
  if (!faq.length) return null;
  return (
    <section className="vr-section" id="faq">
      <div className="container">
        <div className="vr-faq-wrap">
          <h2>{title}</h2>
          <dl className="vr-faq">
            {faq.map((entry) => (
              <div key={text(entry.question)}>
                <dt>{text(entry.question)}</dt>
                <dd>{renderInline(text(entry.answer), "faq")}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}

export default function HomePage(props: PageProps) {
  const content = (props.content ?? {}) as AnyRecord;
  const config = (props.config ?? {}) as unknown as ChromeConfig;
  const s = uiStringsFor("en");
  const ctas = (content.ctas ?? []) as AnyRecord[];

  return (
    <>
      <SiteHeader config={config} currentPath="/" />
      <main id="main">
        <section className="hero">
          <img className="hero-photo" src="/images/recorder-desk.png" alt="" />
          <div className="container hero-in">
            <h1>{text(content.h1)}</h1>
            <p className="lead">{renderInline(text(content.heroText), "hero")}</p>
            {ctas.length ? (
              <div className="hero-cta">
                {ctas.map((cta) => (
                  <a key={text(cta.href)} className="btn btn--quiet" href={text(cta.href) === "/" ? "#recorder" : text(cta.href)}>
                    {text(cta.label)}
                  </a>
                ))}
              </div>
            ) : null}
          </div>
        </section>

        <div className="container deck" id="recorder">
          <div className="vr-cap" data-capability="voice-record-take" data-operation="voice-record-take" data-state="idle">
          <div className="vr-cap" data-capability="voice-pause-resume" data-operation="voice-pause-resume" data-state="idle">
          <div className="vr-cap" data-capability="voice-trim-take" data-operation="voice-trim-take" data-state="idle">
          <div className="vr-cap" data-capability="voice-export-audio" data-operation="voice-export-audio" data-state="idle">
          <div className="vr-cap" data-capability="voice-transcribe-on-device" data-operation="voice-transcribe-on-device" data-state="idle">
<VoiceRecorder s={s} />
          </div>
          </div>
          </div>
          </div>
          </div>
        </div>

        <SectionBlocks content={content} />

        <FaqBlock content={content} title="Limits and common questions" />

        <section className="container vr-closing" aria-labelledby="closing-title">
          <h2 id="closing-title">Ready when you are</h2>
          <p className="lead">
            The recorder is the first thing on this page: press it, speak, stop, and take the file with you.
          </p>
          <p className="vr-meta">
            Last updated <time dateTime="2026-11-28">28 November 2026</time>.
          </p>
          <a className="btn btn--primary" href="#recorder">
            {s["tool.start"]}
          </a>
        </section>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
