// Tests for the site actions, which are what the agents actually call. They run in Node:
// app.js touches the DOM only when a browser is present.
import { test } from "node:test";
import assert from "node:assert/strict";
import { App } from "../js/app.js";
import { registerActions } from "../site-actions.js";
import { registerActions as registerBridgeActions } from "../bridge/bridge-actions.js";

/** The action definitions, by name, as the runtime would register them. */
function siteActions() {
  const found = new Map();
  registerActions({ register: (definition) => found.set(definition.name, definition) });
  return found;
}

const actions = siteActions();

test("the page registers the eight actions the manifest lists", () => {
  assert.deepEqual([...actions.keys()].sort(), [
    "analyse_text",
    "extract_facts",
    "forget_document",
    "get_capabilities",
    "get_document_state",
    "read_page",
    "record_fact",
    "search_document",
  ]);
});

test("each action says whether it reads, writes or cannot be undone", () => {
  const effects = {};
  for (const [name, definition] of actions) {
    effects[name] = definition.effect;
  }
  assert.deepEqual(effects, {
    get_document_state: "read",
    search_document: "read",
    read_page: "read",
    extract_facts: "read",
    record_fact: "write",
    forget_document: "irreversible",
    get_capabilities: "read",
    analyse_text: "read",
  });
});

test("the bridge shares only the two stateless reads", () => {
  const shared = new Map();
  registerBridgeActions({ register: (definition) => shared.set(definition.name, definition) });
  assert.deepEqual([...shared.keys()].sort(), ["analyse_text", "get_capabilities"]);
  for (const definition of shared.values()) {
    assert.equal(definition.effect, "read");
    assert.deepEqual(definition.callerOrigins, ["*"]);
    assert.equal(definition.availability, "bridge");
  }
});

test("with no document, the state read still answers and says what to do", () => {
  const page = new App.constructor ? null : null;
  App.page.forget();
  const state = actions.get("get_document_state").execute({});
  assert.equal(state.ok, true);
  assert.equal(state.document, null);
  assert.match(state.note, /No document/);
});

test("the sample invoice loads, and the state read describes it", () => {
  const loaded = App.page.loadSample("invoice");
  assert.equal(loaded.ok, true);
  const state = actions.get("get_document_state").execute({});
  assert.equal(state.document.name, "Sample invoice");
  assert.equal(state.document.pages, 2);
  assert.equal(state.document.source, "sample");
});

test("search returns the page and a passage, and refuses an empty query", () => {
  App.page.loadSample("invoice");
  const found = actions.get("search_document").execute({ query: "due date" });
  assert.equal(found.ok, true);
  assert.ok(found.matches.some((match) => match.page === 1 && /Due date/.test(match.snippet)));
  const refused = actions.get("search_document").execute({ query: "  " });
  assert.equal(refused.ok, false);
  assert.match(refused.reason, /words to look for/);
});

test("reading a page that does not exist is refused, not thrown", () => {
  App.page.loadSample("invoice");
  const missing = actions.get("read_page").execute({ page: 99 });
  assert.equal(missing.ok, false);
  assert.match(missing.reason, /no page 99/);
  const real = actions.get("read_page").execute({ page: 2 });
  assert.equal(real.ok, true);
  assert.match(real.text, /PAYMENT INSTRUCTIONS/);
});

test("extract_facts lists the candidates with pages", () => {
  App.page.loadSample("invoice");
  const found = actions.get("extract_facts").execute({});
  assert.equal(found.ok, true);
  const total = found.fields.find((field) => field.name === "total");
  assert.equal(total.value, "1 728,00");
  assert.equal(total.page, 1);
});

test("a recorded fact is validated and then shown first", () => {
  App.page.loadSample("invoice");
  const refused = actions.get("record_fact").execute({ name: "x", value: "y" });
  assert.equal(refused.ok, false);
  const recorded = actions.get("record_fact").execute({ name: "total", value: "1 700,00 EUR", page: 1 });
  assert.equal(recorded.ok, true);
  assert.equal(App.page.readState().confirmedFacts[0].value, "1 700,00 EUR");
});

test("forgetting wipes the document, and refuses when there is none", () => {
  App.page.loadSample("ticket");
  const forgotten = actions.get("forget_document").execute({});
  assert.equal(forgotten.ok, true);
  assert.equal(App.page.readState().document, null);
  const again = actions.get("forget_document").execute({});
  assert.equal(again.ok, false);
  assert.match(again.reason, /nothing to forget/);
});

test("analyse_text answers a caller with pages and passages, and needs real text", () => {
  const refused = actions.get("analyse_text").execute({ text: "too short" });
  assert.equal(refused.ok, false);
  const text = "--- page 1 ---\nTotal: 1 200,00 EUR\nDue date: 15/02/2027\n--- page 2 ---\nCancellation: 30 days written notice.";
  const answer = actions.get("analyse_text").execute({ text, question: "cancellation notice" });
  assert.equal(answer.ok, true);
  assert.equal(answer.pages, 2);
  assert.equal(answer.fields.find((field) => field.name === "total").page, 1);
  assert.equal(answer.passages[0].page, 2);
});

test("the capability read publishes the answer contract", () => {
  const catalog = actions.get("get_capabilities").execute({});
  assert.equal(catalog.network, "paper_agent");
  assert.deepEqual(Object.keys(catalog.answerContract), [
    "answer", "value", "page", "quote", "not_found", "confidence",
  ]);
});
