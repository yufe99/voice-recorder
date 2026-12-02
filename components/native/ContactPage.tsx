import { SiteFooter, SiteHeader, type ChromeConfig } from "../site/SiteChrome";
import { CheckItems, PageToc, PlainItems } from "../site/page-parts";
import { renderInline, text, type AnyRecord } from "../site/content-blocks";
import type { PageProps } from "./page-props";

// The contact page: the form is the point of the page, so it sits beside the
// list of what people write about, and the address the eye lands on is the
// form itself — there is no email inbox to quote on this site.
export default function ContactPage(props: PageProps) {
  const content = props.content ?? {};
  const config = props.config as unknown as ChromeConfig;
  const sections = (content.sections as AnyRecord[] | undefined) ?? [];
  const byId = (id: string) => sections.find((entry) => text(entry.id) === id);

  const about = byId("what-people-write-about");
  const include = byId("what-to-include");
  const cannot = byId("what-this-site-cannot-help-with");
  const reaches = byId("how-your-message-reaches-us");

  const aboutItems = (about?.items as AnyRecord[] | undefined) ?? [];
  const includeItems = (include?.items as AnyRecord[] | undefined) ?? [];
  const cannotItems = (cannot?.items as AnyRecord[] | undefined) ?? [];
  const reachesItems = (reaches?.items as AnyRecord[] | undefined) ?? [];

  return (
    <>
      <SiteHeader config={config} currentPath="/contact/" />
      <main id="main">
        <section className="page-head">
          <div className="container">
            <h1>{text(content.h1)}</h1>
            <p className="lead">{renderInline(text(content.heroText), "contact-lead")}</p>
            <p className="vr-meta">Last updated <time dateTime="2026-11-28">28 November 2026</time>.</p>
          </div>
        </section>

        <section className="container vr-contact-grid">
          <div className="vr-contact-form-col">
            <form className="vr-form" data-shipsite-contact method="post" action="/api/_site/contact">
              <div className="field">
                <label htmlFor="contact-name">Your name</label>
                <input
                  className="input"
                  id="contact-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="contact-email">Email address</label>
                <input
                  className="input"
                  id="contact-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="contact-message">Your message</label>
                <textarea
                  className="textarea"
                  id="contact-message"
                  name="message"
                  rows={7}
                  required
                />
              </div>
              <button className="btn btn--primary" type="submit">
                Send message
              </button>
              <p className="vr-form-status" data-shipsite-status role="status" aria-live="polite" />
            </form>
            <p className="vr-form-note">
              The form posts to this site&apos;s own Worker and the message is stored in its own
              database. Nothing you type here is sent anywhere else.
            </p>
          </div>

          <div className="vr-contact-side">
            {about ? (
              <section className="vr-side-block" id="what-people-write-about">
                <h2>{text(about.title)}</h2>
                {about.body ? <p>{renderInline(text(about.body), "about-body")}</p> : null}
                <CheckItems items={aboutItems} />
              </section>
            ) : null}

            {include ? (
              <section className="vr-side-block" id="what-to-include">
                <h2>{text(include.title)}</h2>
                {include.body ? <p>{renderInline(text(include.body), "include-body")}</p> : null}
                <PlainItems items={includeItems} />
              </section>
            ) : null}

            {cannot ? (
              <section className="vr-side-block" id="what-this-site-cannot-help-with">
                <h2>{text(cannot.title)}</h2>
                {cannot.body ? <p>{renderInline(text(cannot.body), "cannot-body")}</p> : null}
                <PlainItems items={cannotItems} />
              </section>
            ) : null}

            {reaches ? (
              <section className="vr-side-block" id="how-your-message-reaches-us">
                <h2>{text(reaches.title)}</h2>
                {reaches.body ? <p>{renderInline(text(reaches.body), "reaches-body")}</p> : null}
                <PlainItems items={reachesItems} />
              </section>
            ) : null}
          </div>
        </section>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
