/**
 * Light copies: the slides alone of a deck that is open but has no whole copy
 * yet, so a slide edited as the link drops always has a place on this disk
 * (spec/live/outbox.md). They cannot be opened, only sent back.
 */
import { join } from "node:path";
import { rmSync } from "node:fs";
import { DeckStore } from "../deckstore.js";
import { atomicWrite, formatJson } from "../fsutil.js";
import { copyDir, hasCopy, unsentEdits, writeMarks } from "./copies.js";
import type { Host } from "./host.js";
import { pullCopy } from "./pull.js";

/** Where a device's light copies are, laid out as the whole ones. */
export const lightRoot = (root: string): string => join(root, ".light");

/** The workspace that takes an edit of a deck: its whole copy, else its light one, else null. */
export function editRoot(root: string, token: string): string | null {
  return [root, lightRoot(root)].find((r) => hasCopy(r, token)) ?? null;
}

/** Make a deck's light copy when it has no copy at all; take it away once a whole one stands in and nothing in it waits. */
export async function keepLight(host: Host, root: string, token: string): Promise<void> {
  const light = lightRoot(root);
  if (hasCopy(root, token)) {
    if (hasCopy(light, token) && !unsentEdits(light, token)) rmSync(copyDir(light, token), { recursive: true, force: true });
    return;
  }
  if (hasCopy(light, token)) return;
  const { title } = await host.manifest(token);
  atomicWrite(join(copyDir(light, token), "deck.json"), formatJson({ id: token, title, template: "light@1", order: [] }));
  writeMarks(light, token, { v: 1, at: "", order: new DeckStore(copyDir(light, token)).slideIds(), slides: {} });
  await pullCopy(host, light, token, false);
}
