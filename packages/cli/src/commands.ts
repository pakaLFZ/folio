/**
 * The command table and the usage text.
 */
import { initDeckCommand, newCommand, patchCommand, promptCommand, showCommand } from "./deckcmds.js";
import { brandCommand } from "./brandcmd.js";
import { answersCommand, askCommand } from "./askcmds.js";
import { checkCommand } from "./check.js";
import { fitsCommand } from "./fits.js";
import { layoutsCommand } from "./layoutscmd.js";
import { deckCommand } from "./deckexport.js";
import { overrideCommand, slideCommand } from "./overridecmd.js";
import { ackCommand, codesCommand, packCommand } from "./packcmds.js";
import { pdfCommand } from "./pdf.js";
import { pptxCommand } from "./pptx.js";
import { commentCommand, commentsCommand, inboxCommand } from "./commentcmds.js";
import { reviewCommand } from "./reviewcmds.js";
import { queueCommand, runHookCommand } from "./queuecmds.js";
import { hookCommand, traceCommand } from "./hookcmds.js";
import { blockCommand } from "./blockcmd.js";
import { slotCommand } from "./slotcmd.js";
import { boxCommand } from "./boxcmd.js";
import { pyCommand } from "./pycmd.js";
import { doctorCommand } from "./doctor.js";
import { serveCommand } from "./serve.js";
import { stopCommand } from "./homecmd.js";
import { CONNECT_USAGE, connectCommand } from "./connectcmd.js";
import { OPENER_USAGE, openerCommand } from "./openercmd.js";
import { openCommand, restartCommand } from "./opencmd.js";
import { shapeCommand } from "./shapecmd.js";
import { textCommand } from "./textcmd.js";
import { linkCommand } from "./linkcmd.js";
import { citeCommand } from "./citecmd.js";
import { shotCommand } from "./shot.js";
import { statusCommand } from "./status.js";
import { viewingCommand } from "./viewingcmd.js";
import { eventWatchCommand } from "./eventwatch.js";
import { quickstartCommand, SKILL_FIRST, skillCommand } from "./skillcmd.js";
import { vocabCommand } from "./vocabcmds.js";
import { undoCommand } from "./undocmd.js";
import { folderCommand } from "./foldercmds.js";
import { FRONT_USAGE, frontCommand, OFFLINE_USAGE, offlineCommand } from "./frontcmd.js";

export type Command = (args: string[]) => Promise<number>;

export const COMMANDS: Record<string, Command> = {
  serve: serveCommand,
  stop: stopCommand,
  restart: restartCommand,
  open: openCommand,
  connect: connectCommand,
  opener: openerCommand,
  front: frontCommand,
  offline: offlineCommand,
  doctor: doctorCommand,
  "init-deck": initDeckCommand,
  new: newCommand,
  patch: patchCommand,
  show: showCommand,
  override: overrideCommand,
  brand: brandCommand,
  slide: slideCommand,
  undo: (args) => undoCommand(args, "undo"),
  redo: (args) => undoCommand(args, "redo"),
  shape: shapeCommand,
  block: blockCommand,
  slot: slotCommand,
  text: textCommand,
  link: linkCommand,
  cite: citeCommand,
  prompt: promptCommand,
  layouts: layoutsCommand,
  vocab: vocabCommand,
  check: checkCommand,
  fits: fitsCommand,
  pdf: pdfCommand,
  pptx: pptxCommand,
  deck: deckCommand,
  shot: shotCommand,
  pack: packCommand,
  ack: ackCommand,
  codes: codesCommand,
  status: statusCommand,
  viewing: viewingCommand,
  watch: eventWatchCommand,
  skill: skillCommand,
  quickstart: quickstartCommand,
  queue: queueCommand,
  comments: commentsCommand,
  comment: commentCommand,
  inbox: inboxCommand,
  review: reviewCommand,
  ask: askCommand,
  answers: answersCommand,
  "run-hook": runHookCommand,
  hook: hookCommand,
  trace: traceCommand,
  box: boxCommand,
  py: pyCommand,
  folder: folderCommand,
};

