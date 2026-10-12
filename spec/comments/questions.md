# Comments: questionnaires an agent asks the user

## Demand

- "Design a questionnaire like layout with single or multiple choices and
  input box thing so that agent can ask user to fill them up for user to
  answer questions" *(user, 2026-10-13)*
- Read as a channel for agents to ask the user, not slide content: an agent
  working on a deck posts a questionnaire, the user fills it in the editor,
  and the agent reads the answers. It is built on the comment and inbox
  machinery: one file per record, the event stream, the CLI. *(brief,
  2026-10-13)*

## Behaviour

### The record

- One questionnaire is one file, `decks/<deck>/questions/<id>.json`, so
  parallel agents and the user never share a file. The id is `q` followed by
  base-36 time and a random part (it sorts by time).
- Fields: `id`, `deck`, `title`, optional `intro`, optional `slide` and
  `region` (`[x, y, w, h]` in pt, only with `slide`) so it can point at a
  slide, `asker` (the agent's name), `status` (`open`, `answered`,
  `withdrawn`), `questions`, `answers` (null until answered), `history`
  (earlier rounds of answers), `createdAt`, `updatedAt`.
- Each question has an `id` (letters, digits, `-` and `_`, unique in the
  questionnaire), a `prompt`, a `kind` and these optional fields:
  - `single`: radio buttons over `options` (at least two distinct strings);
  - `multi`: checkboxes over `options`, with optional `min` and `max`
    (0 <= min <= max <= the number of choices);
  - `text`: a one-line input, with optional `placeholder`;
  - `long`: a textarea, with optional `placeholder`;
  - `other: true` on `single` or `multi` adds a free-text "Other" choice;
  - `required` (default false);
  - `default`: an option for `single`, a list of options for `multi`, a
    string for `text` and `long`.
- An answer is the value per question id: `single` gives the option string,
  `multi` a list of option strings, `text` and `long` a string. The Other
  choice is `{"other": "the text"}`, in place of the option (single) or as an
  item of the list (multi). An unanswered optional question is left out.
- `answers` is `{by, at, round, values}`: who answered, when, the round
  (1 for the first submission, 2 after one edit, ...) and the values. An
  edit moves the previous answers to `history`; nothing is deleted.
- A schema validates what an agent posts. Every refusal names the field and
  the fix, one line each, e.g. `questions[1].options: a single question
  needs at least two options; give "options": ["...", "..."]`. Unknown keys
  are refused by name, so a misspelt field is caught. The server refuses an
  answer the same way: a missing required question, a value that is not an
  option, Other on a question without `other`, a count outside `min`/`max`.

### Agents

- `folio ask <deck> [--file q.json] [--worker W] [--json]` posts a
  questionnaire, read from the file or from stdin, and prints its id (or the
  record with `--json`). It refuses with the schema's lines and exit 2. It
  goes through the running server when there is one, else writes the file.
- `folio ask --withdraw <id> [--worker W]` withdraws an open or answered
  questionnaire: status `withdrawn`, the file stays.
- `folio answers [<deck>] <id> [--wait] [--timeout S]` prints
  `{id, status, title, answers, questions}` as one JSON line; `answers` is
  null while open. `--wait` blocks until the status is `answered` and then
  prints, through the server's event stream (polling the file once a second
  when no server runs); already answered returns at once. A withdrawal ends
  the wait with exit 5, `--timeout` with exit 4.
- The stream carries `question.posted`, `question.answered` and
  `question.withdrawn` events, each `{question}`, on the deck. A user's edit
  of their answers is a new `question.answered` with the next round.
- HTTP: `GET /<deck>/questions`, `GET /<deck>/questions/<id>`,
  `POST /<deck>/questions` (201, or 422 with the refusal lines in
  `detail` and `problems`), `POST /<deck>/questions/<id>/answers`
  `{answers}` (the user only; a worker is refused with 403),
  `POST /<deck>/questions/<id>/withdraw`.
- `folio_client`: `Deck.ask(questionnaire)`, `Deck.questions()`,
  `Deck.answers(id)`, `Deck.withdraw_question(id)` and
  `Deck.wait_answers(id, timeout)`.
- The agent instructions (`folio prompt`, `catalog.prompt()`) end with a
  section saying `folio ask` exists and when to use it: a decision only the
  user can make (which of two framings, whether a figure is final, a fact
  only they know), never something the agent can find out or decide itself.

### What the user sees

