/**
 * The landing header's New project button and its popover: a one-line name,
 * then Create, which makes the project folder on the server and the empty
 * project appears in the list at once. A refusal is shown in the popover and
 * nothing is made.
 */
import { FolderPlus } from "lucide-react";
import { Popover } from "radix-ui";
import { useState, type FormEvent } from "react";
import { call } from "../api";
import { Button } from "../ui/button";
import { Input } from "../ui/field";

/** The button and its form. */
export function NewProject({ onCreated }: { onCreated: () => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const onOpen = (next: boolean) => (setOpen(next), setRefused(null));
  const create = (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setRefused(null);
    call<{ name: string }>("api/projects", { method: "POST", json: { name } }).then(
      () => (setOpen(false), setName(""), onCreated()),
      (error: Error) => (setRefused(error.message), setBusy(false)),
    );
  };
  return (
    <Popover.Root open={open} onOpenChange={onOpen}>
      <Popover.Trigger asChild>
        <Button variant="outline" size="sm"><FolderPlus />New project</Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={6} aria-label="New project" className="glass z-[30] w-72 rounded-menu p-3 outline-none">
          <form onSubmit={create} className="flex flex-col gap-3">
            <label className="flex flex-col gap-1.5 text-[12px] text-ink-muted">
              Name
              <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Research" aria-invalid={refused ? true : undefined} />
            </label>
            {refused ? <p role="alert" className="text-[12px] leading-snug text-danger">{refused}</p> : null}
            <div className="flex justify-end gap-1.5">
              <Popover.Close asChild><Button type="button" variant="ghost" size="sm">Cancel</Button></Popover.Close>
              <Button type="submit" variant="solid" size="sm" disabled={busy || !name.trim()}>Create</Button>
            </div>
          </form>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
