/**
 * Raw data in a deck folder (spec/slides/secondary-data.md): the sizes of the
 * deck's files, walked without reading any, and FOLIO-DAT-001 diffed against
 * the last `folio check` run kept in `.folio/data-warnings.json`. The rule
 * itself is `@folio/core`'s `secondarydata.ts`.
 */
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { diffWarnings, rawDataWarnings, type DeckFileSize, type FolioWarning } from "@folio/core";
import type { DeckStore } from "./deckstore.js";
import { atomicWrite, formatJson, readJson } from "./fsutil.js";

/** Where the last run of the deck's data warnings is kept, under its hidden state folder. */
const LAST_RUN_FILE = "data-warnings.json";

/**
 * Every file of a folder with its size, never descending into a hidden
 * folder (`.folio/`, `.shots/`, `.git/`, `slides/.archive/`) and never
 * reading a file. Hidden files are listed; the rule leaves them out.
 *
 * @param dir - the deck folder.
 * @returns paths relative to it, `/`-separated, with their sizes.
 */
export function deckFileSizes(dir: string): DeckFileSize[] {
  const out: DeckFileSize[] = [];
  const walk = (folder: string, prefix: string): void => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const path = `${prefix}${entry.name}`;
      if (entry.isDirectory()) {
        if (!entry.name.startsWith(".")) walk(join(folder, entry.name), `${path}/`);
      } else {
        const stat = statSync(join(folder, entry.name), { throwIfNoEntry: false });
        if (stat?.isFile()) out.push({ path, bytes: stat.size });
      }
    }
  };
  walk(dir, "");
  return out;
}

/**
 * The deck's FOLIO-DAT-001 warnings, diffed against the last run (so a file
 * already reported is `unchanged`) and stored as the new last run.
 *
 * @param store - the deck.
 * @returns the run, including `absent` warnings for files no longer raw.
 */
export function deckDataWarnings(store: DeckStore): FolioWarning[] {
  const at = new Date().toISOString();
  const file = join(store.stateDir, LAST_RUN_FILE);
  const previous = readJson<FolioWarning[]>(file, []);
  const run = diffWarnings(previous, rawDataWarnings(store.token, deckFileSizes(store.dir), at), at);
  const kept = run.filter((w) => w.state !== "absent");
  if (kept.length || previous.length) atomicWrite(file, formatJson(kept));
  return run;
}
