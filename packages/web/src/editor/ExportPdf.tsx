/**
 * The export button in the panel header: prints the deck to a PDF beside its
 * folder on the server (`<name>.pdf`, or the first free `<name>-<n>.pdf`) and
 * reports progress and the result in the notice at the foot of the window.
 */
import { FileDown } from "lucide-react";
import { useState } from "react";
import { api } from "../api";
import { Tip } from "../ui/tooltip";
import type { DeckStore } from "./deckState";
import { savedText } from "./exportText";

const SAVED_MS = 4000;

/** The Export PDF button, disabled while its export runs. */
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
    <Tip label="Export PDF">
      <button type="button" onClick={run} disabled={busy} aria-busy={busy} aria-label="Export PDF" className="corner-fill flex size-[var(--corner-btn)] shrink-0 items-center justify-center rounded-control text-ink hover:bg-whisper disabled:pointer-events-none disabled:opacity-40 [&_svg]:size-4">
        <FileDown />
      </button>
    </Tip>
  );
}