- **Inbox board**: a **Questions** column, first, holds every open
  questionnaire (answered and withdrawn ones leave it). A card shows the
  title, the slide id when it points at one, the age, and "<asker> asks N
  questions". It is not draggable and takes no drop; it has no
  Clear all. Clicking it opens the form in a panel beside the board, where
  the chat panel opens; a modified click opens the editor on its slide with
  the questionnaire open. Board settings carry "Show Questions column".
- **Inbox badge**: the panel's inbox icon counts unread messages plus open
  questionnaires; its label names both ("Inbox, 2 unread, 1 question").
- **Rail**: a slide with an open questionnaire carries a small ink dot at
  its thumbnail's top-left corner ("has an open question"), the mirror of
  the danger dot a warning puts at the top-right.
- **Questions tab** in the editor's panel (icon `MessageCircleQuestionMark`,
  count of open questionnaires): open questionnaires first, then answered,
  then withdrawn, each a hairline card with its title, asker and status.
  Choosing one shows its form in the tab, with a back arrow to the list.
  Opening the editor with `?question=<id>` opens the tab on it.
- **The form** has the title, the intro, and one block per question: the
  prompt (with a quiet "Required" mark), then radios (radix `RadioGroup`),
  checkboxes (radix `Checkbox`), a one-line input or a textarea, all in the
  chrome's type sizes (13 px controls, 12 px labels, 11 px notes), its
  6 px control radius and hairlines, in both themes. Other adds a text
  field that takes focus when Other is chosen.
- **Submit** is the one filled button. It is disabled until every required
  question is answered and every count is within `min`/`max`; until then a
  note under it lists which ("Answer 2 required questions: Framing,
  Figure"). Once the user has changed any answer, each question still
  missing shows its own one-line note ("This question needs an answer");
  a value that breaks a rule (a count outside `min`/`max`) shows its note
  at once. Notes are ink, not danger red: red is spent on the slide.
- **Drafts**: what the user has typed is kept per browser as they type
  (`localStorage` key `folio.question.<deck>.<id>`), so leaving the tab or
  the page and coming back keeps it; submitting clears it.
- **After submitting** the form shows the answers read-only, with who and
  when, and an "Edit answers" button that reopens the form with them filled
  in; submitting again sends round 2 and a new `question.answered` event.
- **Withdrawn** questionnaires show "Withdrawn by <asker>" and their
  questions read-only, with no Submit; the list shows them last.

## Never

- Questionnaires inside a slide or in a comment's thread: they are their own
  records.
- A worker answering a questionnaire: answers are the user's.
- Deleting a questionnaire or an earlier round of answers.
- Polling the server for answers while it runs (`--wait` follows the
  stream).
- Native `<select>` or unstyled browser radios and checkboxes.

## Status

- Not yet run: `e2e/questions.mjs` is written and listed in
  `e2e/run-all.sh`; it runs with the full suite after merge.
- The board's Questions column has no keyboard drag (it does not drag).

## Where it lives

`packages/core/src/questions.ts` (record, schema, `checkQuestionnaire`,
`checkAnswers`, `missingRequired`), `packages/server/src/questions/`
(`service.ts`, `routes.ts`), `packages/server/src/comments/routes.ts`
(`inboxRows` adds the Questions rows), `packages/cli/src/askcmds.ts`,
`packages/cli/src/services.ts` (registers the routes),
`packages/core/src/catalog.ts` (the prompt section),
`packages/web/src/questions/` (`useQuestions.ts`, `QuestionForm.tsx`,
`QuestionFields.tsx`, `QuestionsTab.tsx`, `QuestionPanel.tsx`),
`packages/web/src/ui/field.tsx`, `packages/web/src/ui/choice.tsx`,
`packages/web/src/inbox/BoardColumns.tsx`, `packages/web/src/editor/Rail.tsx`,
`python/folio_client/client.py`.

## Checks

`packages/core/test/questions.test.ts`: each refusal names its field and
fix (missing title, a single question with one option, duplicate ids, an
unknown key, a default not in the options, min above max, a region without
a slide); answers are refused for a missing required question, a value not
among the options, Other where not allowed, and a count outside min/max;
a complete answer passes. `packages/server/test/questions.test.ts`: post,
answer as the user (status answered, round 1, event `question.answered`),
a worker's answer refused, an edit (round 2, history kept), withdraw.
`e2e/questions.mjs` (unrun): an isolated workspace; post through the CLI
and the API; the board shows the Questions column; the editor tab renders
all four kinds; Submit is disabled until the required answers are in;
submit; `folio answers` returns them; `folio answers --wait` started before
the submit resolves on it.
