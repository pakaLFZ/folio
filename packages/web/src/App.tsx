/**
 * Picks the page from the bootstrap view: the landing page, the print page, or
 * the board and deck editor that move between each other in place.
 */
import { startOutbox } from "./comments/outbox";
import { usePrintFigure } from "./extensions";
import { Landing } from "./landing/Landing";
import { PageShell } from "./PageShell";
import { Present } from "./present/Present";
import { PrintView } from "./print/PrintView";
import { TipProvider } from "./ui/tooltip";
import { Waiting } from "./Waiting";

/** Whether this document sends what waits: every page but those only looked at. */
const SENDS = typeof location !== "undefined" && !/\/present\/?$/.test(location.pathname) && !new URLSearchParams(location.search).has("print");
if (SENDS) startOutbox();

/** The print page with the services' figure resolution. */
function Print() {
  return <PrintView {...usePrintFigure()} />;
}

/**
 * The application root.
 *
 * @param props.view - which page the server asked for.
 */
export function App({ view }: { view: "landing" | "deck" | "inbox" | "present" | "waiting" | "settings" }) {
  const print = new URLSearchParams(location.search).has("print");
  if (view === "settings") return null;
  if (view === "waiting") return <Waiting />;
  if (view === "present") return <Present />;
  if (view === "deck" && print) return <Print />;
  return <TipProvider>{view === "landing" ? <Landing /> : <PageShell first={view} />}</TipProvider>;
}
