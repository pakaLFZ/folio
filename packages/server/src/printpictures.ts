/**
 * Shrink a print page's raster pictures to three times their printed size
 * before Chromium prints it, so a PDF carries the pixels a slide can show and
 * not each figure's full-resolution original (spec/slides/export-speed.md).
 * The resize runs inside the page, in Web Workers, with the browser's
 * high-quality filter; nothing is written to disk.
 */
import { pictureTarget } from "@folio/core";

type Page = import("playwright").Page;

/** Pixels per CSS pixel kept: 288 per inch of the printed page, the PowerPoint export's capture scale. */
export const PRINT_PICTURE_SCALE = 3;

/** JPEG quality for a resized JPEG; PNG and WebP become lossless PNG. */
const JPEG_QUALITY = 0.95;

/**
 * The worker: fetch a picture, skip anything that is not PNG, JPEG or WebP
 * (an SVG stays vector), resize it and encode it again.
 */
const WORKER_SOURCE = `onmessage = async (event) => {
  const { id, src, w, h } = event.data;
  try {
    const blob = await (await fetch(src)).blob();
    if (!/^image\\/(png|jpeg|webp)$/.test(blob.type)) return postMessage({ id, blob: null });
    const bitmap = await createImageBitmap(blob, { resizeWidth: w, resizeHeight: h, resizeQuality: "high" });
    const canvas = new OffscreenCanvas(w, h);
    canvas.getContext("2d").drawImage(bitmap, 0, 0);
    bitmap.close();
    const type = blob.type === "image/jpeg" ? "image/jpeg" : "image/png";
    postMessage({ id, blob: await canvas.convertToBlob({ type, quality: ${JPEG_QUALITY} }) });
  } catch (error) {
    postMessage({ id, blob: null, error: String(error) });
  }
};`;

/**
 * The page-side routine, as source text so no bundler helper leaks into it:
 * group the page's loaded http(s) pictures by source and target size, resize
 * each group once across a few workers, then point every picture of the group
 * at the copy and wait for it to decode.
 */
const PAGE_SOURCE = `async ({ scale, worker }) => {
  const target = (${pictureTarget.toString()});
  const jobs = new Map();
  for (const img of document.querySelectorAll("img")) {
    if (!img.complete || !img.naturalWidth || !/^https?:/.test(img.currentSrc)) continue;
    const rect = img.getBoundingClientRect();
    const size = target({ w: img.naturalWidth, h: img.naturalHeight }, { w: rect.width, h: rect.height }, getComputedStyle(img).objectFit, scale);
    if (!size) continue;
    const key = img.currentSrc + " " + size.w + "x" + size.h;
    if (!jobs.has(key)) jobs.set(key, { src: img.currentSrc, w: size.w, h: size.h, imgs: [] });
    jobs.get(key).imgs.push(img);
  }
  const url = URL.createObjectURL(new Blob([worker], { type: "text/javascript" }));
  const pool = Array.from({ length: Math.max(1, Math.min(8, navigator.hardwareConcurrency || 4, jobs.size)) }, () => new Worker(url));
  const queue = [...jobs.values()];
  let shrunk = 0;
  await Promise.all(pool.map(async (w) => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const id = Math.random();
      const reply = await new Promise((resolve) => {
        w.onmessage = (event) => event.data.id === id && resolve(event.data);
        w.postMessage({ id, src: job.src, w: job.w, h: job.h });
      });
      if (!reply.blob) continue;
      const copy = URL.createObjectURL(reply.blob);
      for (const img of job.imgs) {
        img.removeAttribute("srcset");
        img.src = copy;
        await img.decode().catch(() => {});
        shrunk += 1;
      }
    }
  }));
  for (const w of pool) w.terminate();
  URL.revokeObjectURL(url);
  return shrunk;
}`;

/**
 * Resize every oversized raster picture on an open print page.
 *
 * @param page - a print page whose pictures have loaded (`openPrintPage`).
 * @param scale - pixels kept per CSS pixel; `PRINT_PICTURE_SCALE` by default.
 * @returns how many pictures now show a smaller copy.
 */
export async function shrinkPrintPictures(page: Page, scale = PRINT_PICTURE_SCALE): Promise<number> {
  return page.evaluate(`(${PAGE_SOURCE})(${JSON.stringify({ scale, worker: WORKER_SOURCE })})`) as Promise<number>;
}
