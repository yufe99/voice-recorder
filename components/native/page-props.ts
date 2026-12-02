import type { AnyRecord } from "../site/content-blocks";

// The registry hands a page three things: its route, the approved copy for
// that page and the site's config. Each page reads the fields it needs, so
// the shape stays loose here and is checked at the point of use.
export type PageProps = {
  route?: unknown;
  content?: AnyRecord;
  config?: AnyRecord;
};
