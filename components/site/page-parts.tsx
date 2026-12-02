import type { AnyRecord } from "./content-blocks";
import { renderInline, text } from "./content-blocks";

// Presentational pieces the inner pages share. They carry markup and
// spacing only; each page decides which of them it uses and where.

/** A list of points, each with a drawn tick. */
export function CheckItems({ items }: { items: AnyRecord[] }) {
  return (
    <ul className="vr-checklist">
      {items.map((item, index) => (
        <li key={index}>
          <svg className="vr-check" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
            <path
              d="M2.5 8.5 6.5 12.5 13.5 3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>
            <strong>{text(item.title)}</strong> {renderInline(text(item.body), `check-${index}`)}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** A plain list of points: a bold name and its explanation. */
export function PlainItems({ items }: { items: AnyRecord[] }) {
  return (
    <ul className="vr-plainitems">
      {items.map((item, index) => (
        <li key={index}>
          <strong>{text(item.title)}</strong> {renderInline(text(item.body), `plain-${index}`)}
        </li>
      ))}
    </ul>
  );
}

/** The index of the sections on a page, so a reader can jump to one. */
export function PageToc({ sections, label }: { sections: AnyRecord[]; label: string }) {
  return (
    <nav className="vr-toc" aria-label={label}>
      <p className="vr-toc-title">{label}</p>
      <ol>
        {sections.map((section, index) => (
          <li key={index}>
            <a href={`#${text(section.id)}`}>{text(section.title)}</a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
