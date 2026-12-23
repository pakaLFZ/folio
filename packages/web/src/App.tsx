/**
 * Picks the page from the bootstrap view: the landing page, the print page, or
 * the board and deck editor that move between each other in place.
 */
import { usePrintFigure } from "./extensions";
import { Landing } from "./landing/Landing";
import { PageShell } from "./PageShell";
import { Present } from "./present/Present";
import { PrintView } from "./print/PrintView";
import { TipProvider } from "./ui/tooltip";
import { Waiting } from "./Waiting";

/** The print page with the services' figure resolution. */
function Print() {
  return <PrintView {...usePrintFigure()} />;
}

/**
 * The application root.
 *
 * @param props.view - which page the server asked for.
 */
export function App({ view }: { view: "landing" | "deck" | "inbox" | "present" | "waiting" }) {
  const print = new URLSearchParams(location.search).has("print");
  if (view === "waiting") return <Waiting />;
  if (view === "present") return <Present />;
  if (view === "deck" && print) return <Print />;
  return <TipProvider>{view === "landing" ? <Landing /> : <PageShell first={view} />}</TipProvider>;
}
