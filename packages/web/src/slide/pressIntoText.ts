/**
 * The first press into a text whose editing markup differs from what it shows
 * (a drawn formula becomes its source, which is longer): the markup is swapped
 * when the button is let go, not when it goes down, so what is selected is
 * what was under the pointer, and the caret and the drag are the browser's own.
 */
import { editedOffsets, restore } from "./markupDom";

/** How soon after a swap a second press still belongs to the first one, in ms. */
const DOUBLE_MS = 600;
const swapped = new WeakMap<HTMLElement, number>();

/** Select the word the caret stands in: the second press of a double click would count from where the text has moved to. */
function selectWord(): void {
  const sel = getSelection();
  const node = sel?.anchorNode;
  if (!sel || !(node instanceof Text)) return;
  const before = /\S*$/.exec(node.data.slice(0, sel.anchorOffset))![0].length;
  const after = /^\S*/.exec(node.data.slice(sel.anchorOffset))![0].length;
  sel.setBaseAndExtent(node, sel.anchorOffset - before, node, sel.anchorOffset + after);
}

/**
 * Follow a press into a text.
 *
 * @param root - the editable element.
 * @param e - the mousedown.
 * @param differs - whether the editing markup is another than the one shown.
 * @param swap - puts the editing markup in; called once the button is up, when the text still has the focus.
 * @returns whether the swap waits for the button.
 */
export function pressIntoText(root: HTMLElement, e: MouseEvent, differs: () => boolean, swap: () => void): boolean {
  if (e.button !== 0) return false;
  if (e.detail === 2 && Date.now() - (swapped.get(root) ?? 0) < DOUBLE_MS) return (e.preventDefault(), selectWord(), false);
  if (!differs()) return false;
  addEventListener("mouseup", () => {
    const offsets = document.activeElement === root ? editedOffsets(root) : null;
    swap();
    swapped.set(root, Date.now());
    if (offsets) restore(root, ...offsets);
  }, { once: true });
  return true;
}
