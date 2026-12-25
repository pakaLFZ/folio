/** The rail's slots measured on the screen, and its scrolling while something is held near its ends. */
const EDGE = 56;
const MAX_SCROLL_STEP = 14;

/** The rail's slot grid: the first slot's top and the distance between slots, in list coordinates. */
export function slotGrid(list: HTMLElement): { top: number; pitch: number; height: number } {
  const [a, b] = list.querySelectorAll<HTMLElement>("[data-rail-slide]");
  if (!a) return { top: 0, pitch: 1, height: 1 };
  return { top: a.offsetTop, pitch: b ? b.offsetTop - a.offsetTop : a.offsetHeight, height: a.offsetHeight };
}

/** The slot at a height of the window. */
export function slotAt(list: HTMLElement, y: number): number {
  const { top, pitch, height } = slotGrid(list);
  return Math.floor((y - list.getBoundingClientRect().top + list.scrollTop - top + (pitch - height) / 2) / pitch);
}

/** Scroll the list a step when a height of the window is near its top or bottom edge; faster the nearer. */
export function autoScroll(list: HTMLElement, y: number): void {
  const box = list.getBoundingClientRect();
  const into = y < box.top + EDGE ? -(box.top + EDGE - y) : y > box.bottom - EDGE ? y - (box.bottom - EDGE) : 0;
  if (into) list.scrollTop += Math.sign(into) * Math.ceil((Math.min(Math.abs(into), EDGE) / EDGE) * MAX_SCROLL_STEP);
}
