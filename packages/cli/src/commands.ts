/**
 * The command table and the usage text.
 */
import { initDeckCommand, newCommand, patchCommand, promptCommand, showCommand } from "./deckcmds.js";
import { checkCommand } from "./check.js";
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
  status: statusCommand,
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
    "  status [path] [--json]                         open comments, counts and stored warnings, no rendering",
    "",
    "  report flags: --all (include acknowledged), --max-warnings N, --fail-on new (exit 1 when exceeded)",
    "",
  ].join("\n");
}
