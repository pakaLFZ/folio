/**
 * The size a raster picture is embedded at when a deck is printed: no more
 * pixels than `scale` times the size it is drawn at, so a PDF does not carry
 * a figure's full-resolution original (spec/slides/export-speed.md).
 */

export interface PixelSize {
  w: number;
  h: number;
}

/**
 * The pixel size to resize a picture to before printing, or null to leave it.
 *
 * The picture is drawn into a box of `shown` CSS pixels with CSS
 * `object-fit`: `contain` and `scale-down` fit it inside, `cover` fills
 * and crops, `fill` stretches it to the box; `none` draws it at its own
 * size, so it is left alone. The drawn size times `scale` is the target,
 * never larger than the original on either side. A copy that would keep more
 * than `keep` of the pixels is not worth making.
 *
 * Runs in Node and, as source text, in the print page: it must not declare
 * inner named functions (a bundler's name helper would not exist there).
 *
 * @param natural - the picture's own pixel size.
 * @param shown - the box it is drawn in, in CSS pixels.
 * @param fit - the computed `object-fit`.
 * @param scale - pixels per CSS pixel to keep, e.g. 3.
 * @param keep - the largest share of the original's pixels a copy may keep.
 * @returns the target size, or null when the picture stays as it is.
 */
export function pictureTarget(natural: PixelSize, shown: PixelSize, fit: string, scale: number, keep = 2 / 3): PixelSize | null {
  if (!(natural.w > 0 && natural.h > 0 && shown.w > 0 && shown.h > 0 && scale > 0)) return null;
  let w: number;
  let h: number;
  if (fit === "fill") {
    w = shown.w * scale;
    h = shown.h * scale;
  } else if (fit === "contain" || fit === "cover" || fit === "scale-down") {
    const kx = shown.w / natural.w;
    const ky = shown.h / natural.h;
    let k = fit === "cover" ? Math.max(kx, ky) : Math.min(kx, ky);
    if (fit === "scale-down") k = Math.min(k, 1);
    w = natural.w * k * scale;
    h = natural.h * k * scale;
  } else {
    return null;
  }
  w = Math.min(natural.w, Math.ceil(w - 1e-6));
  h = Math.min(natural.h, Math.ceil(h - 1e-6));
  return w * h <= natural.w * natural.h * keep ? { w, h } : null;
}
