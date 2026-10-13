/**
 * The export button in the panel header: downloads the deck as a PDF (the
 * server prints it but never writes it into the workspace) and reports
 * progress and the result in the notice at the foot of the window.
 */
import { Download } from "lucide-react";
import { useState } from "react";
import { api } from "../api";
import { Tip } from "../ui/tooltip";
import type { DeckStore } from "./deckState";
import { savedText } from "./exportText";

const SAVED_MS = 4000;

/** The Download PDF button, disabled while its export runs. */
export function ExportPdfButton({ store }: { store: DeckStore }) {
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    store.notify("Exporting PDF…", "busy");
    try {
      store.notify(savedText(await api.exportPdf(store.get().token)), "ok", SAVED_MS);
    } catch (error) {
      store.notify(`PDF export failed: ${(error as Error).message}`, "error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Tip label="Download PDF">
      <button type="button" onClick={run} disabled={busy} aria-busy={busy} aria-label="Download PDF" className="corner-fill flex size-[var(--corner-hit)] shrink-0 items-center justify-center rounded-chip text-ink hover:bg-whisper disabled:pointer-events-none disabled:opacity-40 [&_svg]:size-4">
        <Download />
      </button>
    </Tip>
  );
}
