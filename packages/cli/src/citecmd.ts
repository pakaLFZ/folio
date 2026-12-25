/**
 * `folio cite <DOI> ... [--json]`: a paper's short reference as slide markup, for a caption or a reference line (spec/slides/references.md).
 */
import { parseArgs } from "node:util";
import { referenceOf, type Reference } from "@folio/server";

const USAGE = "usage: folio cite <DOI|doi.org address|arXiv id> ... [--json]";

export async function citeCommand(args: string[]): Promise<number> {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { json: { type: "boolean" } } });
  if (!positionals.length) throw new Error(USAGE);
  const asked = await Promise.allSettled(positionals.map((paper) => referenceOf(paper)));
  const found: Reference[] = [];
  let failed = 0;
  for (const answer of asked) {
    if (answer.status === "fulfilled") found.push(answer.value);
    else {
      failed += 1;
      process.stderr.write(`${(answer.reason as Error).message}\n`);
    }
  }
  if (values.json) process.stdout.write(`${JSON.stringify(found)}\n`);
  else for (const reference of found) process.stdout.write(`${reference.markup}\n`);
  return failed ? 2 : 0;
}
