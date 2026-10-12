/**
 * The slide's overrides of its template, in the Slide tab: shown only when the
 * slide has any, one row per override path with a reset, and a reset for all.
 * Agents set overrides (`folio override`); the editor shows and resets them,
 * and can turn them into a template.
 */
import { RotateCcw } from "lucide-react";
import { clearOverride, overrideEntries, overridesPatch } from "@folio/core";
import { Button } from "../ui/button";
import { Tip } from "../ui/tooltip";
import type { DeckState, DeckStore } from "./deckState";
import { PromoteActions } from "./PromoteActions";

const shown = (value: unknown) => JSON.stringify(value).replace(/,/g, ", ");

/**
 * The section.
 *
 * @param props.id - the current slide.
 */
export function OverridesSection({ store, state, id }: { store: DeckStore; state: DeckState; id: string }) {
  const record = state.slides[id];
  const spec = record?.spec;
  const overrides = spec?.elements[spec.root]?.props.overrides;
  const entries = overrideEntries(overrides);
  if (!spec || !record || !entries.length) return null;
  const write = (next: Record<string, unknown>) => void store.patch(id, overridesPatch(spec, next), record.rev);
  return (
    <section className="space-y-1.5 py-[var(--section-pad)]" data-overrides={entries.length}>
      <h3 className="section-title">{entries.length} override{entries.length === 1 ? "" : "s"}</h3>
      <ul className="space-y-px">
        {entries.map((e) => (
          <li key={e.path} data-override={e.path} className="group flex items-center gap-1.5 rounded-control pl-2 hover:bg-whisper">
            <span className="num min-w-0 flex-1 truncate text-[11px]" title={`${e.path} = ${shown(e.value)}`}>
              {e.path} <span className="text-ink-muted">{shown(e.value)}</span>
            </span>
            <Tip label="Reset to template">
              <Button variant="ghost" size="iconSm" aria-label={`Reset ${e.path} to template`} onClick={() => write(clearOverride(overrides, e.path))}>
                <RotateCcw aria-hidden className="size-3.5 text-ink-faint" />
              </Button>
            </Tip>
          </li>
        ))}
      </ul>
      <Button variant="ghost" size="sm" className="-ml-1.5" onClick={() => write({})}>
        Reset all to template
      </Button>
      <PromoteActions store={store} state={state} id={id} />
    </section>
  );
}
