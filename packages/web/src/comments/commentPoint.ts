/** The point a comment is about, when it was started at one and no box or sketch says more. */
import { pointedAt, type Box, type Mark } from "@folio/core";

export function pointOnly(c: { region: Box | null; point?: [number, number]; marks: Mark[] }, canvas: { w: number; h: number }): [number, number] | undefined {
  if (!c.point || c.marks.length) return undefined;
  const at = c.region && pointedAt({ region: c.region, point: c.point }, canvas);
  return !c.region || (at && !at[2] && !at[3]) ? c.point : undefined;
}
