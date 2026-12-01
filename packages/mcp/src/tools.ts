/**
 * The tool table: one MCP tool per CLI verb, each with the input schema the
 * agent reads. Pure data — no workspace, no files — so the mapping is
 * testable on its own.
 */

export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

const deckRef = {
  deck: { type: "string", description: "A deck folder, a folder name under decks/, or its 8-hex token." },
} as const;

const workspaceRef = {
  workspace: { type: "string", description: "The workspace root; defaults to the current folder, resolved up to the nearest folio.toml." },
} as const;

/** A JSON Schema object whose `required` names the properties an agent must give. */
function schema(required: string[], props: Record<string, unknown>): Record<string, unknown> {
  return { type: "object", properties: props, additionalProperties: false, required };
}

/**
 * The tools, in CLI-verb order. A `description` names the verb it mirrors and
 * what it returns, so the mapping is readable by an agent without source.
 */
export const TOOLS: ToolDefinition[] = [
  {
    name: "init_deck",
    description: "Mirrors `folio init-deck <dir> [--template PACK@V] [--title T]`: create a deck folder with a minimal deck.json, writing the minimal folio.toml when no workspace holds it.",
    inputSchema: schema(["dir"], {
      dir: { type: "string", description: "The new deck's folder." },
      template: { type: "string", description: "A pack reference such as plain@1; default the built-in plain@1." },
      title: { type: "string", description: "The deck's title; default the folder name." },
      workspace: workspaceRef.workspace,
    }),
  },
  {
    name: "list_decks",
    description: "Mirrors the deck list (folio's landing page / GET /api/decks): every deck of the workspace with its token, title, template, slide count and warning summary.",
    inputSchema: schema([], {
      workspace: workspaceRef.workspace,
      archived: { type: "boolean", description: "Include archived decks; default false." },
    }),
  },
  {
    name: "list_slides",
    description: "Mirrors `folio slide list <deck>`: id, layout, title and the active warning summary {error, warning, note} of every slide, in presentation order.",
    inputSchema: schema(["deck"], { ...deckRef }),
  },
  {
    name: "read_slide",
    description: "Mirrors `folio show <deck>/<id>`: one slide's full spec and its revision.",
    inputSchema: schema(["deck", "slide"], { ...deckRef, slide: { type: "string", description: "The slide id, e.g. s001." } }),
  },
  {
    name: "new_slide",
    description: "Mirrors `folio new <deck> --template LAYOUT --props {...}`: add a slide with the next free id, filled in one write; refused with 422 naming every problem when the props do not match the layout.",
    inputSchema: schema(["deck", "layout"], {
      ...deckRef,
      layout: { type: "string", description: "The layout name of the deck's pack." },
      props: { type: "object", description: "Slot name to content, plus optional background and overrides." },
      after: { type: "string", description: "Place the new slide right after this slide id." },
      worker: { type: "string", description: "Who is writing, for the log; default 'mcp'." },
    }),
  },
  {
    name: "patch_slide",
    description: "Mirrors `folio patch <deck>/<id> patch.json [--rev R]`: apply an RFC 6902 JSON Patch to a slide, only if its revision still matches (409 otherwise). A patch path may be a slot name (`/body` or `props.body`, mapped to /elements/<root>/props/<slot>) or a raw slide-document path starting with /elements or /root.",
    inputSchema: schema(["deck", "slide", "ops"], {
      ...deckRef,
      slide: { type: "string", description: "The slide id." },
      ops: { type: "array", description: "RFC 6902 patch operations." },
      rev: { type: "string", description: "The revision the patch was made against; omit to skip the check." },
      worker: { type: "string", description: "Who is writing, for the log; default 'mcp'." },
    }),
  },
  {
    name: "pack_import",
    description: "Mirrors `folio pack import <folder|git-url> [--into WORKSPACE]`: validate and install a pack folder (or a git URL, cloned) under templates/.",
    inputSchema: schema(["source"], {
      source: { type: "string", description: "A pack folder path or a git URL." },
      into: { type: "string", description: "The workspace to install into; default the one around the current folder." },
    }),
  },
  {
    name: "check",
    description: "Mirrors `folio check <deck>`: render every slide headless, measure it, and return every warning with the error/warning/note summary. Requires Chromium.",
    inputSchema: schema(["deck"], {
      ...deckRef,
      slides: { type: "array", items: { type: "string" }, description: "Limit to these slide ids; default every slide." },
      timeout: { type: "number", description: "Seconds to wait for the print page; default 60." },
    }),
  },
  {
    name: "fits",
    description: "Mirrors `folio fits <deck>/<id>`: render the slide headless once per layout of its pack and list, for each, whether its content fits with no FOLIO-OVF finding and how far over elsewhere. Read-only. Requires Chromium.",
    inputSchema: schema(["deck", "slide"], {
      ...deckRef,
      slide: { type: "string", description: "The slide id, e.g. s001." },
      timeout: { type: "number", description: "Seconds to wait for each render; default 60." },
    }),
  },
  {
    name: "shot",
    description: "Mirrors `folio shot <deck>`: render each slide headless and return one base64 PNG per slide (default: every slide). Requires Chromium.",
    inputSchema: schema(["deck"], {
      ...deckRef,
      slides: { type: "array", items: { type: "string" }, description: "Limit to these slide ids; default every slide." },
      width: { type: "number", description: "Pixel width of each shot; default 960." },
      marks: { type: "boolean", description: "Outline every slot; default false." },
    }),
  },
  {
    name: "deck_export",
    description: "Mirrors `folio deck export <deck> [--out F.folio.zip]`: the deck, its pack and manifest as a .folio.zip, returned as base64 or written to out.",
    inputSchema: schema(["deck"], {
      ...deckRef,
      out: { type: "string", description: "Write the archive to this path; default return it as base64." },
      workspace: workspaceRef.workspace,
    }),
  },
  {
    name: "list_comments",
    description: "Mirrors `folio comments <deck>`: every open comment of the deck (or all with archived=true), sorted by rank, with its thread.",
    inputSchema: schema(["deck"], { ...deckRef, all: { type: "boolean", description: "Include resolved, archived comments; default false." } }),
  },
  {
    name: "read_comment",
    description: "Mirrors `folio comment show <cid>`: one comment's whole thread, anywhere in the workspace.",
    inputSchema: schema(["comment"], { comment: { type: "string", description: "The comment id." } }),
  },
  {
    name: "reply_comment",
    description: "Mirrors `folio comment reply <cid> \"text\" [--answered]`: append a message to a comment's thread; without a running server no screenshots are taken.",
    inputSchema: schema(["comment", "text"], {
      comment: { type: "string", description: "The comment id." },
      text: { type: "string", description: "The reply text." },
      answered: { type: "boolean", description: "Also mark the comment answered; default false." },
      worker: { type: "string", description: "The worker name writing the reply; default 'mcp'." },
    }),
  },
  {
    name: "add_review",
    description: "Mirrors `folio review add <deck> --worker W [--slide S] [--region x,y,w,h] \"text\"`: write a review the user reads first. `@s012` in the text cites a page; an id that names no slide is refused. Anchored on slide, else the first cited slide, else the first slide; it lands in the board's Your turn.",
    inputSchema: schema(["deck", "text"], {
      ...deckRef,
      text: { type: "string", description: "The review, citing pages as @<slide id>." },
      slide: { type: "string", description: "The slide it is anchored on; default the first cited slide, else the deck's first." },
      region: { type: "array", items: { type: "number" }, minItems: 4, maxItems: 4, description: "[x, y, w, h] in canvas units; default the whole slide." },
      worker: { type: "string", description: "The agent writing it; default 'mcp'." },
      workspace: workspaceRef.workspace,
    }),
  },
  {
    name: "list_reviews",
    description: "Mirrors `folio review list <deck> [--all]`: the deck's open reviews (or all), oldest first, each with its anchor page and cited pages.",
    inputSchema: schema(["deck"], { ...deckRef, all: { type: "boolean", description: "Include resolved reviews; default false." }, workspace: workspaceRef.workspace }),
  },
  {
    name: "create_folder",
    description: "Mirrors `folio folder create <name>`: make a folder (a folder under decks/) that holds decks, writing its folder.json marker so an empty folder persists.",
    inputSchema: schema(["name"], {
      name: { type: "string", description: "The folder name; its folder is the name slugged." },
      workspace: workspaceRef.workspace,
    }),
  },
  {
    name: "list_folders",
    description: "Mirrors `folio folder list`: every folder of the workspace with its decks, empty folders included.",
    inputSchema: schema([], {
      workspace: workspaceRef.workspace,
    }),
  },
  {
    name: "move_deck",
    description: "Mirrors `folio folder move <deck> --into <name> | --out`: rename a deck's folder into or out of a folder, keeping its token; folder null or omitted moves it out.",
    inputSchema: schema(["deck"], {
      ...deckRef,
      folder: { type: ["string", "null"], description: "The folder name to move into; null or omitted moves the deck out of its folder." },
      workspace: workspaceRef.workspace,
    }),
  },
];

/** Tool names in order, for the dispatch table and tests. */
export function toolNames(): string[] {
  return TOOLS.map((t) => t.name);
}

/** The `tools/list` response payload. */
export function toolList(): { tools: ToolDefinition[] } {
  return { tools: TOOLS };
}
