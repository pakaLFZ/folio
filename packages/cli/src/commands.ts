/**
 * The command table and the usage text.
 */
import { initDeckCommand, newCommand, patchCommand, promptCommand, showCommand } from "./deckcmds.js";
import { checkCommand } from "./check.js";
import { pdfCommand } from "./pdf.js";
import { commentCommand, commentsCommand, inboxCommand } from "./commentcmds.js";
import { queueCommand, runHookCommand } from "./queuecmds.js";
import { serveCommand } from "./serve.js";
import { statusCommand } from "./status.js";

export type Command = (args: string[]) => Promise<number>;

export const COMMANDS: Record<string, Command> = {
  serve: serveCommand,
  "init-deck": initDeckCommand,
  new: newCommand,
  patch: patchCommand,
  show: showCommand,
  prompt: promptCommand,
  check: checkCommand,
  pdf: pdfCommand,
  status: statusCommand,
  queue: queueCommand,
  comments: commentsCommand,
  comment: commentCommand,
  inbox: inboxCommand,
  "run-hook": runHookCommand,
};

/**
 * The usage text.
 *
 * @returns one line per command.
 */
export function usage(): string {
  return [
    "usage: folio <command> [options]",
    "",
    "  serve [workspace|deck] [--port N] [--expose]   serve every deck of the workspace",
    "  init-deck <dir> --template PACK@V [--title T]  create a deck",
    "  new <deck> --template LAYOUT [--worker W]      add a slide with the next free id",
    "  patch <deck>/<id> <patch.json|-> [--rev R]     apply an RFC 6902 patch (exit 3 on a stale rev)",
    "  show <deck>/<id>                               print a slide and its revision",
    "  prompt <deck>                                  print the agent instructions for the deck's pack",
    "  check <deck> [--json|--sarif|--format github]  render headless and list every warning (exit 0)",
    "  pdf <deck> [--out F] [--wait S] [--slides ..]  wait for hook figures, then write the PDF",
    "  status [path] [--json]                         open comments, counts and stored warnings, no rendering",
    "  comments <deck> [--json] [--all]               open comments: slots, thread, turn, screenshot paths",
    "  comment reply <cid> \"text\" [--attach F]...   reply as --worker W (default agent); --answered marks it done",
    "  comment answered <cid> | assign <cid> <worker> mark done for the user to resolve, or take a comment",
    "  inbox [--deck D] [--status open] [--json]      every comment across the workspace",
    "  queue [path] [--json]                          hook jobs running, queued, paused and failed",
    "  queue resume <hook>                            re-arm a paused hook",
    "  run-hook <deck>/<slide>/<slot>                 run one hook in the foreground, full output",
    "",
    "  report flags: --all (include acknowledged), --max-warnings N, --fail-on new (exit 1 when exceeded)",
    "",
  ].join("\n");
}
