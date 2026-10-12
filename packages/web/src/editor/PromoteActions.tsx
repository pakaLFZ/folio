/**
 * The two ways a slide's overrides become a template, under its overrides list:
 * "Save as new template..." asks for a layout name and adds that layout to the
 * deck's pack; "Apply to template..." says how many slides the layout's change
 * reaches and waits for a confirm. Both clear the slide's overrides, so it
 * looks as it did.
 */
import { Popover } from "radix-ui";
import { useState, type ReactNode } from "react";
import { api, ApiError } from "../api";
import { Button } from "../ui/button";
import { Input } from "../ui/field";
import type { DeckState, DeckStore } from "./deckState";

const reasonOf = (error: unknown) => (error instanceof ApiError ? String(error.problem.detail ?? error.message) : (error as Error).message);

/** A text button that opens a small popover in the chrome's glass. */
function Action({ label, open, onOpen, children }: { label: string; open: boolean; onOpen: (open: boolean) => void; children: ReactNode }) {
  return (
    <Popover.Root open={open} onOpenChange={onOpen}>
      <Popover.Trigger asChild>
        <Button variant="ghost" size="sm" className="-ml-1.5">{label}</Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={6} aria-label={label.replace("...", "")} className="glass z-[30] w-64 space-y-2 rounded-menu p-2.5 text-[12px] outline-none">
          {children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Name the new layout, then save. */
function SaveAsNew({ store, state, id }: { store: DeckStore; state: DeckState; id: string }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    try {
      const done = await api.promote(state.token, id, { as: name.trim() });
      setOpen(false);
      await store.refreshPack();
      store.notify(`Layout ${done.layout} added to the template; this slide now uses it.`);
    } catch (e) {
      setError(reasonOf(e));
    }
  };
  return (
    <Action label="Save as new template..." open={open} onOpen={(o) => (setOpen(o), setError(null))}>
      <form className="space-y-2" onSubmit={(e) => (e.preventDefault(), void save())}>
        <label className="section-title block" htmlFor="promote-name">New layout name</label>
        <Input id="promote-name" data-promote-name value={name} placeholder="note-figure-wide" aria-invalid={!!error} onChange={(e) => (setName(e.target.value), setError(null))} />
        {error ? <p role="alert" className="text-danger">{error}</p> : null}
        <Button type="submit" variant="solid" size="sm" disabled={!name.trim()}>Save layout</Button>
      </form>
    </Action>
  );
}

/** Say how many slides change, then apply. */
function ApplyToTemplate({ store, state, id }: { store: DeckStore; state: DeckState; id: string }) {
  const [open, setOpen] = useState(false);
  const [users, setUsers] = useState<{ layout: string; slides: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const opened = (o: boolean) => {
    setOpen(o);
    setError(null);
    if (o) api.overrides(state.token, id).then((r) => setUsers({ layout: r.layout, slides: r.layoutSlides.length }), (e) => setError(reasonOf(e)));
  };
  const apply = async () => {
    try {
      const done = await api.promote(state.token, id, { intoLayout: true, allSlides: true });
      setOpen(false);
      await store.refreshPack();
      store.notify(`Layout ${done.layout} updated; ${done.slidesChanged} slide${done.slidesChanged === 1 ? "" : "s"} use it.`);
    } catch (e) {
      setError(reasonOf(e));
    }
  };
  return (
    <Action label="Apply to template..." open={open} onOpen={opened}>
      <p data-apply-count={users?.slides}>
        {users ? <>Layout <span className="num">{users.layout}</span> changes on <span className="num">{users.slides}</span> slide{users.slides === 1 ? "" : "s"} in this workspace.</> : "Counting the slides that use this layout."}
      </p>
      {error ? <p role="alert" className="text-danger">{error}</p> : null}
      <div className="flex gap-1.5">
        <Button variant="outline" size="sm" onClick={() => setOpen(false)}>Cancel</Button>
        <Button variant="solid" size="sm" disabled={!users} onClick={() => void apply()}>Apply to {users?.slides ?? ""} slide{users?.slides === 1 ? "" : "s"}</Button>
      </div>
    </Action>
  );
}

/** Both actions, side by side under the list. */
export function PromoteActions(props: { store: DeckStore; state: DeckState; id: string }) {
  return (
    <div className="flex flex-wrap gap-x-3">
      <SaveAsNew {...props} />
      <ApplyToTemplate {...props} />
    </div>
  );
}
