import { SiteFooter, SiteHeader, type ChromeConfig } from "../site/SiteChrome";
import { PlainItems } from "../site/page-parts";
import { renderInline, text, type AnyRecord } from "../site/content-blocks";
import type { PageProps } from "./page-props";

// The cookie notice answers one question — what does this site store in my
// browser? — so it stays short: what is not set, what the browser keeps
// instead, how to clear it, and how to ask. Every frozen section keeps its
// own anchor, in the order the copy gives.
export default function CookiesPage(props: PageProps) {
  const content = props.content ?? {};
  const config = props.config as unknown as ChromeConfig;
  const sections = (content.sections as AnyRecord[] | undefined) ?? [];
  const byId = (id: string) => sections.find((entry) => text(entry.id) === id);

  const none = byId("cookies-this-site-does-not-set");
  const stores = byId("what-your-browser-stores");
  const manages = byId("managing-stored-data");
  const questions = byId("cookie-questions");

  const noneItems = (none?.items as AnyRecord[] | undefined) ?? [];
  const storesItems = (stores?.items as AnyRecord[] | undefined) ?? [];
  const managesItems = (manages?.items as AnyRecord[] | undefined) ?? [];
  const questionsItems = (questions?.items as AnyRecord[] | undefined) ?? [];

  return (
    <>
      <SiteHeader config={config} currentPath="/cookies/" />
      <main id="main">
        <section className="page-head">
          <div className="container">
            <h1>{text(content.h1)}</h1>
            <p className="lead">{renderInline(text(content.heroText), "cookies-lead")}</p>
            <p className="vr-meta">Last updated <time dateTime="2026-11-28">28 November 2026</time>.</p>
          </div>
        </section>

        {none ? (
          <section className="container vr-section" id={text(none.id)}>
            <h2>{text(none.title)}</h2>
            {none.body ? <p className="vr-section-lead">{renderInline(text(none.body), "none-body")}</p> : null}
            <PlainItems items={noneItems} />
          </section>
        ) : null}

        {stores ? (
          <section className="container vr-section vr-section--tint" id={text(stores.id)}>
            <h2>{text(stores.title)}</h2>
            {stores.body ? <p className="vr-section-lead">{renderInline(text(stores.body), "stores-body")}</p> : null}
            <dl className="vr-store-list">
              {storesItems.map((item, index) => (
                <div key={index}>
                  <dt>{text(item.title)}</dt>
                  <dd>{renderInline(text(item.body), `store-${index}`)}</dd>
                </div>
              ))}
            </dl>
          </section>
        ) : null}

        {manages ? (
          <section className="container vr-section" id={text(manages.id)}>
            <h2>{text(manages.title)}</h2>
            {manages.body ? <p className="vr-section-lead">{renderInline(text(manages.body), "manages-body")}</p> : null}
            <PlainItems items={managesItems} />
          </section>
        ) : null}

        {questions ? (
          <section className="container vr-section vr-section--tint" id={text(questions.id)}>
            <h2>{text(questions.title)}</h2>
            {questions.body ? <p className="vr-section-lead">{renderInline(text(questions.body), "questions-body")}</p> : null}
            <PlainItems items={questionsItems} />
          </section>
        ) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
