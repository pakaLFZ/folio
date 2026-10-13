# Slides: editable PowerPoint export

## Demand

- "implement a pptx export mode, so that download default show a popover asking pdf or pptx" *(user, 2026-10-13)*.

## Behaviour

- The editor's Download control opens a two-choice popover: PDF and PowerPoint (.pptx). Choosing either starts a browser download; Escape and clicking away close it.
- `folio pptx <deck> [--out FILE] [--slides ids]` writes a PowerPoint deck in slide order and reports approximations.
- The export contains the pack's master, layouts, backgrounds and decorations, plus one slide for each selected deck slide. Supported text, pictures, tables and shapes remain editable objects. Text retains its declared font size; it never shrinks to fit.
- The server sends PPTX bytes as an attachment from `POST /<deck>/export-pptx`, without creating a deck file.
- Any object represented by a rendered picture instead of a native object is named in the export report.

## Never

- A Download choice that writes to the workspace's `decks/` folder.
- A slide or slot silently omitted because its native PowerPoint representation is unavailable.
- PowerPoint text autofit or reducing a declared font size to avoid overflow.

## Status

- Implemented. The editor and CLI use the same writer. Browser checks require a loopback listener, which this sandbox refuses with `EPERM`; LibreOffice is not installed here, so round-trip conversion remains unchecked.
- Slide-specific decoration overrides are not yet baked into a separate PowerPoint layout. A layout's pack decorations are retained.

## Where it lives

`packages/server/src/pptx/` (shared OOXML writer), `packages/server/src/pptx.ts` (rendering and route), `packages/cli/src/pptx.ts`, `packages/web/src/editor/ExportPdf.tsx`, `packages/web/src/api.ts`.

## Checks

PPTX unit and structural tests; `e2e/pptx-export.mjs`; `pnpm -s typecheck`, `pnpm test`, `pnpm build:web`, and `bash e2e/run-all.sh pptx-export export-pdf chrome-toggles`.
