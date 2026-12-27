# Live: copying between folio and other programs

What a copy in the editor puts on the system clipboard, and what a paste from another program puts on a slide. folio's own copy and paste of elements and slides is in `slides/drawing.md`; pasted images are in `slides/images.md`; a pasted DOI is in `slides/references.md`.

## Demand

- "all app should work by themselfs. their communication should follow industry standard. theo nly thing I am considering is being able to copy folio or canvae card both ways. paper cite I think use doi is a direct soluton that brings no bothers" *(user, 2026-12-26)*, then, told the two features this leaves (copy and paste between canvae and folio both ways, and DOI references in folio), "go" *(user, 2026-12-26)*. Reading: folio neither needs nor looks for canvae. Both put ordinary clipboard formats on the system clipboard and read them from it, so the same copy is offered to PowerPoint, Word or Excel.

## Behaviour

### The formats

- A copy is written in the formats every program reads (Clipboard API, https://www.w3.org/TR/clipboard-apis/): `image/png` for one picture, `text/html` for words, tables and pictures, `text/plain` as before.
- In the HTML each item is one element with a `data-clip` attribute. Its JSON adds what HTML cannot say; a program that does not know the attribute ignores it, and folio reads it from any program that writes it. tldraw carries its own shapes in the same way (https://tldraw.dev/sdk-features/clipboard).

  | Field | Meaning |
  |---|---|
  | `clip` | `1`, the version of this form |
  | `from` | the program's name |
  | `kind` | `text`, `table`, `picture` or `paper` |
  | `place` | where the item stands in that program, as it writes it (canvae: `<board>/<page>/<card>`) |
  | `id` | which copy this is, so the program that made it knows its own |
  | `title`, `w`, `h` | the item's title, and its size in CSS pixels |
  | `cite` | for a paper, `doi:...` or `arxiv:...` |
  | `source` | what drew a picture: `{"script", "sha256", "inputs": [{"file", "sha256"}]}`, file names only |
  | anything else | kept with a picture and given back when it is copied (canvae puts a chart's data in `chart`) |

- Mathematics stays `$...$` or `$$...$$` inside `<span data-math>`; a dollar sign outside one is a dollar sign.
- A private clipboard type is not used: Safari's engine shows one only to pages of the same address (https://webkit.org/blog/8170/clipboard-api-improvements/). It keeps `data-clip` between two addresses (tried on macOS, 2026-12-26).

### What a copy offers

| Copied | Offered to other programs |
|---|---|
| a text | paragraphs, lists, character styles, web links |
| a table | an HTML table with its cells' styles |
| a figure | its picture as PNG (an SVG drawn at 450 dots an inch), with the origin it was pasted with |
| a shape or a block | a picture with a clear ground, drawn by the server |
| slides | one picture per slide at 450 dots an inch, drawn by the server |

- Words and tables go on the clipboard at once. A picture takes about a second for a slide; until then the clipboard holds its name. folio's own paste does not wait for it.

### What a paste takes, in Edit with no text being typed

- In this order: folio's own last copy, pasted whole as before (`slides/drawing.md`); items with `data-clip`; an image file (`slides/images.md`); a DOI (`slides/references.md`); HTML that holds one table and no other words. Anything else is folio's own paste, as before.

| Item | Becomes |
|---|---|
| words | a text box; headings are bold lines, lists keep three levels |
| a table | a table in the pack's `default` table style; its first row is the header |
| a picture | a figure at its own size, saved under `fig/`, its `origin` in the trace file; `folio trace` prints the program, the place there, the script and inputs |
| a paper | its reference (`slides/references.md`) |

- It lands in the middle of the slide, or at the right-click point; onto a selected element of the same kind it replaces the content. Several items pasted at a point go 12 pt right and down of each other. A pasted item is a copy: nothing in it follows the original.
- Inside a text, copied words go in at the caret with their styles.

## Never

- A link back to the program a paste came from, or a paste that changes later: folio works alone.
- An absolute path of the other program's files in a slide, a trace or the clipboard.
- A private clipboard format, or a call from folio to canvae.
- Pasting folio's own copy from the clipboard's lossy form while the editor still holds the whole one.

## Where it lives

`packages/web/src/editor/clipFormat.ts` (the HTML, both ways), `clipOffer.ts` (what a copy offers), `clipPaste.ts` (what a paste makes), `imagePaste.ts` (which paste wins), `elementCommands.ts`, `slideCommands.ts`, `packages/web/src/slide/TextSlot.tsx`; `packages/server/src/slidepicture.ts` (`GET /<deck>/slides/<id>/picture[?slot=]`), `figurepaste.ts` (an image with an origin); `packages/core/src/figuretrace.ts` (`origin`).

## Checks

`e2e/clipboard.mjs` (words, a table and a picture pasted from another program; what a copied figure and slide offer; the origin kept and given back; folio's own paste whole). Copying between folio and canvae, five kinds of card one way and six kinds of element the other, was run by script in Chromium and in Safari's engine on macOS (2026-12-26).

## Status

- Not tried in PowerPoint, Word or Excel.
- A picture of a shape or a block has no check of its own.
