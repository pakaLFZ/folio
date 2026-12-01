/** What the notice says once a PDF, PowerPoint or folio deck is handed to the browser's downloads. */
export function savedText(r: { file: string; bytes?: number; warnings: number; stale: string[]; approximations?: number }): string {
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  const extras = [
    r.warnings ? plural(r.warnings, "warning") : "",
    r.stale.length ? `${plural(r.stale.length, "figure")} still drawing` : "",
    r.approximations ? `${plural(r.approximations, "object")} drawn as pictures` : "",
  ].filter(Boolean);
  const size = r.bytes === undefined ? "" : ` (${fileSize(r.bytes)})`;
  return `Downloading ${r.file}${size}${extras.length ? `, ${extras.join(", ")}` : ""}`;
}

/**
 * A file size as people read it: bytes below 1 kB, then kB, then MB with one
 * decimal (decimal units, as the browser's download list shows them).
 */
export function fileSize(bytes: number): string {
  if (bytes < 1000) return `${bytes} B`;
  if (bytes < 1_000_000) return `${Math.round(bytes / 1000)} kB`;
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
}
