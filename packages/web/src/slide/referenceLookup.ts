/**
 * A paper's reference in slide text (spec/slides/references.md): a DOI pasted while typing goes in as its address at once, and becomes the reference, linked to that address, when the server has looked it up.
 */
import { doiAddress, doiIn } from "@folio/core";
import { call } from "../api";
import { markupToHtml } from "./markupDom";

export interface Reference {
  doi: string;
  text: string;
  markup: string;
}

export const lookUpReference = (doi: string) => call<Reference>(`api/reference?paper=${encodeURIComponent(doi)}`);

/** A zero-width space after the link gives the caret a place outside it, so the next letters typed are not part of the link; saving drops it (markupDom.ts). */
const OUTSIDE = "\u200b";

/** The text node of `root` holding `words`, and where they begin. */
function find(root: HTMLElement, words: string): { node: Text; from: number } | null {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    const from = node.data.lastIndexOf(words);
    if (from >= 0 && !node.parentElement?.closest("[data-link-target]")) return { node, from };
  }
  return null;
}

/** How many characters lie between the caret and the end of the text. */
function charactersAfterCaret(root: HTMLElement): number {
  const selection = getSelection();
  if (!selection?.focusNode || !root.contains(selection.focusNode)) return 0;
  const range = document.createRange();
  range.selectNodeContents(root);
  range.setStart(selection.focusNode, selection.focusOffset);
  return range.toString().length;
}

function caretBefore(root: HTMLElement, characters: number): void {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);
  let left = characters;
  for (const node of nodes.reverse()) {
    if (left <= node.length) return void getSelection()?.collapse(node, node.length - left);
    left -= node.length;
  }
}

/**
 * Take a paste that is one paper's DOI.
 *
 * @param saved - called with the address and the reference when the text was left before the answer came: the change to make in what was saved.
 * @returns false when the pasted text is anything but a DOI, which is then the caller's to paste.
 */
export function pasteDoi(root: HTMLElement, pasted: string, palette: Record<string, string>, saved: (address: string, markup: string) => void): boolean {
  const doi = doiIn(pasted);
  if (!doi) return false;
  const address = doiAddress(doi);
  document.execCommand("insertText", false, address);
  void lookUpReference(doi).then(
    ({ markup }) => {
      if (document.activeElement !== root) return saved(address, markup);
      const at = find(root, address);
      if (!at) return;
      const after = charactersAfterCaret(root);
      const range = document.createRange();
      range.setStart(at.node, at.from);
      range.setEnd(at.node, at.from + address.length);
      getSelection()?.removeAllRanges();
      getSelection()?.addRange(range);
      document.execCommand("insertHTML", false, `${markupToHtml(markup, palette, undefined, "edit")}${OUTSIDE}`);
      caretBefore(root, after);
    },
    () => undefined,
  );
  return true;
}
