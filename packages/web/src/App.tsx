/**
 * Picks the page from the bootstrap view, and plugs the services into the editor.
 */
import { DeckEditor } from "./editor/DeckEditor";
import { Landing } from "./landing/Landing";
import { TipProvider } from "./ui/tooltip";
import { editorExtensions } from "./extensions";

/**
 * The application root.
 *
 * @param props.view - which page the server asked for.
 */
export function App({ view }: { view: "landing" | "deck" | "inbox" }) {
  const params = new URLSearchParams(location.search);
  return (
    <TipProvider>
      {view === "deck" && params.has("print") ? null : view === "deck" ? <DeckEditor ext={editorExtensions()} /> : <Landing />}
    </TipProvider>
  );
}
