/**
 * In-place edits of a `pack.json` text. Each edit touches only the member it
 * names, written in the file's own line ending and indent, so a CRLF file
 * stays CRLF and `720.0` elsewhere stays `720.0`.
 */
import { applyEdits, findNodeAtLocation, modify, parseTree, type FormattingOptions, type JSONPath } from "jsonc-parser";

export type PackEdit =
  | { op: "set"; path: JSONPath; value: unknown }
  | { op: "remove"; path: JSONPath }
  | { op: "rename"; path: JSONPath; to: string };

/** The file's line ending and indent, as jsonc-parser formatting options. */
export function formatOf(text: string): FormattingOptions {
  const indent = /\n([ \t]+)\S/.exec(text)?.[1] ?? "  ";
  return { eol: text.includes("\r\n") ? "\r\n" : "\n", insertSpaces: !indent.startsWith("\t"), tabSize: indent.startsWith("\t") ? 1 : indent.length };
}

/** Rename the member at `path` to `to`, keeping its position and value text. */
function renameMember(text: string, path: JSONPath, to: string): string {
  const value = findNodeAtLocation(parseTree(text)!, path);
  const key = value?.parent?.children?.[0];
  if (!value || !key || value.parent?.type !== "property") throw new Error(`${path.join(".")} is not in pack.json`);
  return text.slice(0, key.offset) + JSON.stringify(to) + text.slice(key.offset + key.length);
}

/**
 * Apply edits to the text of a JSON file in its own style.
 *
 * @param text - the whole file.
 * @param edits - set (replace or add at the end of its object), remove, or rename a member.
 * @returns the new text.
 */
export function editJsonText(text: string, edits: PackEdit[]): string {
  const formattingOptions = formatOf(text);
  let out = text;
  for (const edit of edits) {
    if (edit.op === "rename") out = renameMember(out, edit.path, edit.to);
    else out = applyEdits(out, modify(out, edit.path, edit.op === "set" ? edit.value : undefined, { formattingOptions }));
  }
  return out;
}

/**
 * Format a new JSON file the way folio stores files.
 *
 * @returns two-space JSON with a trailing newline.
 */
export function newJsonText(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}
