/**
 * Secondary data in a deck, raw data outside it (spec/slides/secondary-data.md).
 * A deck file larger than one limit that is not a rendered image and sits in
 * no hidden folder is raw data: `folio check` warns about it (FOLIO-DAT-001)
 * and `folio deck export` leaves it out. Values in, values out; the caller
 * walks the folder.
 */
import { makeWarning, type FolioWarning } from "./warnings.js";

/** The one limit check and export share: 5 MB, as 5 x 1024 x 1024 bytes. A file larger than this is raw data. */
export const RAW_DATA_LIMIT_BYTES = 5 * 1024 * 1024;

/** Rendered images slides display; never counted as data, whatever their size. */
const RENDERED_IMAGE = /\.(png|jpe?g|gif|webp|svgz?|pdf|tiff?|bmp|ico|avif|heic|heif|eps|emf|wmf)$/i;

/** A deck file and its size, the path relative to the deck folder and `/`-separated. */
export interface DeckFileSize {
  path: string;
  bytes: number;
}

/** Whether a deck-relative path is a rendered image, by its extension. */
export function isRenderedImage(path: string): boolean {
  return RENDERED_IMAGE.test(path);
}

/** Whether any part of a deck-relative path is hidden (starts with a dot): `.folio/`, `.shots/`, `slides/.archive/`. */
export function isHiddenPath(path: string): boolean {
  return path.split("/").some((part) => part.startsWith("."));
}

/**
 * Whether a deck file is raw data: larger than the limit, not a rendered
 * image, in no hidden folder, and not an earlier `.folio.zip` export.
 *
 * @param path - relative to the deck folder, `/`-separated.
 * @param bytes - the file's size.
 * @returns true for a file that belongs outside the deck.
 */
export function isRawDataFile(path: string, bytes: number): boolean {
  return bytes > RAW_DATA_LIMIT_BYTES && !isRenderedImage(path) && !isHiddenPath(path) && !path.endsWith(".folio.zip");
}

/**
 * A size for people: bytes, KB, MB or GB on the 1024 base, one decimal.
 *
 * @returns e.g. `5.0 MB`, `2.9 GB`, `512 B`.
 */
export function formatBytes(bytes: number): string {
  const units = ["KB", "MB", "GB", "TB"];
  if (bytes < 1024) return `${bytes} B`;
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(1)} ${units[unit]}`;
}

/**
 * The raw-data files among a deck's files, sorted by path.
 *
 * @param files - every file of the deck folder with its size.
 */
export function rawDataFiles(files: DeckFileSize[]): DeckFileSize[] {
  return files.filter((f) => isRawDataFile(f.path, f.bytes)).sort((a, b) => a.path.localeCompare(b.path));
}

/**
 * FOLIO-DAT-001 for every raw-data file of a deck: a deck-level warning
 * (no slide), its fingerprint subject the file's path.
 *
 * @param deck - the deck's token.
 * @param files - every file of the deck folder with its size.
 * @param at - the time seen, ISO.
 * @returns one warning per raw-data file, in state `new`.
 */
export function rawDataWarnings(deck: string, files: DeckFileSize[], at: string): FolioWarning[] {
  const limit = formatBytes(RAW_DATA_LIMIT_BYTES);
  return rawDataFiles(files).map((f) => makeWarning("FOLIO-DAT-001", { deck, slide: "" }, { path: f.path, size: formatBytes(f.bytes), limit }, { subject: f.path, at }));
}
