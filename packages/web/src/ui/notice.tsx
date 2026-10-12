/**
 * Notice: one transient glass pill at the foot of the window, `role="status"`,
 * monochrome, no dismiss button. Only the latest message is shown.
 */
import { AlertTriangle, Check } from "lucide-react";
import { useEffect, useState } from "react";

/**
 * Show a notice for two seconds (errors for six).
 *
 * @param props.notice - the latest notice, or null.
 */
export function Notice({ notice }: { notice: { text: string; at: number; tone: "ok" | "error" } | null }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!notice) return;
    setVisible(true);
    const t = setTimeout(() => setVisible(false), notice.tone === "error" ? 6000 : 2000);
    return () => clearTimeout(t);
  }, [notice]);
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-[30] flex justify-center px-4">
      {notice && visible ? (
        <div className="glass flex max-w-[36rem] items-center gap-2 rounded-full px-4 py-2 text-[13px]">
          {notice.tone === "error" ? <AlertTriangle className="size-4 shrink-0" /> : <Check className="size-4 shrink-0" />}
          <span>{notice.text}</span>
        </div>
      ) : null}
    </div>
  );
}
