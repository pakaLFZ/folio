/**
 * The inbox at `/inbox`: every comment of every deck in one list. Views by
 * whose turn it is, filters and search, unread dots, bulk resolve, reopen and
 * assign, and the user's drafts. A row opens its slide with the region,
 * sketch and thread in place.
 */
import { Check, LayoutGrid, RotateCcw, UserRound } from "lucide-react";
import { useMemo, useState } from "react";
import type { InboxRow, InboxView } from "@folio/core";
import { call } from "../api";
import { at } from "../boot";
import { Button } from "../ui/button";
import { cn } from "../ui/cn";
import { ago, filterFromUrl, rowLink, useInbox } from "./inboxData";

const VIEWS: { value: InboxView; label: string }[] = [
  { value: "needs-me", label: "Needs me" },
  { value: "waiting", label: "Waiting on agent" },
  { value: "answered", label: "Answered" },
  { value: "resolved", label: "Resolved" },
  { value: "drafts", label: "Drafts" },
];

/** One row. */
function Row({ row, filter, selected, onSelect }: { row: InboxRow; filter: URLSearchParams; selected: boolean; onSelect: (on: boolean) => void }) {
  const thumb = row.view === "drafts" ? null : at(`${row.deck}/comments/${row.id}/shot-region.png`);
  return (
    <li className={cn("flex items-start gap-3 px-3 py-2.5 hover:bg-whisper", selected && "bg-ash")}>
      {row.view !== "drafts" ? <input type="checkbox" aria-label={`Select ${row.id}`} checked={selected} onChange={(e) => onSelect(e.target.checked)} className="mt-1 accent-black" /> : <span className="w-[13px]" />}
      <a href={rowLink(row, filter)} className="flex min-w-0 flex-1 gap-3">
        <span className="hidden h-12 w-20 shrink-0 overflow-hidden rounded-sm bg-white outline outline-1 outline-line sm:block">
          {thumb ? <img src={thumb} alt="" className="size-full object-cover" onError={(e) => ((e.target as HTMLImageElement).style.visibility = "hidden")} /> : null}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 text-[11px] text-ink-faint">
            {row.unread ? <span className="size-1.5 rounded-full bg-ink" aria-label={`${row.unread} unread`} /> : null}
            <span className="text-ink-muted">{row.deckTitle}</span>
            <span className="num">{row.slide}</span>
            {row.slots.length ? <span className="num">{row.slots.join(", ")}</span> : null}
            {row.assignee ? <span>to {row.assignee}</span> : null}
            {row.orphaned ? <span className="text-danger">orphaned: {row.orphaned}</span> : null}
          </span>
          <span className={cn("block truncate text-[13px]", row.unread ? "font-medium" : "")}>
            <span className="num text-[11px] text-ink-muted">{row.lastAuthor}</span> {row.lastMessage || "(attachment)"}
          </span>
        </span>
        <span className="num shrink-0 text-[11px] text-ink-faint">{ago(row.updatedAt)}</span>
      </a>
    </li>
  );
}

