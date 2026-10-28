/**
 * Refusals: one message per failure, naming the missing thing and the command
 * that fixes it. Pure functions — they take the facts and return the text, so
 * they are testable without a workspace, and never a stack trace.
 */

/** No deck was found at the reference; name where decks live and how to make one. */
export function missingDeck(ref: string, decksDir: string): string {
  return `no deck at ${ref}; decks live under ${decksDir}; make one with: folio init-deck <dir> --template PACK@VERSION, or list decks with the list_decks tool`;
}

/** The deck's pack is not installed; name the folder, what is installed, and the fix. */
export function missingPack(template: string, templatesDir: string, installed: string[]): string {
  return `pack ${template} is not installed in ${templatesDir}; installed: ${installed.join(", ") || "none"}; import it with: folio pack import <file>.zip --name <pack>, or use a built-in pack`;
}

/** The layout is not in the deck's pack; name it and the layouts there are. */
export function missingLayout(layout: string, pack: string, layouts: string[]): string {
  return `layout ${layout} is not in pack ${pack}; layouts: ${layouts.join(", ") || "none"} (folio layouts <deck> shows their slots)`;
}

/** A slide id names no slide of the deck; list what is there. */
export function missingSlide(deck: string, id: string, ids: string[]): string {
  return `slide ${id} does not exist in ${deck}; its slides: ${ids.join(", ") || "none"} (folio slide list ${deck})`;
}

/** A comment id names no comment in any deck of the workspace. */
export function missingComment(cid: string, root: string): string {
  return `no comment ${cid} in any deck of ${root}; list open comments with the list_comments tool`;
}

/** Chromium is not available for check/shot; name the install command. */
export function missingChromium(): string {
  return `Playwright is not installed, so check and shot cannot render; run: pnpm add -w playwright@1.62.1 && pnpm exec playwright install chromium`;
}

/** A pack import has no workspace to install into; name the `into` argument and the fix. */
export function missingPackWorkspace(): string {
  return `no folio workspace here and no into given; a pack import installs into a workspace, so name it with the into argument (or run folio init-deck <dir> first)`;
}
