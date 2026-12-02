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
                          {Object.values(row).map((value, cellIndex) => (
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

        return (
          <section className="vr-section" key={id} id={id}>
            <div className="container">
              <div className="two">
                <div className="prose">
                  {title ? <h2>{title}</h2> : null}
                  {body ? <p>{renderInline(body, `${id}-body`)}</p> : null}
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
        <div className="prose">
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
          <VoiceRecorder s={s} />
        </div>

        <SectionBlocks content={content} />

        <FaqBlock content={content} title="Limits and common questions" />
      </main>
      <SiteFooter config={config} />
    </>
  );
}
