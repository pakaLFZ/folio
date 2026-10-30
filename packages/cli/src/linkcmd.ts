/**
 * `folio link <deck>/<slide> <slot> --to sNNN|URL [--clear] [--json]`:
 * read, set or clear a slot's whole-slot link. The link is stored as the
 * slot's override `slots.<name>.link`, the same validated, revision-checked
 * write `folio override` uses, so a running server sees it live.
 */
import { parseArgs } from "node:util";
import { editOverrides, normalizeLinkTarget, overridesPatch, overrideWriteProblem, parseLinkTarget, resolveOverrides, slideRoot } from "@folio/core";
import { recordDeckWrite } from "@folio/server";
import { openDeck, splitSlideRef } from "./deckcmds.js";

const USAGE = "usage: folio link <deck>/<slide> <slot> [--to sNNN|URL] [--clear] [--rev REV] [--worker NAME] [--json]";

/** `folio link <deck>/<slide> <slot> ...` */
export async function linkCommand(args: string[]): Promise<number> {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { to: { type: "string" }, clear: { type: "boolean" }, rev: { type: "string" }, worker: { type: "string" }, json: { type: "boolean" } } });
  if (positionals.length < 2) throw new Error(USAGE);
  const { deck, slide } = splitSlideRef(positionals[0]!);
  const slot = positionals[1]!;
  const { workspace, store } = openDeck(deck);
  const record = store.readSlide(slide);
  const pack = workspace.packOf(store)?.pack;
  const root = record?.spec ? slideRoot(record.spec) : null;
  if (!record?.spec || !root || !pack) throw new Error(`no valid slide ${slide} in ${deck}`);
  const layout = resolveOverrides(pack, root.layout, root.props.overrides).layout ?? pack.layouts[root.layout];
  if (!layout) throw new Error(`layout ${root.layout} is not in pack ${store.deck.template}`);
  if (!layout.slots[slot]) throw new Error(`"${slot}" is not a slot of layout ${root.layout} (slots: ${Object.keys(layout.slots).join(", ") || "none"}); folio layouts ${deck} shows every slot`);
  const worker = values.worker ?? "cli";
  const target = values.to !== undefined ? normalizeLinkTarget(values.to) : null;
  if (values.to !== undefined && !target) {
    throw new Error(`--to "${values.to}" is not a link target: write a slide id like s012 (or #s012), or a URL like https://... (${USAGE})`);
  }
  const current = typeof layout.slots[slot]!.link === "string" ? layout.slots[slot]!.link : null;
  if (values.to === undefined && !values.clear) {
    if (values.json) process.stdout.write(`${JSON.stringify({ id: slide, slot, link: current, target: current ? parseLinkTarget(current) : null })}\n`);
    else if (current) process.stdout.write(`${slot} links to ${current}\n`);
    else process.stdout.write(`${slot} has no link; set one with folio link ${deck}/${slide} ${slot} --to sNNN|URL\n`);
    return 0;
  }
  const link = values.clear ? null : target;
  const next = values.clear ? editOverrides(root.props.overrides, { clear: [`slots.${slot}.link`] }) : editOverrides(root.props.overrides, { set: { [`slots.${slot}.link`]: link } });
  const spec = record.spec;
  const result = await recordDeckWrite(store, worker, ["link"], () => store.patchSlide(slide, overridesPatch(spec, next), values.rev ?? record.rev, worker, (before, after) => overrideWriteProblem(pack, before, after)));
  if (!result.ok) {
    process.stderr.write(`${result.status} ${result.reason}${result.current ? ` (current rev ${result.current.rev})` : ""}\n`);
    return result.status === 409 ? 3 : 2;
  }
  if (values.json) process.stdout.write(`${JSON.stringify({ id: slide, rev: result.rev, slot, link })}\n`);
  else process.stdout.write(values.clear ? `${slide} rev ${result.rev}, ${slot} link removed\n` : `${slide} rev ${result.rev}, ${slot} links to ${link}\n`);
  return 0;
}
