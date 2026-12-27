/**
 * Single-letter keys for the sketch toolbar's tools, live only in Edit and
 * only while focus is outside a text slot, an input or a menu, so typing a
 * letter into the slide never switches a tool. While a tool that comments is
 * on, letters are words for the comment (`cursorBar.ts`), so no other tool is
 * chosen by its key; Space puts the tool down. Esc with no draft open goes
 * back to the Cursor tool; with a draft open, Esc belongs to the bubble,
 * whose discard returns to Cursor too.
 */
import { useEffect, useRef } from "react";
import type { Tool } from "./useComments";

/** Each tool's key, as its tooltip names it. */
export const TOOL_KEYS: Record<Tool, string> = { cursor: "V", region: "R", pen: "P", rect: "B", arrow: "A", eraser: "E" };

/** The tools that begin a comment. */
export const WRITES = new Set<Tool>(["region", "pen", "rect", "arrow"]);

const BY_KEY = Object.fromEntries(Object.entries(TOOL_KEYS).map(([tool, key]) => [key.toLowerCase(), tool as Tool]));

/** Whether a key press belongs to text entry or an open menu. */
function typingIn(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(target.tagName) || !!target.closest('[role="menu"],[role="dialog"]');
}

/** The tool a key press asks for, if any. */
function toolOf(e: KeyboardEvent, drafting: boolean, now: Tool): Tool | null {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || typingIn(e.target)) return null;
  if (e.key === "Escape") return drafting ? null : "cursor";
  if (now !== "cursor" && e.key === " ") return "cursor";
  if (WRITES.has(now)) return null;
  return BY_KEY[e.key.toLowerCase()] ?? null;
}

/**
 * Bind the tool keys.
 *
 * @param enabled - false outside Edit.
 * @param drafting - whether a draft is open on this slide.
 * @param now - the tool in use.
 * @param setTool - chooses a tool.
 */
export function useToolKeys(enabled: boolean, drafting: boolean, now: Tool, setTool: (t: Tool) => void): void {
  const latest = useRef({ drafting, now, setTool });
  latest.current = { drafting, now, setTool };
  useEffect(() => {
    if (!enabled) return;
    const on = (e: KeyboardEvent) => {
      const tool = toolOf(e, latest.current.drafting, latest.current.now);
      if (!tool) return;
      if (e.key !== "Escape") e.preventDefault();
      latest.current.setTool(tool);
    };
    addEventListener("keydown", on);
    return () => removeEventListener("keydown", on);
  }, [enabled]);
}
