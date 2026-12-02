import { SiteFooter, SiteHeader, type ChromeConfig } from "../site/SiteChrome";
import { PageToc, PlainItems } from "../site/page-parts";
import { renderInline, text, type AnyRecord } from "../site/content-blocks";
import type { PageProps } from "./page-props";

// The terms are rules, so they read as a numbered list of clauses: plain,
// one line each, with the section index beside them for the long page.
export default function TermsPage(props: PageProps) {
  const content = props.content ?? {};
  const config = props.config as unknown as ChromeConfig;
  const sections = (content.sections as AnyRecord[] | undefined) ?? [];

  return (
    <>
      <SiteHeader config={config} currentPath="/terms/" />
      <main id="main">
        <section className="page-head">
          <div className="container">
            <h1>{text(content.h1)}</h1>
            <p className="lead">{renderInline(text(content.heroText), "terms-lead")}</p>
            <p className="vr-meta">Last updated <time dateTime="2026-11-28">28 November 2026</time>.</p>
          </div>
        </section>

        <section className="container vr-section vr-policy">
          <div className="vr-policy-grid">
            <PageToc sections={sections} label="Clauses" />
            <div className="prose vr-policy-body">
              {sections.map((section, index) => (
                <section key={text(section.id)} id={text(section.id)} className="vr-policy-section">
                  <h2>
                    <span className="vr-clause-number">{index + 1}.</span> {text(section.title)}
                  </h2>
                  {section.body ? <p>{renderInline(text(section.body), `${text(section.id)}-body`)}</p> : null}
                  {(section.items as AnyRecord[] | undefined)?.length ? (
                    <PlainItems items={(section.items as AnyRecord[]) ?? []} />
                  ) : null}
                </section>
              ))}
            </div>
          </div>
        </section>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
