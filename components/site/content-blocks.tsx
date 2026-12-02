import type { ReactNode } from "react";

// Small renderers the inner pages share: they turn the approved copy in
// content/<page>.json into marked-up blocks. Each page composes them in its
// own way; none of them decides a page's layout.

export type AnyRecord = Record<string, unknown>;

export function text(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return "";
}

export function renderInline(value: string, key: string): ReactNode {
  if (!value) return null;
  const parts: ReactNode[] = [];
  const pattern = /\[([^\]]+)\]\(([^)]+)\)/g;
  let lastIndex = 0;
  let match = pattern.exec(value);
  let index = 0;
  while (match) {
    if (match.index > lastIndex) parts.push(value.slice(lastIndex, match.index));
    parts.push(
      <a key={`${key}-${index}`} href={match[2]}>
        {match[1]}
      </a>,
    );
    lastIndex = match.index + match[0].length;
    index += 1;
    match = pattern.exec(value);
  }
  if (lastIndex < value.length) parts.push(value.slice(lastIndex));
  return parts.length ? parts : value;
}

export function Paragraph({ value, className }: { value: unknown; className?: string }) {
  const body = text(value);
  if (!body) return null;
  return <p className={className}>{renderInline(body, "p")}</p>;
}

export function ItemList({ items, className }: { items: AnyRecord[]; className?: string }) {
  if (!items.length) return null;
  return (
    <ul className={className}>
      {items.map((item, index) => (
        <li key={`${text(item.title)}-${index}`}>
          {text(item.title) ? <strong>{text(item.title)}</strong> : null}
          {text(item.title) && text(item.body) ? <span> — </span> : null}
          {text(item.body) ? renderInline(text(item.body), `li-${index}`) : null}
        </li>
      ))}
    </ul>
  );
}

export function TableBlock({ table }: { table: AnyRecord }) {
  const head = (table.head ?? []) as unknown[];
  const rows = (table.rows ?? []) as unknown[][];
  if (!head.length) return null;
  return (
    <div className="vr-table-wrap">
      <table className="vr-table">
        <thead>
          <tr>
            {head.map((cell, index) => (
              <th key={index} scope="col">
                {text(cell)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {row.map((cell, cellIndex) => (
                <td key={cellIndex}>
                  {typeof cell === "string" && cell.includes("](")
                    ? renderInline(cell, `cell-${rowIndex}-${cellIndex}`)
                    : text(cell)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function FaqList({ faq, className }: { faq: AnyRecord[]; className?: string }) {
  if (!faq.length) return null;
  return (
    <dl className={className ?? "vr-faq"}>
      {faq.map((entry, index) => (
        <div key={`${text(entry.question)}-${index}`}>
          <dt>{text(entry.question)}</dt>
          <dd>{renderInline(text(entry.answer), `faq-${index}`)}</dd>
        </div>
      ))}
    </dl>
  );
}

export function PageFooterNote({ children }: { children: ReactNode }) {
  return <p className="vr-page-note">{children}</p>;
}
