/**
 * A comment as a tiny chat: bubbles in order, the user's on the right and the
 * agents' on the left, files and screenshots inline, a composer at the foot.
 * The bell follows the thread: its new messages count as unread and can raise
 * a browser notification.
 */
import { Bell, BellOff } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { FolioComment } from "@folio/core";
import { call } from "../api";
import { at } from "../boot";
import { Button } from "../ui/button";
import { cn } from "../ui/cn";
import { Tip } from "../ui/tooltip";
import { AttachmentList, Composer } from "./Composer";
import { uploadFile, type Upload } from "./useComments";

export const USER = "user";

/**
 * Follow or unfollow a comment as the user.
 *
 * @returns resolves when the server has recorded it.
 */
export async function setFollowing(deck: string, cid: string, follow: boolean): Promise<void> {
  if (follow && typeof Notification !== "undefined" && Notification.permission === "default") void Notification.requestPermission();
  await call(`${deck}/comments/${cid}/follow`, { method: "POST", json: { follow } });
}

/** The follow bell. */
export function FollowBell({ comment }: { comment: FolioComment }) {
  const following = (comment.followers ?? [comment.thread[0]?.author]).includes(USER);
  return (
    <Tip label={following ? "Following: new messages count as unread. Press to stop." : "Follow this chat"}>
      <Button size="iconSm" aria-pressed={following} aria-label={following ? "Unfollow" : "Follow"} onClick={() => void setFollowing(comment.deck, comment.id, !following)}>
        {following ? <Bell /> : <BellOff className="text-ink-faint" />}
      </Button>
    </Tip>
  );
}

/**
 * The chat.
 *
 * @param props.comment - the comment, kept live by the caller.
 * @param props.compact - smaller bubbles for the editor panel.
 */
export function Chat({ comment, compact = false }: { comment: FolioComment; compact?: boolean }) {
  const [text, setText] = useState("");
  const [uploads, setUploads] = useState<Upload[]>([]);
  const end = useRef<HTMLDivElement>(null);
  const file = (name: string) => at(`${comment.deck}/comments/${comment.id}/${name}`);
  useLayoutEffect(() => {
    void end.current?.scrollIntoView({ block: "nearest" });
  }, [comment.thread.length]);
  useEffect(() => {
    void call("api/inbox/read", { method: "POST", json: { seen: { [comment.id]: comment.thread.length } } }).catch(() => {});
  }, [comment.id, comment.thread.length]);
  const send = () => void call(`${comment.deck}/comments/${comment.id}/reply`, { method: "POST", json: { text, uploads: uploads.map((u) => u.id) } }).then(() => (setText(""), setUploads([])));
  return (
    <div className="flex min-h-0 flex-col gap-2">
      <ol className={cn("flex flex-col gap-2", compact ? "" : "min-h-0 flex-1 overflow-y-auto px-1")} aria-live="polite">
        {comment.thread.map((m, i) => {
          const mine = m.author === USER;
          return (
            <li key={i} className={cn("flex max-w-[88%] flex-col gap-1", mine ? "items-end self-end" : "items-start self-start")}>
              <span className="text-[10px] text-ink-faint"><span className="num text-ink-muted">{m.author}</span> {new Date(m.at).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}</span>
              {m.text ? <p className={cn("whitespace-pre-wrap rounded-[14px] px-3 py-1.5 text-[12px] leading-snug", mine ? "rounded-br-[4px] bg-ink text-on-ink" : "rounded-bl-[4px] bg-surface outline outline-1 outline-line")}>{m.text}</p> : null}
              <AttachmentList items={[
                ...(m.attachments ?? []).map((a) => ({ ...a, key: a.file, url: file(a.file) })),
                ...(m.shots ? [{ key: m.shots.region, name: i === 0 ? "region when written" : "region at this message", type: "image/png", bytes: 0, url: file(m.shots.region) }] : []),
              ]} />
            </li>
          );
        })}
        <div ref={end} />
      </ol>
      {comment.status !== "resolved" ? (
        <Composer text={text} onText={setText} uploads={uploads} onUploads={setUploads} upload={(f) => uploadFile(comment.deck, f)} uploadUrl={(u) => at(`${comment.deck}/uploads/${u.file}`)} onSend={send} sendLabel="Send" placeholder="Message the agent" />
      ) : (
        <p className="text-center text-[11px] text-ink-faint">Resolved. Reopen it to write again.</p>
      )}
    </div>
  );
}

/**
 * Raise a browser notification for a new message in a followed chat, while
 * the page is in the background.
 *
 * @param comment - the comment that changed.
 * @param seen - message counts already known, per comment; updated here.
 */
export function notifyFollowed(comment: FolioComment, seen: Map<string, number>): void {
  const before = seen.get(comment.id);
  seen.set(comment.id, comment.thread.length);
  const last = comment.thread[comment.thread.length - 1];
  const following = (comment.followers ?? []).includes(USER);
  if (before === undefined || comment.thread.length <= before || !last || last.author === USER || !following) return;
  if (typeof Notification === "undefined" || Notification.permission !== "granted" || !document.hidden) return;
  new Notification(`${last.author} on ${comment.slide}`, { body: last.text.slice(0, 160), tag: comment.id });
}
