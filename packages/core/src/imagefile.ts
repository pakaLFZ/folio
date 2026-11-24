/**
 * Images put on a slide from the browser (spec/slides/images.md): what kind
 * of image a file is, read from its bytes, and the name it is saved under.
 */

/** An image kind folio takes: its file extension and media type. */
export interface ImageKind {
  ext: "png" | "jpg" | "gif" | "webp" | "svg";
  type: string;
}

/** The folder of a deck pasted and dropped images are saved in. */
export const PASTED_FIGURE_DIR = "fig";

const startsWith = (bytes: Uint8Array, signature: number[], at = 0): boolean => signature.every((b, i) => bytes[at + i] === b);
const ascii = (text: string): number[] => [...text].map((c) => c.charCodeAt(0));

/** Whether the bytes are an SVG document: optional BOM, space, XML prolog and comments, then `<svg`. */
function isSvg(bytes: Uint8Array): boolean {
  const head = new TextDecoder().decode(bytes.subarray(0, 4096)).replace(/^\uFEFF/, "");
  const body = head.replace(/^\s*(<\?xml[\s\S]*?\?>\s*)?((<!--[\s\S]*?-->|<!DOCTYPE[^>]*>)\s*)*/i, "");
  return /^<svg[\s>]/i.test(body);
}

/**
 * The kind of an image from its first bytes; the name and declared type are
 * never trusted.
 *
 * @returns PNG, JPEG, GIF, WebP or SVG, or null for anything else.
 */
export function imageKindOf(bytes: Uint8Array): ImageKind | null {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { ext: "png", type: "image/png" };
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return { ext: "jpg", type: "image/jpeg" };
  if (startsWith(bytes, ascii("GIF87a")) || startsWith(bytes, ascii("GIF89a"))) return { ext: "gif", type: "image/gif" };
  if (startsWith(bytes, ascii("RIFF")) && startsWith(bytes, ascii("WEBP"), 8)) return { ext: "webp", type: "image/webp" };
  return isSvg(bytes) ? { ext: "svg", type: "image/svg+xml" } : null;
}

/**
 * The deck-relative path a pasted image is saved under:
 * `fig/pasted-<yyyymmdd-hhmmss>-<suffix>.<ext>`, in UTC.
 *
 * @param suffix - a few hex digits that keep two pastes in one second apart.
 */
export function pastedFigurePath(at: Date, suffix: string, kind: ImageKind): string {
  const stamp = at.toISOString().slice(0, 19).replace(/-|:/g, "").replace("T", "-");
  return `${PASTED_FIGURE_DIR}/pasted-${stamp}-${suffix}.${kind.ext}`;
}