/**
 * One usage string per command, shown by `folio <command> --help` (exit 0).
 * The same text the command prints when its arguments are wrong.
 */
export const USAGES: Record<string, string> = {
  serve: "usage: folio serve [workspace|deck] [--port N] [--expose] [--open]\n  serve every deck of the workspace; the port is held across restarts; --open asks VS Code to forward it",
  stop: "usage: folio stop [workspace]\n  stop the workspace's server and wait until it is gone",
  restart: "usage: folio restart [workspace]\n  reload the app behind the running server's port; the port never closes",
  open: "usage: folio open [deck]\n  ask VS Code to forward the server's port and open the deck (or the list) on the user's machine",
  connect: CONNECT_USAGE,
  opener: OPENER_USAGE,
  front: FRONT_USAGE,
  offline: OFFLINE_USAGE,
  doctor: "usage: folio doctor [path] [--json]\n  check this machine: Node, web build, Chromium, Python and matplotlib, workspace, port; each failure with the command that fixes it (exit 1)",
  "init-deck": "usage: folio init-deck <dir> [--template PACK@V] [--title T]\n  create a deck; without --template, the built-in pack plain@1",
  new: "usage: folio new <deck> --template LAYOUT [--props FILE|-] [--after ID] [--worker NAME]",
  patch: "usage: folio patch <deck>/<id> <patch.json|-> [--rev R] [--worker NAME]\n  apply an RFC 6902 patch (exit 3 on a stale rev)",
  show: "usage: folio show <deck>/<id>\n  print a slide and its revision",
  override: "usage: folio override <deck>/<id> [PATH=JSON ...] [--clear PATH] [--clear-all]\n  read, set or clear the slide's overrides of its template",
  brand: "usage: folio brand <deck> [PATH=JSON ...] [--clear PATH] [--clear-all]\n  read, set or clear the deck's brand override of its pack's colours, fonts and logo",
  slide: "usage: folio slide rm <deck> <id>[,<id>...]\n       folio slide restore <deck> <id>\n       folio slide move <deck> <id> (--to N | --after ID | --before ID)\n       folio slide dup <deck> <id> [--after ID]\n       folio slide list <deck> [--json]\n       folio slide promote <deck> <slide> (--as NAME [--keep-slide] | --into-layout --all-slides)",
  undo: "usage: folio undo <deck>\n  undo the user's last deck write",
  redo: "usage: folio redo <deck>\n  redo the user's last deck write",
  shape: "usage: folio shape add <deck>/<id> rect|ellipse|circle|arrow|line --box x,y,w,h [--from x,y --to x,y] [--fill C] [--stroke C] [--text T] [--style S]\n       folio shape rm <deck>/<id> shape:a",
  block: "usage: folio block add <deck>/<id> --style S --box x,y,w,h [--text T | --code-file F --language L] [--columns N]\n       folio block rm <deck>/<id> block:a",
  slot: "usage: folio slot rm <deck>/<id> <slot>\n       folio slot restore <deck>/<id> <slot>\n       folio slot list <deck>/<id> [--json]\n  remove a slot of the slide's layout from this slide (nothing is drawn or checked for it), put it back, or list the slots with the removed ones marked",
  text: "usage: folio text add <deck>/<id> --box x,y,w,h [--text T] [--size PT] [--font F] [--color C] [--fill C] [--border C]\n       folio text rm <deck>/<id> text:a",
  link: "usage: folio link <deck>/<slide> <slot> [--to sNNN|URL] [--clear] [--rev R] [--worker NAME] [--json]\n  read, set or clear a slot's whole-slot link (a slide id or a URL); inline links are written in the text with [text](#sNNN) or [text](https://...)",
  cite: "usage: folio cite <DOI|doi.org address|arXiv id> ... [--json]\n  a paper's short reference as slide markup, linked to its DOI, e.g. [Evans et al., Sci. Adv. 8, eade1473 (2022)](https://doi.org/...)",
  prompt: "usage: folio prompt <deck>\n  print the agent instructions for the deck's pack, and its vocabulary bank",
  layouts: "usage: folio layouts <deck> [--json] [LAYOUT ...]\n  every layout of the deck's pack: slide size, each slot's box in pt, role and limits",
  vocab: "usage: folio vocab show <deck> [--resolved] [--json]\n       folio vocab init <deck> [--from <deck|pack>]\n       folio vocab inherit <deck> <deck|pack>\n       folio vocab import <deck> <file.md|deck|pack>\n       folio vocab add <deck> --use T --never \"a, b\" [--quote Q] [--slide sNNN]\n       folio vocab edit <deck> --use T [--never \"a, b\"] [--quote Q]\n       folio vocab edits <deck> [--since DATE] [--json]\n       folio vocab export <deck>",
  check: "usage: folio check <deck> [--json|--sarif|--format github]\n  render headless and list every warning (exit 0)",
  fits: "usage: folio fits <deck>/<id> [--json] [--timeout S]\n  render the slide once per layout and list which layouts its content fits (no FOLIO-OVF) and how far over elsewhere",
  pdf: "usage: folio pdf <deck> [--out F] [--wait S] [--slides ..]\n  wait for hook figures, then write the PDF",
  pptx: "usage: folio pptx <deck> [--out F] [--slides ids]\n  write editable PowerPoint slides; report picture approximations",
  deck: "usage: folio deck archive <deck> | folio deck unarchive <deck> | folio deck page-numbers <deck> on|off [--position P] | folio deck export <deck> [--out FILE.folio.zip | --dir DIR] [--with-comments] [--without-cache] [--include-raw] [--pdf] | folio deck import <file.folio.zip> [--into WORKSPACE] [--name NAME] [--pack-as NAME]",
  shot: "usage: folio shot <deck> [--slides s001,s010-s020] [--pages 1-10,42] [--changed] [--warned [--notes]] [--out DIR] [--width PX] [--sheet] [--per-sheet N] [--marks] [--drafts] [--wait S] [--json]\n  one PNG per slide in <deck>/.shots/ (960 px)",
  pack: "usage: folio pack guide | schema | check <dir> | import <file.pptx> --name <pack> [--from-slides] | import <dir|git-url> [--into WORKSPACE] | merge <src> <dst> [--layouts a,b] [--rename a=b] | edit <pack> layout add|rename|remove ... | edit <pack> set <path>=<json> | export <pack|deck> [--out DIR] [--zip F] [--pptx F]",
  ack: "usage: folio ack <warning-id> --reason R [--until DATE]\n  acknowledge a warning (it expires and lapses when it changes)",
  codes: "usage: folio codes\n  every warning code, as Markdown",
  status: "usage: folio status [path] [--json]\n  open comments, counts and stored warnings, no rendering",
  viewing: "usage: folio viewing [path] [--json] [--wait-change [--since V]] [--timeout S]\n  the deck, slide and selection open in the editor now",
  watch: "usage: folio watch [path] [--deck D] [--for comments,answers,viewing] [--since TIME] [--once] [--timeout S] [--json]\n  one line per comment, thread message, reopen, hold or answer from the user",
  skill: "usage: folio skill [TOPIC | all] | show | install [--project | --user] [--force]\n  what an agent needs to use folio: the start and its list of topics, one topic, or everything;\n  show prints SKILL.md as it stands, install (optional) copies the folder to .claude/skills/folio-deck/",
  quickstart: "usage: folio quickstart\n  a worked example: init-deck, slides with a picture and a table, shot, check, pptx",
  queue: "usage: folio queue [path] [--json] | folio queue resume <hook>\n  hook jobs running, queued, paused and failed; queue resume re-arms a paused hook",
  comments: "usage: folio comments <deck> [--json] [--all]\n  open comments: slots, thread, turn, screenshot paths",
  comment: "usage: folio comment next [--worker W] | search \"QUERY\" [--deck D] [--slide S] [--slot X] [--status S[,S]] [--author A] [--since DATE] [--limit N] [--json] | show <cid> [--json] | reshoot <cid>|--all [--force] | reply <cid> \"text\" [--answered] [--attach F] | answered <cid> | assign <cid> <worker> | follow|unfollow <cid> [--worker W] | watch <cid>|--following [--until-reply] [--timeout S] | resolve <cid>...|--deck D --user-asked",
  inbox: "usage: folio inbox [--deck D] [--status open|queue|progress|your-turn|held|done] [--kind comment|review|all] [--json]\n  the board as a list (`review` is the old name of your-turn)",
  review: "usage: folio review add <deck> --worker W [--slide sNNN] [--region x,y,w,h] \"text with @s012 cites\" | -\n       folio review list <deck> [--json] [--all]\n  an agent's review: you speak first, @sNNN cites a page; it lands in the user's Your turn",
  ask: "usage: folio ask <deck> [--comment C] [--file q.json] [--worker W] | folio ask --withdraw <id>\n  ask the user a questionnaire in comment C's chat",
  answers: "usage: folio answers [<deck>] <id> [--wait] [--timeout S]\n  the answers as JSON; --wait blocks until the user submits",
  "run-hook": "usage: folio run-hook <deck>/<slide>/<slot> | folio run-hook <deck>/<slide> <slot>\n  run one hook in the foreground, full output",
  hook: "usage: folio hook list | show <pack>/<hook> [--json] | run <pack>/<hook> --inputs F|- --size W,H [--unit pt|mm|in] [--dpi N] [--format png|svg|pdf] --out FILE [--deck D] [--fresh] [--json]",
  trace: "usage: folio trace <deck>/<slide> <slot> [--json]\n  what made the slot's figure, and the line that makes it again",
  box: "usage: folio box <deck>/<slide> <slot> [--json]\n  the slot's box now in pt and inches: draw a script's figure at it",
  py: "usage: folio py <script.py> [args]\n  run a script with the workspace's Python and folio_hook importable",
  folder: "usage: folio folder create <name>\n       folio folder list [--json]\n       folio folder move <deck> --into <name> | --out\n  a folder is a directory under decks/ that holds decks; move renames the deck's directory, token unchanged",
};