/** The page. */
export function InboxPage() {
  const [filter, setFilter] = useState(() => filterFromUrl());
  const data = useInbox(filter.toString());
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [assignee, setAssignee] = useState("");
  const decks = useMemo(() => [...new Map((data?.rows ?? []).map((r) => [r.deck, r.deckTitle])).entries()], [data]);
  const update = (k: string, v: string | null) => {
    const next = new URLSearchParams(filter);
    if (v) next.set(k, v);
    else next.delete(k);
    setFilter(next);
    setSelected(new Set());
    history.replaceState(null, "", `?${next}`);
  };
  const bulk = async (action: "resolve" | "reopen" | "assign") => {
    const items = (data?.rows ?? []).filter((r) => selected.has(r.id)).map((r) => ({ deck: r.deck, id: r.id }));
    await call("api/inbox/bulk", { method: "POST", json: { items, action, assignee: assignee || null } });
    setSelected(new Set());
  };
  const view = filter.get("view") as InboxView;
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-4xl px-3 py-6 sm:px-4">
        <header className="mb-4 flex items-center gap-2">
          <Button asChild size="icon" aria-label="Every deck"><a href={at("")}><LayoutGrid /></a></Button>
          <h1 className="text-[13px] font-medium">Inbox</h1>
          <span className="num text-[11px] text-ink-faint">{data ? `${data.unread} unread` : ""}</span>
        </header>
        <nav className="mb-3 flex flex-wrap gap-1" aria-label="Views">
          {VIEWS.map((v) => (
            <button key={v.value} onClick={() => update("view", v.value)} className={cn("flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px]", view === v.value ? "bg-ink text-white" : "border border-line hover:bg-whisper")}>
              {v.label}
              <span className={cn("num text-[11px]", view === v.value ? "text-white/70" : "text-ink-faint")}>{data?.counts[v.value] ?? ""}</span>
            </button>
          ))}
        </nav>
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          <input value={filter.get("search") ?? ""} onChange={(e) => update("search", e.target.value)} placeholder="Search messages and slots" className="h-8 min-w-0 flex-1 rounded-full border border-line bg-raised px-3 text-[12px]" />
          <select value={filter.get("deck") ?? ""} onChange={(e) => update("deck", e.target.value)} aria-label="Deck" className="h-8 rounded-full border border-line bg-raised px-3 text-[12px]">
            <option value="">Every deck</option>
            {decks.map(([token, title]) => <option key={token} value={token}>{title}</option>)}
          </select>
          <select value={filter.get("role") ?? ""} onChange={(e) => update("role", e.target.value)} aria-label="Slot role" className="h-8 rounded-full border border-line bg-raised px-3 text-[12px]">
            <option value="">Any slot</option>
            {["title", "subtitle", "body", "label", "caption", "note", "figure"].map((r) => <option key={r}>{r}</option>)}
          </select>
          <input value={filter.get("author") ?? ""} onChange={(e) => update("author", e.target.value)} placeholder="Author" aria-label="Author" className="h-8 w-28 rounded-full border border-line bg-raised px-3 text-[12px]" />
          <select value={filter.get("newerThanDays") ?? ""} onChange={(e) => update("newerThanDays", e.target.value)} aria-label="Age" className="h-8 rounded-full border border-line bg-raised px-3 text-[12px]">
            <option value="">Any age</option>
            <option value="1">Last day</option>
            <option value="7">Last week</option>
          </select>
        </div>
        {selected.size ? (
          <div className="glass sticky top-2 z-[10] mb-2 flex flex-wrap items-center gap-1.5 rounded-full px-2 py-1">
            <span className="num px-2 text-[12px]">{selected.size} selected</span>
            <Button size="sm" variant="outline" onClick={() => void bulk("resolve")}><Check />Resolve</Button>
            <Button size="sm" variant="outline" onClick={() => void bulk("reopen")}><RotateCcw />Reopen</Button>
            <input value={assignee} onChange={(e) => setAssignee(e.target.value)} placeholder="worker" className="h-7 w-24 rounded-full border border-line bg-raised px-3 text-[12px]" />
            <Button size="sm" variant="outline" onClick={() => void bulk("assign")}><UserRound />Assign</Button>
          </div>
        ) : null}
        {!data ? <p className="text-ink-faint">Reading every deck</p> : null}
        {data && !data.rows.length ? <p className="text-[12px] text-ink-muted">{view === "needs-me" ? "Nothing needs you. Agent replies land here." : "No comments in this view."}</p> : null}
        <ul className="divide-y divide-line-soft rounded-md border border-line bg-surface empty:hidden">
          {data?.rows.map((r) => <Row key={r.id} row={r} filter={filter} selected={selected.has(r.id)} onSelect={(on) => setSelected((s) => { const n = new Set(s); if (on) n.add(r.id); else n.delete(r.id); return n; })} />)}
        </ul>
      </div>
    </div>
  );
}
