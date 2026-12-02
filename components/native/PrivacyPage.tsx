import { SiteFooter, SiteHeader, type ChromeConfig } from "../site/SiteChrome";
import { PageToc, PlainItems } from "../site/page-parts";
import { renderInline, text, type AnyRecord } from "../site/content-blocks";
import type { PageProps } from "./page-props";

// The privacy page is read for one question: what happens to my recording?
// So the page opens with the device-bound facts as a short list of holds,
// then gives the full policy beside an index of its sections.
export default function PrivacyPage(props: PageProps) {
  const content = props.content ?? {};
  const config = props.config as unknown as ChromeConfig;
  const sections = (content.sections as AnyRecord[] | undefined) ?? [];
  const byId = (id: string) => sections.find((entry) => text(entry.id) === id);

  const stays = byId("what-stays-on-your-device");
  const leaves = byId("what-leaves-your-device");
  const staysItems = (stays?.items as AnyRecord[] | undefined) ?? [];
  const leavesItems = (leaves?.items as AnyRecord[] | undefined) ?? [];

  return (
    <>
      <SiteHeader config={config} currentPath="/privacy/" />
      <main id="main">
        <section className="page-head">
          <div className="container">
            <h1>{text(content.h1)}</h1>
            <p className="lead">{renderInline(text(content.heroText), "privacy-lead")}</p>
            <p className="vr-meta">Last updated <time dateTime="2026-11-28">28 November 2026</time>.</p>
          </div>
        </section>

        {stays ? (
          <section className="container vr-section">
            <div className="vr-holds">
              <h2>{text(stays.title)}</h2>
              {stays.body ? <p className="vr-section-lead">{renderInline(text(stays.body), "stays-body")}</p> : null}
              <ul className="vr-holds-list">
                {staysItems.map((item, index) => (
                  <li key={index}>
                    <strong>{text(item.title)}</strong>
                    <span>{text(item.body)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        ) : null}

        <section className="container vr-section vr-policy">
          <div className="vr-policy-grid">
            <PageToc sections={sections} label="On this page" />
            <div className="prose vr-policy-body">
              {sections.map((section) => (
                <section key={text(section.id)} id={text(section.id)} className="vr-policy-section">
                  <h2>{text(section.title)}</h2>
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