/**
 * The usage text for one command, or the full usage when unknown.
 *
 * @param name - the command name.
 * @returns the command's usage.
 */
export function usageFor(name: string): string {
  return USAGES[name] ?? usage();
}

/**
 * The usage text.
 *
 * @returns one line per command.
 */
export function usage(): string {
  return [
    "usage: folio <command> [options]",
    SKILL_FIRST,
    "",
    "  (no command)                                   in a terminal: open the deck list, starting the server in the background;",
    "                                                 outside a workspace, the default one ($FOLIO_HOME, ~/Documents/folio)",
    "  stop [workspace]                               stop the workspace's server and wait until it is gone",
    "  doctor [path] [--json]                         check this machine: Node, web build, Chromium, Python and matplotlib,",
    "                                                 workspace, port; each failure with the command that fixes it (exit 1)",
    "  serve [workspace|deck] [--port N] [--expose] [--open]  serve every deck of the workspace; the port is held",
    "                                                 across restarts; --open asks VS Code to forward it and open the deck list",
    "  restart [workspace]                            reload the app behind the running server's port; the port never closes",
    "  open [deck]                                    open the deck (or the list) on the user's machine: in a plain ssh terminal",
    "                                                 through folio opener at once, in a VS Code terminal through VS Code;",
    "                                                 exit 1 with the manual step when neither opens it",
    "  connect <ssh-host> [workspace] [--local-port N] [--no-open]  on your own machine: start or find folio on the ssh",
    "                                                 host, forward its port here and open the deck list; Ctrl-C closes it",
    "  opener [--port N] | opener setup <ssh-host>     on your own machine: open the browser when folio on the ssh host",
    "                                                 asks through your ssh session (setup shares the secret, prints ssh config)",
    "  init-deck <dir> [--template PACK@V] [--title T]  create a deck; without --template, the built-in pack plain@1",
    "  new <deck> --template LAYOUT [--props FILE|-] [--after ID] [--worker W]",
    "                                                 add a slide with the next free id, filled from --props {slot: content} in one write",
    "  layouts <deck> [--json] [LAYOUT ...]           every layout of the deck's pack: slide size, each slot's box in pt, role and limits",
    "  patch <deck>/<id> <patch.json|-> [--rev R]     apply an RFC 6902 patch (exit 3 on a stale rev)",
    "  show <deck>/<id>                               print a slide and its revision",
    "  override <deck>/<id> [PATH=JSON ...] [--clear PATH] [--clear-all]  read, set or clear the slide's overrides of its template",
    "  slide rm <deck> <id>[,<id>...]                 archive slides (never deleted; moved to slides/.archive/<date>/)",
    "  slide restore <deck> <id>                      restore the newest archived copy at its old place",
    "  undo <deck> | redo <deck>                      undo or redo the user's last deck write",
    "  slide move <deck> <id> --to N | --after ID | --before ID  reorder one slide",
    "  slide dup <deck> <id> [--after ID]             duplicate a slide, by default right after itself",
    "  slide list <deck> [--json]                     id, layout, title text and findings, in presentation order",
    "  slide promote <deck> <id> --as NAME [--keep-slide]  save the slide's overrides as a new layout of the pack",
    "  slide promote <deck> <id> --into-layout --all-slides  apply them to the slide's layout, for every slide using it",
    "  shape add <deck>/<id> rect|ellipse|circle|arrow|line --box x,y,w,h [--from x,y --to x,y] [--fill C] [--stroke C] [--text T] [--style S]",
    "                                                 add the next free shape:<letter> slot and its shape in one write; prints the slot",
    "  shape rm <deck>/<id> shape:a                   remove a shape: its added slot and its content",
    "  block add <deck>/<id> --style S --box x,y,w,h [--text T | --code-file F --language L] [--columns N]",
    "                                                 add the next free block:<letter> slot (a text box or code block) in one write; prints the slot",
    "  block rm <deck>/<id> block:a                   remove a block: its added slot and its content",
    "  slot rm <deck>/<id> <slot>                     remove a slot of the layout from this slide (undo with folio undo or slot restore)",
    "  slot restore <deck>/<id> <slot>                put a removed slot back",
    "  slot list <deck>/<id>                          the slide's slots, removed ones marked",
    "  text add <deck>/<id> --box x,y,w,h [--text T] [--size PT] [--font F] [--color C] [--fill C] [--border C]",
    "                                                 add the next free text:<letter> box (a body text slot) in one write; prints the slot",
    "  text rm <deck>/<id> text:a                     remove a text box: its added slot and its words",
    "  link <deck>/<slide> <slot> [--to sNNN|URL] [--clear]  read, set or clear a slot's whole-slot link; inline links in text are",
    "                                                 [text](#sNNN) for a slide or [text](https://...) for a URL",
    "  prompt <deck>                                  print the agent instructions for the deck's pack, and its vocabulary bank",
    "  vocab show <deck> [--resolved] [--json]        the deck's vocabulary bank: its files, its own words; --resolved the effective bank by origin",
    "  vocab init <deck> [--from <deck|pack>]         make decks/<deck>/vocabulary.md inheriting the pack's bank, or a copy of another bank",
    "  vocab inherit <deck> <deck|pack>               add a bank to what the deck's bank inherits (nearest first)",
    "  vocab import <deck> <file.md|deck|pack>        merge words and section lines in; duplicates skipped, conflicts named",
    "  vocab add <deck> --use T --never \"a, b\" [--quote Q] [--slide sNNN]  add a word row dated today",
    "  vocab edit <deck> --use T [--never \"a, b\"] [--quote Q]  rewrite the deck's own row's words in place",
    "  vocab edits <deck> [--since DATE] [--json]     the user's text rewrites recorded by the editor, oldest first",
    "  vocab export <deck>                            the resolved bank as one text block for an agent's brief",
    "  check <deck> [--json|--sarif|--format github]  render headless and list every warning (exit 0)",
    "  fits <deck>/<id> [--json] [--timeout S]        render the slide once per layout and list which layouts its",
    "                                                 content fits (no FOLIO-OVF) and how far over elsewhere",
    "  pdf <deck> [--out F] [--wait S] [--slides ..]  wait for hook figures, then write the PDF",
    "  pptx <deck> [--out F] [--slides ids]          write editable PowerPoint slides; report picture approximations",
    "  deck export <deck> [--out F | --dir D] [--with-comments] [--without-cache] [--include-raw] [--pdf]",
    "                                                 one <deck>.folio.zip: the deck, its pack, the hook cache (figures show without",
    "                                                 Python), manifest.json (every page's layout, title, slots; warnings; sha256 per file)",
    "  deck archive <deck> | deck unarchive <deck>    hide a deck from the landing page, or bring it back (deck.json archived flag)",
    "  deck page-numbers <deck> on|off [--position P]  show the pack's page numbers on every shown slide, or hide them;",
    "                                                 --position moves them to another corner without editing the pack",
    "  deck import <file.folio.zip> [--into WS] [--name N] [--pack-as P]  verify every sha256, then install the deck and its pack",
    "  shot <deck> [--slides s001,s010-s020] [--pages 1-10,42] [--changed] [--warned [--notes]] [--out DIR] [--width PX]",
    "       [--sheet] [--per-sheet N] [--marks] [--drafts] [--wait S] [--json]",
    "                                                 one PNG per slide in <deck>/.shots/ (960 px); --changed only slides changed since",
    "                                                 the last shot; --warned only slides with warnings or errors; --sheet adds",
    "                                                 sheet-1.png, ... (12 slides each) labelled with layout and findings;",
    "                                                 --marks outlines slots and their findings; --drafts (or --marks) shows the user's drafts",
    "  status [path] [--json]                         open comments, counts and stored warnings, no rendering",
    "  viewing [path] [--json] [--wait-change [--since V]] [--timeout S]  the deck, slide and selection open in the editor now,",
    "                                                 most recently active visible tab first; --wait-change waits for the next change,",
    "                                                 or the first after --since V (the version --json gave); exit 4 at --timeout",
    "  watch [path] [--deck D] [--for comments,answers,viewing] [--since TIME] [--once] [--timeout S] [--json]",
    "                                                 one line per comment, thread message, reopen, hold or answer from the user,",
    "                                                 never an agent's own; runs until killed; --once exits 0 after the first line;",
    "                                                 --since TIME (a line's first field) prints what came after it first; exit 4 at --timeout",
    "  skill [TOPIC | all]                            what an agent needs to use folio: the start and its topics, one topic, or everything",
    "  skill show | install [--project | --user] [--force]  SKILL.md as it stands, or (optional) its folder copied to .claude/skills/folio-deck/",
    "  quickstart                                     a worked example: init-deck, slides with a picture and a table, shot, check, pptx",
    "  comments <deck> [--json] [--all]               open comments: slots, thread, turn, screenshot paths",
    "  comment reply <cid> \"text\" [--attach F]...   reply as --worker W (default agent); --answered marks it done",
    "  comment next [--worker W]                      claim the top card of the queue and print it",
    "  comment search \"QUERY\" [--deck D] [--slide S] [--slot X] [--status S[,S]] [--author A] [--since DATE] [--limit N] [--json]",
    "                                                 search every comment, any status, the whole chat and file names",
    "  comment show <cid> [--json]                    a comment's whole chat, archived or not",
    "  comment reshoot <cid>|--all [path] [--force]   re-take screenshots without the selection border",
    "  comment follow|unfollow <cid> [--worker W]     follow a comment's chat",
    "  comment watch <cid>|--following [--until-reply] [--timeout S]  print new messages as JSON lines",
    "  comment answered <cid> | assign <cid> <worker> mark done for the user (Your turn), or take a comment",
    "  comment resolve <cid>...|--deck D --user-asked  resolve as the user, only when the user told you to",
    "  inbox [--deck D] [--status open|queue|progress|your-turn|held|done] [--kind comment|review|all] [--json]  the board as a list",
    "  review add <deck> --worker W [--slide S] [--region x,y,w,h] \"text\"|-  write a review the user reads first; @s012 cites a page",
    "  review list <deck> [--json] [--all]            the deck's reviews, grouped by agent, with their pages",
    "  ask <deck> [--comment C] [--file q.json] [--worker W]  ask the user a questionnaire in comment C's chat (a new",
    "                                                 conversation without --comment; stdin without --file); prints its id",
    "  ask --withdraw <id>                            withdraw a questionnaire that no longer matters",
    "  answers [<deck>] <id> [--wait] [--timeout S]   the answers as JSON; --wait blocks until the user submits",
    "  queue [path] [--json]                          hook jobs running, queued, paused and failed",
    "  queue resume <hook>                            re-arm a paused hook",
    "  run-hook <deck>/<slide>/<slot> | <deck>/<slide> <slot>  run one hook in the foreground, full output",
    "  hook list | show <pack>/<hook> [--json]        a pack's hooks: inputs schema, example, how to run one",
    "  hook run <pack>/<hook> --inputs F|- --size W,H [--unit pt|mm|in] [--dpi N] [--format png|svg|pdf] --out FILE [--deck D] [--fresh] [--json]",
    "                                                 call a hook without a deck; --inputs may be a trace record",
    "  trace <deck>/<slide> <slot> [--json]           what made the slot's figure, and the line that makes it again",
    "  box <deck>/<slide> <slot> [--json]             the slot's box now in pt and inches: draw a script's figure at it",
    "  py <script.py> [args]                          run a script with the workspace's Python and folio_hook importable",
    "  folder create <name>                           a directory under decks/ that holds decks",
    "  folder list [--json]                           every folder with its decks, empty ones included",
    "  folder move <deck> --into <name> | --out       move a deck's folder into or out of a folder, token unchanged",
    "",
    "  ack <warning-id> --reason R [--until DATE]     acknowledge a warning (it expires and lapses when it changes)",
    "  codes                                          every warning code, as Markdown",
    "  pack guide                                     how to turn a pptx into a pack, merge, edit and export: read it first",
    "  pack schema | check <dir>                      the pack.json JSON Schema, or validate a pack folder",
    "  pack import <file.pptx> --name P [--from-slides]  a draft pack from a pptx's master (and slides), with import-report.md",
    "  pack import <dir|git-url> [--into WS]          validate and install a pack folder into a workspace; without",
    "                                                 --into, the workspace around the cwd must already exist",
    "  pack merge <src> <dst> [--layouts a,b] [--rename a=b]  copy layouts and what they use; clashes refused",
    "  pack edit <pack> layout add|rename|remove ... | set <path>=<json>  scripted edits; decks protected, version kept or bumped",
    "  pack export <pack|deck> [--out DIR] [--zip F] [--pptx F]  a folder, a zip, or a pptx whose master reproduces the pack",
    "",
    "  report flags: --all (include acknowledged), --max-warnings N, --fail-on new (exit 1 when exceeded)",
    "",
  ].join("\n");
}
