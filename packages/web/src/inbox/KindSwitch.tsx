/**
 * The board's Comments | Reviews | All switch (`spec/comments/reviews.md`):
 * which records the board shows, kept in the URL as `kind=comment` or
 * `kind=review` (no key is All) and sent to `/api/inbox` with the filter.
 */
import { Segmented } from "../ui/segmented";

type Kind = "comment" | "review" | "all";

/**
 * The switch.
 *
 * @param props.value - the URL's `kind` value, or null for All.
 * @param props.onChange - called with the new value; `""` for All, which removes the key.
 */
export function KindSwitch({ value, onChange }: { value: string | null; onChange: (kind: string) => void }) {
  const current: Kind = value === "comment" || value === "review" ? value : "all";
  return (
    <Segmented<Kind>
      label="Show comments, reviews or both"
      className="h-8 shrink-0"
      itemClassName="h-7 flex-none"
      value={current}
      onChange={(v) => onChange(v === "all" ? "" : v)}
      options={[
        { value: "comment", label: "Comments" },
        { value: "review", label: "Reviews" },
        { value: "all", label: "All" },
      ]}
    />
  );
}
