/**
 * Edits to a `pack.json` file that keep the file's own shape: its line endings,
 * its indent, its trailing newline and every byte outside the members written.
 * A member is replaced where it stands, or added at the end of its object.
 */
const ws = (t: string, i: number) => {
  while (i < t.length && /\s/.test(t[i]!)) i++;
  return i;
};

function skipString(t: string, i: number): number {
  for (i++; t[i] !== '"'; i++) if (t[i] === "\\") i++;
  return i + 1;
}

function skipValue(t: string, i: number): number {
  i = ws(t, i);
  const open = t[i];
  if (open === '"') return skipString(t, i);
  if (open !== "{" && open !== "[") {
    while (i < t.length && !/[\s,}\]]/.test(t[i]!)) i++;
    return i;
  }
  const close = open === "{" ? "}" : "]";
  for (i++; ; ) {
    i = ws(t, i);
    if (t[i] === close) return i + 1;
    if (open === "{") i = ws(t, skipString(t, i)) + 1;
    i = ws(t, skipValue(t, i));
    if (t[i] === ",") i++;
  }
}

interface Span {
  start: number;
  end: number;
}

/** The span of the value of `key` in the object starting at `at`, or null. */
function memberSpan(t: string, at: number, key: string): Span | null {
  for (let i = at + 1; ; ) {
    i = ws(t, i);
    if (t[i] !== '"') return null;
    const keyEnd = skipString(t, i);
    const name = JSON.parse(t.slice(i, keyEnd)) as string;
    const start = ws(t, ws(t, keyEnd) + 1);
    const end = skipValue(t, start);
    if (name === key) return { start, end };
    i = ws(t, end);
    if (t[i] === ",") i++;
  }
}

/** The span of the value at a key path, or null when a key is missing. */
function valueSpan(t: string, keys: string[]): Span | null {
  let span: Span | null = { start: ws(t, 0), end: skipValue(t, 0) };
  for (const key of keys) span = span && t[span.start] === "{" ? memberSpan(t, span.start, key) : null;
  return span;
}

/** The file's line ending and indent unit. */
function styleOf(t: string): { eol: string; unit: string } {
  const eol = t.includes("\r\n") ? "\r\n" : "\n";
  const unit = /\n([ \t]+)\S/.exec(t)?.[1] ?? "  ";
  return { eol, unit };
}

/**
 * Set one member of an object in JSON text, in the file's own style.
 *
 * @param text - the whole file.
 * @param parent - the key path of the object (`["layouts"]`); a missing object is added to its own parent.
 * @param key - the member to replace where it stands, or to add at the object's end.
 * @param value - the new value.
 * @returns the new text.
 */
export function setJsonMember(text: string, parent: string[], key: string, value: unknown): string {
  const { eol, unit } = styleOf(text);
  const object = valueSpan(text, parent);
  if (!object) return setJsonMember(text, parent.slice(0, -1), parent[parent.length - 1]!, { [key]: value });
  const indent = unit.repeat(parent.length + 1);
  const body = JSON.stringify(value, null, unit).split("\n").join(eol + indent);
  const member = memberSpan(text, object.start, key);
  if (member) return text.slice(0, member.start) + body + text.slice(member.end);
  let last = object.end - 2;
  while (/\s/.test(text[last]!)) last--;
  const entry = `${eol}${indent}${JSON.stringify(key)}: ${body}`;
  if (text[last] === "{") return `${text.slice(0, last + 1)}${entry}${eol}${unit.repeat(parent.length)}${text.slice(object.end - 1)}`;
  return `${text.slice(0, last + 1)},${entry}${text.slice(last + 1)}`;
}
