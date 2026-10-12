/** What the notice says once the PDF is written. */
export function savedText(r: { file: string; warnings: number; stale: string[] }): string {
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  const extras = [r.warnings ? plural(r.warnings, "warning") : "", r.stale.length ? `${plural(r.stale.length, "figure")} still drawing` : ""].filter(Boolean);
  return `Saved ${r.file}${extras.length ? `, ${extras.join(", ")}` : ""}`;
}
