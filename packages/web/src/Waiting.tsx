/**
 * The page shown in the desktop app where a deck or the inbox would be while
 * their device is away (spec/live/front.md): it says so and opens the page by
 * itself once the device answers. What to do meanwhile is the app's own strip.
 */
import { useEffect } from "react";
import { at, boot } from "./boot";
import { Button } from "./ui/button";

const ASK_MS = 1000;

/** Reload once the device answers. */
function useReturn(waiting: boolean): void {
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => {
      fetch(at("_front/state")).then((r) => r.json()).then((s: { phase?: string }) => s.phase === "connected" && location.reload(), () => {});
    }, ASK_MS);
    return () => clearInterval(timer);
  }, [waiting]);
}

/** The page. */
export function Waiting() {
  useReturn(!boot.missing);
  const name = boot.source?.name ?? "The device";
  return (
    <main className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="text-[13px] font-medium">{boot.missing ? "This page can't be opened" : `Waiting for ${name}`}</p>
      <p className="max-w-sm text-[12px] text-ink-muted">{boot.missing ?? "It opens here as soon as the device answers."}</p>
      <Button asChild variant="outline" size="sm"><a href={at("")}>All decks</a></Button>
    </main>
  );
}
