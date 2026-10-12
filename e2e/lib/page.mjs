/** Waits on what a page shows, in place of fixed sleeps. */

/** Resolve once no CSS transition or animation is running and two frames have painted. */
export async function settle(page) {
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"), null, { polling: "raf", timeout: 5000 });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

/** Resolve once the body's text includes a string; false after the timeout. */
export const shows = (page, text, timeout = 5000) => page.waitForFunction((s) => document.body.innerText.includes(s), text, { timeout }).then(() => true, () => false);
