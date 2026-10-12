import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { FolioApp } from "../src/app.js";
import type { DeckStore } from "../src/deckstore.js";
import { listQuestions, QuestionError, QuestionService } from "../src/questions/service.js";

/** A service over a temporary deck folder, recording the events it emits. */
function setup() {
  const events: { type: string; data: { question: { id: string; answers: { round: number } | null } } }[] = [];
  const app = { config: { user: "user" }, emit: (_t: string, type: string, data: never) => events.push({ type, data }) } as unknown as FolioApp;
  const store = { dir: mkdtempSync(join(tmpdir(), "folio-q-")), token: "abcd1234", deck: { title: "Deck" }, readSlide: (id: string) => (id === "s001" ? { id } : null), slideIds: () => ["s001"] } as unknown as DeckStore;
  return { service: new QuestionService(app), store, events };
}

const input = { title: "Pick one", slide: "s001", questions: [{ id: "a", prompt: "A or B?", kind: "single", options: ["A", "B"], required: true }] };

const refusal = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return e instanceof QuestionError ? { status: e.status, problems: e.problems } : null;
  }
  return null;
};

describe("QuestionService", () => {
  it("posts one file per questionnaire and emits question.posted", () => {
    const { service, store, events } = setup();
    const q = service.ask(store, input, "w1");
    expect([q.status, q.asker, q.answers]).toEqual(["open", "w1", null]);
    expect(JSON.parse(readFileSync(join(store.dir, "questions", `${q.id}.json`), "utf8")).title).toBe("Pick one");
    expect(events.map((e) => e.type)).toEqual(["question.posted"]);
  });
  it("refuses an unknown slide by name", () => {
    const { service, store } = setup();
    expect(refusal(() => service.ask(store, { ...input, slide: "s999" }, "w1"))).toEqual({ status: 422, problems: ["slide: s999 is not a slide of Deck; give one of s001 or leave it out"] });
  });
  it("takes the user's answers, refuses a worker's and an incomplete one, and keeps rounds", () => {
    const { service, store, events } = setup();
    const q = service.ask(store, input, "w1");
    expect(refusal(() => service.answer(store, q.id, { a: "A" }, "w1"))?.status).toBe(403);
    expect(refusal(() => service.answer(store, q.id, {}, "user"))).toEqual({ status: 422, problems: ["answers.a: A or B? is required"] });
    const first = service.answer(store, q.id, { a: "A" }, "user");
    const second = service.answer(store, q.id, { a: "B" }, "user");
    expect([first.status, first.answers!.round, second.answers!.round, second.history[0]!.values.a]).toEqual(["answered", 1, 2, "A"]);
    expect(events.filter((e) => e.type === "question.answered").map((e) => e.data.question.answers!.round)).toEqual([1, 2]);
  });
  it("withdraws without deleting, and then takes no answers", () => {
    const { service, store, events } = setup();
    const q = service.ask(store, input, "w1");
    expect(service.withdraw(store, q.id).status).toBe("withdrawn");
    expect(listQuestions(store).map((x) => x.status)).toEqual(["withdrawn"]);
    expect(refusal(() => service.answer(store, q.id, { a: "A" }, "user"))?.status).toBe(409);
    expect(events.at(-1)!.type).toBe("question.withdrawn");
  });
});
