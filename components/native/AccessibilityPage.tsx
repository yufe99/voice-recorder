import { SiteFooter, SiteHeader, type ChromeConfig } from "../site/SiteChrome";
import { CheckItems, PlainItems } from "../site/page-parts";
import { renderInline, text, type AnyRecord } from "../site/content-blocks";
import type { PageProps } from "./page-props";

// The accessibility statement is a claim list a reader can check against the
// tool, so it opens with what has been built as a ticked list, then explains
// the screen-reader path, states the gaps plainly and says how to report one.
// Every frozen section keeps its own anchor, in the order the copy gives.
export default function AccessibilityPage(props: PageProps) {
  const content = props.content ?? {};
  const config = props.config as unknown as ChromeConfig;
  const sections = (content.sections as AnyRecord[] | undefined) ?? [];
  const byId = (id: string) => sections.find((entry) => text(entry.id) === id);

  const built = byId("what-has-been-built");
  const reader = byId("recording-with-a-screen-reader");
  const gaps = byId("known-gaps");
  const telling = byId("telling-us");

  const builtItems = (built?.items as AnyRecord[] | undefined) ?? [];
  const readerItems = (reader?.items as AnyRecord[] | undefined) ?? [];
  const gapsItems = (gaps?.items as AnyRecord[] | undefined) ?? [];
  const tellingItems = (telling?.items as AnyRecord[] | undefined) ?? [];

  return (
    <>
      <SiteHeader config={config} currentPath="/accessibility/" />
      <main id="main">
        <section className="page-head">
          <div className="container">
            <h1>{text(content.h1)}</h1>
            <p className="lead">{renderInline(text(content.heroText), "a11y-lead")}</p>
            <p className="vr-meta">Last updated <time dateTime="2026-11-28">28 November 2026</time>.</p>
          </div>
        </section>

        {built ? (
          <section className="container vr-section" id={text(built.id)}>
            <h2>{text(built.title)}</h2>
            {built.body ? <p className="vr-section-lead">{renderInline(text(built.body), "built-body")}</p> : null}
            <CheckItems items={builtItems} />
          </section>
        ) : null}

        {reader ? (
          <section className="container vr-section vr-section--tint" id={text(reader.id)}>
            <h2>{text(reader.title)}</h2>
            {reader.body ? <p className="vr-section-lead">{renderInline(text(reader.body), "reader-body")}</p> : null}
            <PlainItems items={readerItems} />
          </section>
        ) : null}

        {gaps ? (
          <section className="container vr-section" id={text(gaps.id)}>
            <h2>{text(gaps.title)}</h2>
            {gaps.body ? <p className="vr-section-lead">{renderInline(text(gaps.body), "gaps-body")}</p> : null}
            <PlainItems items={gapsItems} />
          </section>
        ) : null}

        {telling ? (
          <section className="container vr-section vr-section--tint" id={text(telling.id)}>
            <h2>{text(telling.title)}</h2>
            {telling.body ? <p className="vr-section-lead">{renderInline(text(telling.body), "telling-body")}</p> : null}
            <PlainItems items={tellingItems} />
            <p>
              <a className="vr-quiet-link" href="/contact/">
                Send a message about an accessibility problem
              </a>
            </p>
          </section>
        ) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
