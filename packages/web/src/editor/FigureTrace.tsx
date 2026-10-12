/**
 * What made the selected figure or table, in the Slide tab: a quiet "Made by
 * <hook> v<version>" line, the inputs behind a disclosure, and a button that
 * copies the command which makes it again. A table read from a file, or an
 * image a script saved with `save_traced`, names the file and, when it says
 * so, the script that wrote it. A plain image
 * reads "Untraced: a plain image", a typed table "Untraced: inline table".
 */
import { useEffect, useState } from "react";
import { Check, ChevronRight, Copy } from "lucide-react";
import type { TraceRecord } from "@folio/core";
import { call } from "../api";
import { subscribe } from "../stream/client";
import { Button } from "../ui/button";
import { Tip } from "../ui/tooltip";

interface TableFile {
  path: string;
  matches: boolean | null;
  source: { script: string; at?: string } | null;
  problem: string | null;
}

interface SlotTrace {
  state: "traced" | "file" | "untraced" | "none";
  phase: string | null;
  path?: string;
  trace: TraceRecord | null;
  command: string | null;
  file?: TableFile;
}

/** The quiet lines about a table's file: its name, whether it changed since drawn, and its source script. */
function FileLines({ file }: { file: TableFile }) {
  const state = file.problem ?? (file.matches === false ? "changed since drawn" : null);
  return (
    <div data-trace-file={file.path} className="space-y-0.5 text-[12px] text-ink-faint">
      <p className="truncate" title={file.path}>
        From <span className="num">{file.path}</span>
        {state ? <span className="text-ink-muted">, {state}</span> : null}
      </p>
      <p data-trace-source className="truncate" title={file.source?.script}>
        {file.source ? <>Written by <span className="num">{file.source.script}</span></> : "No source recorded in the file"}
      </p>
    </div>
  );
}

/** The slot's trace, fetched again whenever its hook state moves. */
function useSlotTrace(token: string, slide: string, slot: string): SlotTrace | null {
  const [trace, setTrace] = useState<SlotTrace | null>(null);
  useEffect(() => {
    const load = () => void call<SlotTrace>(`${token}/trace/${slide}/${encodeURIComponent(slot)}`).then(setTrace, () => setTrace(null));
    load();
    return subscribe([token], (m) => {
      const d = m.data as { slide?: string; slot?: string } | undefined;
      if ((m.type === "hook" && d?.slide === slide && d.slot === slot) || (m.type === "slide" && (d as { id?: string })?.id === slide) || (m.type === "file" && /\.(table|trace)\.json$/.test(String((d as { path?: string })?.path)))) load();
    });
  }, [token, slide, slot]);
  return trace;
}

/** Copy text, falling back to a selected textarea where the clipboard API is missing. */
async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = Object.assign(document.createElement("textarea"), { value: text });
    document.body.append(area);
    area.select();
    document.execCommand("copy");
    area.remove();
  }
}

/**
 * The provenance of one figure slot.
 *
 * @param props.token - the deck token.
 * @param props.slide - the slide id.
 * @param props.slot - the figure slot.
 */
export function FigureTrace({ token, slide, slot }: { token: string; slide: string; slot: string }) {
  const t = useSlotTrace(token, slide, slot);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  if (!t || t.state === "none") return null;
  if (t.state === "untraced") return <p data-trace="untraced" className="text-[12px] text-ink-faint">Untraced: {t.path === "inline table" ? "inline table" : "a plain image"}</p>;
  if (t.state === "file") return <FileLines file={t.file!} />;
  const r = t.trace!;
  const copy = () => void copyText(t.command!).then(() => (setCopied(true), setTimeout(() => setCopied(false), 1500)));
  return (
    <div data-trace="traced" className="space-y-1">
      <div className="flex items-center gap-1">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-w-0 flex-1 items-center gap-1 rounded-control py-0.5 text-left text-[12px] text-ink-faint hover:text-ink-muted">
          <ChevronRight aria-hidden className="size-3.5 shrink-0 transition-transform duration-150 motion-reduce:transition-none" style={{ transform: open ? "rotate(90deg)" : undefined }} />
          <span data-made-by className="truncate">Made by {r.hook.name} v{r.hook.version}</span>
        </button>
        <Tip label={copied ? "Copied" : "Copy the command that draws it again"}>
          <Button variant="ghost" size="iconSm" aria-label="Copy regenerate command" onClick={copy}>
            {copied ? <Check aria-hidden className="size-3.5 text-ink-faint" /> : <Copy aria-hidden className="size-3.5 text-ink-faint" />}
          </Button>
        </Tip>
      </div>
      {t.file ? <FileLines file={t.file} /> : null}
      {open ? (
        <div className="space-y-1 pl-[18px]">
          <p className="num text-[11px] text-ink-muted">
            {r.box.w} x {r.box.h} pt{r.kind === "figure" ? `, ${r.dpi} dpi` : ""}, {new Date(r.at).toLocaleString()}
          </p>
          <pre data-trace-inputs className="num max-h-48 overflow-auto rounded-control bg-whisper p-2 text-[11px] leading-snug text-ink-muted">{JSON.stringify(r.inputs, null, 2)}</pre>
        </div>
      ) : null}
    </div>
  );
}
