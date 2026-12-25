/**
 * The deck list, the board and the deck editor in one document. The board, once shown, stays
 * mounted and only hides while a deck is open, so coming back finds it
 * scrolled and filtered as it was left; the deck list and a deck are mounted
 * fresh each time they are opened. The page that comes in fades in over the one that leaves.
 */
import { useEffect, useMemo, useState } from "react";
import { boot, setBoot } from "./boot";
import { DeckEditor } from "./editor/DeckEditor";
import { useEditorExtensions } from "./extensions";
import { InboxPage } from "./inbox/InboxPage";
import { Landing } from "./landing/Landing";
import { cn } from "./ui/cn";
import { followInPlace, type Arrival, type PageKey } from "./nav";

type Page = "landing" | "inbox" | "deck";

interface Shown {
  page: Page;
  /** Remounts the board when it is opened on a history entry other than the one it was left on. */
  board: number | null;
  boardEntry: number;
  deck: number;
  /** Remounts the deck list each time it is opened. */
  list: number;
  moved: boolean;
}

/**
 * The next shown state for an arrival.
 *
 * @returns the state with the arriving page shown.
 */
function arrive(s: Shown, a: Arrival): Shown {
  const boardEntry = s.page === "inbox" ? a.left : s.boardEntry;
  if (a.key === "landing") return { ...s, page: "landing", list: s.list + 1, boardEntry, moved: true };
  if (a.key !== "inbox") return { ...s, page: "deck", deck: s.deck + 1, boardEntry, moved: true };
  const kept = s.board !== null && s.boardEntry === a.entry;
  return { ...s, page: "inbox", board: kept ? s.board : (s.board ?? 0) + 1, moved: true };
}

/**
 * The application's deck list, board and deck pages.
 *
 * @param props.first - the page the server served.
 */
export function PageShell({ first }: { first: Page }) {
  const [shown, setShown] = useState<Shown>({ page: first, board: first === "inbox" ? 0 : null, boardEntry: -1, deck: 0, list: 0, moved: false });
  useEffect(
    () =>
      followInPlace(first === "deck" ? (`deck:${boot.deck!.token}` satisfies PageKey) : first, (a) => {
        setBoot(a.boot);
        setShown((s) => arrive(s, a));
      }),
    [first],
  );
  const onBoard = shown.page === "inbox";
  const board = useMemo(() => <InboxPage />, []);
  return (
    <>
      {shown.board !== null ? (
        <div key={`board-${shown.board}`} className={cn("page", onBoard ? "h-full" : "page-away", onBoard && shown.moved && "page-in")} inert={!onBoard} aria-hidden={!onBoard}>
          {board}
        </div>
      ) : null}
      {shown.page === "landing" ? <div key={`list-${shown.list}`} className={cn("h-full", shown.moved && "page-in")}><Landing /></div> : null}
      {shown.page !== "deck" ? null : (
        <div key={`deck-${shown.deck}`} className={cn("h-full", shown.moved && "page-in")}>
          <DeckEditor useExtensions={useEditorExtensions} />
        </div>
      )}
    </>
  );
}
