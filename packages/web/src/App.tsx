/**
 * Picks the page from the bootstrap view, and plugs the services into the editor.
 */
import { DeckEditor } from "./editor/DeckEditor";
import { useEditorExtensions, usePrintFigure } from "./extensions";
import { InboxPage } from "./inbox/InboxPage";
import { Landing } from "./landing/Landing";
import { PrintView } from "./print/PrintView";
import { TipProvider } from "./ui/tooltip";

/** The print page with the services' figure resolution. */
function Print() {
  return <PrintView figure={usePrintFigure()} />;
}

/**
 * The application root.
 *
 * @param props.view - which page the server asked for.
 */
export function App({ view }: { view: "landing" | "deck" | "inbox" }) {
  const print = new URLSearchParams(location.search).has("print");
  if (view === "deck" && print) return <Print />;
  return <TipProvider>{view === "deck" ? <DeckEditor useExtensions={useEditorExtensions} /> : view === "inbox" ? <InboxPage /> : <Landing />}</TipProvider>;
}
