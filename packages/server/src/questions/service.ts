/**
 * Questionnaires an agent asks the user: one file per questionnaire,
 * `questions/<id>.json` in the deck. An agent posts and withdraws; only the
 * user answers. Every change is a `question.posted`, `question.answered` or
 * `question.withdrawn` event on the deck's stream. Nothing is deleted: a
 * withdrawn questionnaire keeps its file and an edit keeps the earlier round.
 */
import { randomBytes } from "node:crypto";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { checkAnswers, checkQuestionnaire, newQuestionId, withAnswers, type AnswerValue, type Questionnaire } from "@folio/core";
import type { FolioApp } from "../app.js";
import type { DeckStore } from "../deckstore.js";
import { atomicWrite, formatJson, readJson } from "../fsutil.js";

/** A refusal with its HTTP status and one line per problem. */
export class QuestionError extends Error {
  constructor(readonly status: number, readonly problems: string[]) {
    super(problems.join("\n"));
  }
}

/** The questions folder of a deck. */
export function questionsDir(store: DeckStore): string {
  return join(store.dir, "questions");
}

/** Read one questionnaire, or null. */
export function readQuestion(store: DeckStore, id: string): Questionnaire | null {
  if (!/^[A-Za-z0-9_-]+$/.test(id)) return null;
  return readJson<Questionnaire | null>(join(questionsDir(store), `${id}.json`), null);
}

/** Every questionnaire of a deck, oldest first. */
export function listQuestions(store: DeckStore): Questionnaire[] {
  const dir = questionsDir(store);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => readJson<Questionnaire | null>(join(dir, f), null))
    .filter((q): q is Questionnaire => !!q)
    .sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
}

export class QuestionService {
  constructor(private readonly app: FolioApp, readonly user = app.config.user) {}

  /**
   * Post a questionnaire.
   *
   * @param input - the parsed JSON an agent sent.
   * @param asker - the worker posting it, used when the input names no asker.
   * @returns the stored record. Throws a 422 QuestionError naming each problem.
   */
  ask(store: DeckStore, input: unknown, asker: string): Questionnaire {
    const checked = checkQuestionnaire(input);
    if (!checked.ok) throw new QuestionError(422, checked.problems);
    const value = checked.value;
    if (value.slide && !store.readSlide(value.slide)) throw new QuestionError(422, [`slide: ${value.slide} is not a slide of ${store.deck.title}; give one of ${store.slideIds().join(", ")} or leave it out`]);
    const now = new Date().toISOString();
    const q: Questionnaire = { ...value, id: newQuestionId(Date.now(), randomBytes(2).toString("hex")), deck: store.token, asker: value.asker ?? asker, status: "open", answers: null, history: [], createdAt: now, updatedAt: now };
    return this.write(store, q, "question.posted");
  }

  /**
   * Record the user's answers; a second submission is the next round.
   *
   * @param by - who answers; only the user may.
   * @returns the answered record. Throws a QuestionError: 403 for a worker,
   *   404 when missing, 409 when withdrawn, 422 naming each refused answer.
   */
  answer(store: DeckStore, id: string, values: Record<string, AnswerValue>, by: string): Questionnaire {
    if (by !== this.user) throw new QuestionError(403, [`only the user answers a questionnaire; ${by} may read the answers with folio answers`]);
    const q = this.read(store, id);
    if (q.status === "withdrawn") throw new QuestionError(409, [`${id} was withdrawn by ${q.asker}; it takes no answers`]);
    if (typeof values !== "object" || values === null || Array.isArray(values)) throw new QuestionError(422, ['answers: give {"answers": {"<question id>": <value>}}']);
    const refused = checkAnswers(q.questions, values);
    if (refused.length) throw new QuestionError(422, refused.map((r) => `answers.${r.id}: ${r.prompt} ${r.problem}`));
    return this.write(store, withAnswers(q, values, by, new Date().toISOString()), "question.answered");
  }

  /** Withdraw a questionnaire; its file stays. */
  withdraw(store: DeckStore, id: string): Questionnaire {
    const q = this.read(store, id);
    if (q.status === "withdrawn") return q;
    return this.write(store, { ...q, status: "withdrawn", updatedAt: new Date().toISOString() }, "question.withdrawn");
  }

  private read(store: DeckStore, id: string): Questionnaire {
    const q = readQuestion(store, id);
    if (!q) throw new QuestionError(404, [`no questionnaire ${id} in ${store.deck.title}`]);
    return q;
  }

  private write(store: DeckStore, q: Questionnaire, event: string): Questionnaire {
    atomicWrite(join(questionsDir(store), `${q.id}.json`), formatJson(q));
    this.app.emit(store.token, event, { question: q });
    return q;
  }
}
