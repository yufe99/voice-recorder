import { SiteFooter, SiteHeader, type ChromeConfig } from "../site/SiteChrome";
import { CheckItems } from "../site/page-parts";
import { FaqList, renderInline, text, type AnyRecord } from "../site/content-blocks";
import type { PageProps } from "./page-props";

function isTrue(value: unknown): boolean {
  return value === true;
}

function checkedDate(table: AnyRecord): { iso: string; label: string } | null {
  const raw = text(table.lastCheckedAt);
  if (!raw) return null;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return {
    iso: raw,
    label: parsed.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }),
  };
}

export default function PricingPage(props: PageProps) {
  const content = props.content ?? {};
  const config = props.config as unknown as ChromeConfig;
  const sections = (content.sections as AnyRecord[] | undefined) ?? [];
  const byId = (id: string) => sections.find((entry) => text(entry.id) === id);
  const plans = byId("plans");
  const comparison = byId("comparison");
  const faqSection = byId("faq");
  const faq = (content.faq as AnyRecord[] | undefined) ?? [];
  const ctas = (content.ctas as AnyRecord[] | undefined) ?? [];
  const primary = ctas.find((cta) => isTrue(cta.primary)) ?? ctas[0];
  const secondary = ctas.find((cta) => !isTrue(cta.primary));

  const planItems = (plans?.items as AnyRecord[] | undefined) ?? [];
  const table = comparison?.table as AnyRecord | undefined;
  const columns = (table?.columns as string[] | undefined) ?? [];
  const rows = (table?.rows as AnyRecord[] | undefined) ?? [];
  const checked = table ? checkedDate(table) : null;

  return (
    <>
      <SiteHeader config={config} />
      <main>
        <section className="page-head">
          <div className="container">
            <h1>{text(content.h1)}</h1>
            <p className="lead">{renderInline(text(content.heroText), "pricing-lead")}</p>
          </div>
        </section>

        <section className="container" id="plans">
          <div className="vr-plan">
            <div className="vr-plan-head">
              <p className="vr-plan-name">Free</p>
              <p className="vr-plan-price">
                <span className="vr-plan-figure">$0</span>
                <span className="vr-plan-term">forever</span>
              </p>
            </div>
            {plans ? <p className="vr-plan-body">{renderInline(text(plans.body), "plan-body")}</p> : null}
            <CheckItems items={planItems} />
            <div className="vr-plan-actions">
              {primary ? (
                <a className="btn btn--primary" href={text(primary.href)}>
                  {text(primary.label)}
                </a>
              ) : null}
              {secondary ? (
                <a className="vr-quiet-link" href={text(secondary.href)}>
                  {text(secondary.label)}
                </a>
              ) : null}
            </div>
          </div>
        </section>

        {comparison ? (
          <section className="container vr-section" id="comparison">
            <h2>{text(comparison.title)}</h2>
            <p className="vr-section-lead">{renderInline(text(comparison.body), "comparison-body")}</p>
            {table ? (
              <div className="vr-table-wrap">
                <table className="vr-table">
                  <thead>
                    <tr>
                      {columns.map((column) => (
                        <th key={column} scope="col">
                          {column}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row, rowIndex) => (
                      <tr key={rowIndex}>
                        {((row.cells as string[] | undefined) ?? []).map((cell, cellIndex) => (
                          <td key={cellIndex}>{cell}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {checked ? (
                  <p className="vr-table-note">
                    Checked <time dateTime={checked.iso}>{checked.label}</time> ·{" "}
                    <a
                      href="https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder"
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      Source: MDN MediaRecorder
                    </a>
                  </p>
                ) : null}
              </div>
            ) : null}
          </section>
        ) : null}

        {faqSection || faq.length ? (
          <section className="container vr-section" id="faq">
            {faqSection ? <h2>{text(faqSection.title)}</h2> : null}
            {faqSection ? (
              <p className="vr-section-lead">{renderInline(text(faqSection.body), "faq-body")}</p>
            ) : null}
            <FaqList faq={faq} />
          </section>
        ) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
