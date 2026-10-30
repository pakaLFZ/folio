/**
 * Links inside a deck: a target names a slide by id (`#s012`) or an outside
 * URL (`http://...` / `https://...`). Nothing here checks whether the slide
 * exists; that is a `folio check` finding (FOLIO-LNK-001), never a write
 * refusal, because slides may be archived or reordered after the link is
 * written.
 */

/** A parsed link target. */
export type LinkTarget = { kind: "slide"; id: string } | { kind: "url"; href: string };

/**
 * Parse a link target string.
 *
 * @param target - as stored in markup (`[text](target)`) or a slot's `link`.
 * @returns the slide or URL it names, or null when it is neither `#sNNN` nor
 *   an `http`/`https` URL. A null means "not a link": drawn inert.
 */
export function parseLinkTarget(target: string): LinkTarget | null {
  const value = target.trim();
  if (value.startsWith("#")) {
    const id = value.slice(1);
    return /^s\d+$/.test(id) ? { kind: "slide", id } : null;
  }
  return /^https?:\/\//i.test(value) ? { kind: "url", href: value } : null;
}

/**
 * Normalize a `folio link --to` value to its stored form.
 *
 * @param value - `s012`, `#s012`, or a URL.
 * @returns `#s012` for a slide, the URL as given, or null when the value is
 *   neither a slide id nor an `http`/`https` URL.
 */
export function normalizeLinkTarget(value: string): string | null {
  const trimmed = value.trim();
  if (/^s\d+$/.test(trimmed)) return `#${trimmed}`;
  return parseLinkTarget(trimmed) ? trimmed : null;
}

/** Whether a target is a link at all (a slide id or a URL). */
export function isLinkTarget(target: string): boolean {
  return parseLinkTarget(target) !== null;
}
