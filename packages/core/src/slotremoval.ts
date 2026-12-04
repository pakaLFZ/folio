/**
 * Removing a slot of the layout from one slide, and putting it back, as one
 * slide patch: `overrides.slots.<name>.hidden` in the slide's overrides, and
 * the slot's content dropped from the slide's props. Validation of the result
 * is the write check's (`slideWriteRefusal`).
 */
import { clearOverride, overridesPatch, setOverride } from "./overridepaths.js";
import { removedSlots } from "./overrides.js";
import type { Pack } from "./pack.js";
import { pointerToken, type PatchOp } from "./patch.js";
import { slideRoot, type SlideSpec } from "./schema.js";

export type SlotRemovalEdit = { ok: true; name: string; ops: PatchOp[] } | { ok: false; reason: string };

/**
 * The patch that removes a slot of the slide's layout from the slide.
 *
 * @param spec - the slide as stored.
 * @param pack - the deck's pack.
 * @param name - a slot of the layout.
 * @returns the patch (the hidden flag and the content removal in one write),
 *   or why it cannot be done: no layout, not a slot of it, or already removed.
 */
export function slotRemove(spec: SlideSpec, pack: Pack, name: string): SlotRemovalEdit {
  const root = slideRoot(spec);
  const base = root && pack.layouts[root.layout];
  if (!root || !base) return { ok: false, reason: "the slide has no layout of its pack" };
  if (!base.slots[name]) return { ok: false, reason: `"${name}" is not a slot of layout ${root.layout} (slots: ${Object.keys(base.slots).join(", ")}); an added slot is deleted with folio override <deck>/<slide> --clear slots.${name}` };
  if (removedSlots(pack, root.layout, root.props).includes(name)) return { ok: false, reason: `${name} is already removed from this slide; folio slot restore <deck>/<slide> ${name} puts it back` };
  const ops = overridesPatch(spec, setOverride(root.props.overrides, `slots.${name}.hidden`, true));
  if (name in root.props) ops.push({ op: "remove", path: `/elements/${pointerToken(spec.root)}/props/${pointerToken(name)}` });
  return { ok: true, name, ops };
}

/**
 * The patch that puts a removed slot of the layout back on the slide.
 *
 * @returns the patch (the hidden flag cleared; the slot's other overrides stay), or why the slot is not removed.
 */
export function slotRestore(spec: SlideSpec, pack: Pack, name: string): SlotRemovalEdit {
  const root = slideRoot(spec);
  if (!root || !pack.layouts[root.layout]) return { ok: false, reason: "the slide has no layout of its pack" };
  const removed = removedSlots(pack, root.layout, root.props);
  if (!removed.includes(name)) return { ok: false, reason: `${name} is not removed from this slide (removed: ${removed.join(", ") || "none"})` };
  return { ok: true, name, ops: overridesPatch(spec, clearOverride(root.props.overrides, `slots.${name}.hidden`)) };
}
