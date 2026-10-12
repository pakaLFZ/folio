/**
 * Writing a comment or a reply: a text area that also takes files by the
 * attach button, by paste and by drop. Images show as thumbnails, other files
 * as a chip with their size.
 */
import { FileText, Paperclip, X } from "lucide-react";
import { useRef, useState, type ClipboardEvent, type DragEvent } from "react";
import { isImageAttachment, MAX_ATTACHMENT_BYTES, type Attachment } from "@folio/core";
import { Button } from "../ui/button";
import { cn } from "../ui/cn";
import type { Upload } from "./useComments";

/**
 * A human file size.
 *
 * @returns e.g. `12 KB`, `3.4 MB`.
 */
export function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/**
 * Attachments as thumbnails and chips.
 *
 * @param props.items - attachments with their URLs.
 * @param props.onRemove - shown as a remove button on each item when given.
 */
export function AttachmentList({ items, onRemove }: { items: (Pick<Attachment, "name" | "type" | "bytes"> & { url: string; key: string })[]; onRemove?: (key: string) => void }) {
  if (!items.length) return null;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {items.map((a) => (
        <li key={a.key} className="group relative">
          {isImageAttachment(a) ? (
            <a href={a.url} target="_blank" rel="noreferrer" title={`${a.name}, ${fileSize(a.bytes)}`} className="block overflow-hidden rounded-md outline outline-1 outline-line">
              <img src={a.url} alt={a.name} className="block h-16 w-auto max-w-40 object-cover" />
            </a>
          ) : (
            <a href={a.url} download={a.name} className="flex h-8 max-w-56 items-center gap-1.5 rounded-full border border-line px-3 text-[12px] hover:bg-whisper">
              <FileText className="size-3.5 shrink-0" />
              <span className="truncate">{a.name}</span>
              <span className="num shrink-0 text-[10px] text-ink-faint">{fileSize(a.bytes)}</span>
            </a>
          )}
          {onRemove ? (
            <button aria-label={`Remove ${a.name}`} onClick={() => onRemove(a.key)} className="absolute -right-1.5 -top-1.5 hidden size-5 items-center justify-center rounded-full bg-ink text-on-ink group-hover:flex [&_svg]:size-3">
              <X />
            </button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/**
 * Upload files for a message, refusing any over 25 MB.
 *
 * @returns `add(files)`, the number still uploading, and the last error.
 */
function useUploads(uploads: Upload[], onUploads: (u: Upload[]) => void, upload: (f: File) => Promise<Upload>) {
  const [busy, setBusy] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const add = async (files: File[]) => {
    setError(null);
    const fits = files.filter((f) => f.size <= MAX_ATTACHMENT_BYTES);
    if (fits.length < files.length) setError("A file may be at most 25 MB.");
    setBusy((n) => n + fits.length);
    const done: Upload[] = [];
    for (const f of fits) {
      try {
        done.push(await upload(f));
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setBusy((n) => n - 1);
      }
    }
    onUploads([...uploads, ...done]);
  };
  return { add, busy, error };
}

/**
 * The composer.
 *
 * @param props.text - the text; `onText` changes it.
 * @param props.uploads - files already uploaded for this message.
 * @param props.upload - uploads one file and returns it.
 * @param props.onUploads - replaces the upload list.
 * @param props.onSend - sends the message.
 * @param props.sendLabel - the send button's label.
 */
export function Composer({ text, onText, uploads, onUploads, upload, uploadUrl, onSend, sendLabel, placeholder, extra }: {
  text: string; onText: (t: string) => void; uploads: Upload[]; onUploads: (u: Upload[]) => void; upload: (f: File) => Promise<Upload>;
  uploadUrl: (u: Upload) => string; onSend: () => void; sendLabel: string; placeholder: string; extra?: React.ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const { add, busy, error } = useUploads(uploads, onUploads, upload);
  const onPaste = (e: ClipboardEvent) => {
    const files = [...e.clipboardData.files];
    if (files.length) (e.preventDefault(), void add(files));
  };
  const onDrop = (e: DragEvent) => (e.preventDefault(), setOver(false), void add([...e.dataTransfer.files]));
  const empty = !text.trim() && !uploads.length;
  return (
    <div className={cn("space-y-2 rounded-md border border-line bg-raised p-2", over && "outline outline-1 outline-line-strong")} onDragOver={(e) => (e.preventDefault(), setOver(true))} onDragLeave={() => setOver(false)} onDrop={onDrop}>
      {extra}
      <textarea
        value={text}
        onChange={(e) => onText(e.target.value)}
        onPaste={onPaste}
        onKeyDown={(e) => e.key === "Enter" && (e.ctrlKey || e.metaKey) && !empty && onSend()}
        placeholder={placeholder}
        rows={3}
        className="block w-full resize-y bg-transparent text-[13px] leading-snug outline-none placeholder:text-ink-faint"
      />
      <AttachmentList items={uploads.map((u) => ({ ...u, key: u.id, url: uploadUrl(u) }))} onRemove={(key) => onUploads(uploads.filter((u) => u.id !== key))} />
      {error ? <p className="text-[12px] text-danger">{error}</p> : null}
      <div className="flex items-center gap-1.5">
        <input ref={input} type="file" multiple hidden onChange={(e) => (void add([...(e.target.files ?? [])]), (e.target.value = ""))} />
        <Button size="sm" variant="ghost" onClick={() => input.current?.click()}><Paperclip />Attach</Button>
        {busy ? <span className="text-[11px] text-ink-faint">Uploading {busy}</span> : <span className="hidden text-[11px] text-ink-faint sm:inline">or paste, or drop files</span>}
        <span className="flex-1" />
        <Button size="sm" variant="solid" disabled={empty || busy > 0} onClick={onSend}>{sendLabel}</Button>
      </div>
    </div>
  );
}
