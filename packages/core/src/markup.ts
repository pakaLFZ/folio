/**
 * Minimal inline markup for slot text: `**bold**`, `X_{sub}` and `X^{sup}`.
 * Nothing else is formatting; every other character is literal text.
 */

export interface Run {
  text: string;
  bold: boolean;
  script: "none" | "sub" | "sup";
}

const TOKEN = /\*\*|_\{([^{}]*)\}|\^\{([^{}]*)\}/g;

/**
 * Parse marked-up text into runs.
 *
 * @param source - the slot string as stored in the slide.
 * @returns consecutive runs; an unclosed `**` turns bold on to the end, as typed.
 *   Used by the renderer and by `plainText`.
 */
export function parseMarkup(source: string): Run[] {
  const runs: Run[] = [];
  let bold = false;
  let last = 0;
  const push = (text: string, script: Run["script"]) => {
    if (text) runs.push({ text, bold, script });
  };
  for (const match of source.matchAll(TOKEN)) {
    push(source.slice(last, match.index), "none");
    if (match[0] === "**") bold = !bold;
    else if (match[1] !== undefined) push(match[1], "sub");
    else push(match[2] ?? "", "sup");
    last = match.index + match[0].length;
  }
  push(source.slice(last), "none");
  return runs;
}

/**
 * Write runs back as marked-up text.
 *
 * @param runs - runs, for example read back from an edited slot.
 * @returns the markup string; adjacent bold runs share one `**` pair.
 */
export function serializeMarkup(runs: Run[]): string {
  let out = "";
  let bold = false;
  for (const run of runs) {
    if (run.bold !== bold) {
      out += "**";
      bold = run.bold;
    }
    out += run.script === "sub" ? `_{${run.text}}` : run.script === "sup" ? `^{${run.text}}` : run.text;
  }
  return bold ? `${out}**` : out;
}

/**
 * The visible characters of marked-up text.
 *
 * @param source - the slot string.
 * @returns the text with markup removed, used for character limits and search.
 */
export function plainText(source: string): string {
  return parseMarkup(source)
    .map((r) => r.text)
    .join("");
}
