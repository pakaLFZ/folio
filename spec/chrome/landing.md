# The landing page

## Demand

- The page at `/` lists every deck the server holds, links to the inbox and
  carries the theme control *(from code)*.
- Marked-up screenshot, red strokes over each row's "N slides", "N open" and
  "N warnings": remove them; keep the title and the `/token/` address
  *(user, 2026-10-13)*.
- A "New deck" button next to the Inbox button that asks for a title and a
  template pack and makes the deck the way `folio init-deck` does, then opens
  it *(user, 2026-10-13)*.

## Behaviour

- **Header**: the name `folio` on the left; on the right, in this order, New
  deck (outline, small, lucide `Plus`), Inbox (outline, small, lucide
  `Inbox`, with the unread count) and the theme control.
- **Deck rows**: one per deck, its title and its address `/<deck8>/` in mono,
  nothing else. The row links to the deck's editor.
- **New deck** opens a popover under the button (not a modal), holding:
  - **Title**, a one-line field, focused on open;
  - **Template**, one radio row per pack the server can give a deck: every
    pack loaded from the workspace's `templates/`, then every built-in pack
    the workspace has not installed, each as `name@version`. The default is
    `plain@1`, the pack `folio init-deck` uses without `--template`;
  - Cancel and Create. Create is disabled until the title has text.
- **Create** posts `POST /api/decks` with `{ title, template }`. The server
  calls the same function as `folio init-deck` (`createDeck` in
  `packages/server/src/newdeck.ts`): a built-in pack the workspace lacks is
  copied into `templates/` first, then `decks/<slug>/deck.json` is written,
  where the slug is the title in lower case with every run of characters
  other than letters and digits made one hyphen (`Group meeting` gives
  `decks/group-meeting`). The deck is mounted on the running server at once,
  without a restart, and the page goes to its editor at `/<deck8>/`.
- **Refusals** are shown in the popover in the danger colour and nothing is
  written:
  - 409 when `decks/<slug>` already exists, naming it: `decks/group-meeting
    already exists; choose another title.`;
  - 400 when the title has no letter or digit;
  - 422 when the pack is neither installed nor built in, naming the installed
    and built-in packs (the same refusal `folio init-deck` gives).
- `GET /api/deck-templates` returns `{ templates, default }` for the popover.
  `GET /api/decks` still carries each deck's slide count, open comments and
  warnings for agents and scripts; the page no longer shows them.

## Never

- Slide, comment or warning counts on the landing rows (removed 2026-10-13).
- A second copy of the deck-making logic in the server: the CLI and the route
  share `createDeck`.
- Overwriting or reusing an existing deck folder from the New deck form.

## Where it lives

`packages/web/src/landing/Landing.tsx`, `packages/web/src/landing/NewDeck.tsx`,
`packages/server/src/newdeck.ts`, `packages/cli/src/deckcmds.ts`
(`initDeckCommand`).

## Checks

- `packages/server/test/newdeck.test.ts`: create under the slug with the pack
  installed and the deck mounted; a duplicate title refused by name; an empty
  title and an unknown pack refused.
- `e2e/new-deck.mjs`: rows without counts; the template list with plain@1
  chosen; Create lands in the new deck's editor; a duplicate refused in the
  popover.
