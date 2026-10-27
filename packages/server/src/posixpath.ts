/**
 * Relative paths in one written form on every OS: forward slashes, as folio
 * stores, compares and prints them. On Linux and macOS this is `node:path`'s
 * own `relative`; on Windows its backslashes are turned into `/`.
 */
import { relative as nativeRelative } from "node:path";

/**
 * Turn a path into folio's stored form: forward slashes. A Windows path like
 * `C:\Users\...` becomes `C:/Users/...`, so writing it into a TOML basic
 * string cannot turn its backslashes into escapes (a raw `\U` is read as a
 * unicode escape and the file fails to parse).
 *
 * @param path - a path as `node:path` builds it on this OS, or a Windows path.
 * @returns the same path with every backslash written `/`.
 */
export function toPosix(path: string): string {
  return path.split("\\").join("/");
}

/**
 * `node:path`'s `relative`, written with forward slashes.
 *
 * @param from - the base directory.
 * @param to - the target path.
 * @returns the path from `from` to `to`, separated by `/`.
 */
export function relative(from: string, to: string): string {
  return toPosix(nativeRelative(from, to));
}
