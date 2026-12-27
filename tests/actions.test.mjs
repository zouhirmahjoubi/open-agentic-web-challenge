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

test("the page registers the ten actions the manifest lists", () => {
  assert.deepEqual([...actions.keys()].sort(), [
    "analyse_text",
    "compare_documents",
    "extract_facts",
    "forget_document",
    "get_capabilities",
    "get_document_state",
    "read_page",
    "record_citation",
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
    compare_documents: "read",
    record_fact: "write",
    record_citation: "write",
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

test("comparison needs both slots, and says which one is empty", () => {
  App.page.forget({ document: "B" });
  App.page.loadSample("invoice", "A");
  const one = actions.get("compare_documents").execute({});
  assert.equal(one.ok, false);
  assert.match(one.reason, /second one|Only one document/);
});

test("comparison aligns the two documents field by field, with both pages", () => {
  App.page.loadSample("invoice", "A");
  App.page.loadSample("contract", "B");
  const compared = actions.get("compare_documents").execute({});
  assert.equal(compared.ok, true);
  assert.equal(compared.a.pages, 2);
  assert.equal(compared.b.pages, 3);
  const totals = compared.rows.filter((row) => row.name === "total");
  assert.ok(totals.length >= 1);
  assert.equal(totals[0].a.value, "1 728,00");
  assert.equal(totals[0].b.value, "24 000,00");
  assert.equal(totals[0].differs, true);
  const issued = compared.rows.find((row) => row.name === "issue_date");
  assert.equal(issued.a.value, "12/01/2027");
  assert.equal(issued.b.value, "03/02/2027");
  assert.equal(issued.a.page, 1);
  assert.equal(issued.b.page, 1);
});

test("a field only one document states is marked, not treated as equal", () => {
  App.page.loadSample("invoice", "A");
  App.page.loadSample("contract", "B");
  const compared = actions.get("compare_documents").execute({});
  const onlyOne = compared.rows.filter((row) => row.onlyIn);
  assert.ok(onlyOne.length >= 1);
  for (const row of onlyOne) {
    assert.ok(row.a === null || row.b === null);
    assert.equal(row.differs, true);
  }
});

test("each document is read and searched on its own", () => {
  App.page.loadSample("invoice", "A");
  App.page.loadSample("ticket", "B");
  const fromB = actions.get("search_document").execute({ query: "refund", document: "B" });
  assert.equal(fromB.slot, "B");
  assert.equal(fromB.matches[0].page, 2);
  const factsB = actions.get("extract_facts").execute({ document: "B" });
  assert.equal(factsB.slot, "B");
  assert.ok(factsB.fields.some((field) => field.name === "total" && field.value.includes("500")));
});

test("a citation is refused when the document does not hold the quote", () => {
  App.page.loadSample("invoice", "A");
  const wrong = actions.get("record_citation").execute({ page: 1, quote: "the buyer may cancel within thirty days" });
  assert.equal(wrong.ok, false);
  assert.match(wrong.reason, /not in the document word for word/);
  assert.equal(App.page.readState().citations.length, 0);
});

test("a citation with the wrong page is refused and told the right page", () => {
  App.page.loadSample("invoice", "A");
  const moved = actions.get("record_citation").execute({ page: 1, quote: "Payment is due within 30 days of the invoice date." });
  assert.equal(moved.ok, false);
  assert.equal(moved.suggestion.page, 2);
  assert.match(moved.reason, /page 2/);
});

test("a citation that the page holds is recorded as data", () => {
  App.page.loadSample("invoice", "A");
  const good = actions.get("record_citation").execute({ page: 1, quote: "Total ......... 1 728,00 EUR" });
  assert.equal(good.ok, true);
  assert.equal(good.citation.page, 1);
  assert.equal(good.citation.document, "A");
  assert.equal(good.citation.verified, true);
  const state = actions.get("get_document_state").execute({});
  assert.equal(state.citations.length, 1);
  assert.equal(state.citations[0].quote, "Total ......... 1 728,00 EUR");
});

test("an ellipsis quote is checked part by part on the same page", () => {
  App.page.loadSample("invoice", "A");
  const joined = actions.get("record_citation").execute({ page: 1, quote: "Invoice No: INV-2027-0142 ... Due date: 15/02/2027" });
  assert.equal(joined.ok, true);
});

test("a quote of a few words is refused as too short to prove anything", () => {
  App.page.loadSample("invoice", "A");
  const short = actions.get("record_citation").execute({ page: 1, quote: "Total" });
  assert.equal(short.ok, false);
  assert.match(short.reason, /too short/);
});

test("a recorded fact can carry its verified quote", () => {
  App.page.loadSample("invoice", "A");
  const refused = actions.get("record_fact").execute({ name: "total", value: "1 700,00", page: 1, quote: "Total ......... 1 700,00" });
  assert.equal(refused.ok, false);
  const recorded = actions.get("record_fact").execute({ name: "total", value: "1 728,00", page: 1, quote: "Total ......... 1 728,00 EUR" });
  assert.equal(recorded.ok, true);
  assert.equal(recorded.fact.quote, "Total ......... 1 728,00 EUR");
});

test("the capability read publishes the answer contract", () => {
  const catalog = actions.get("get_capabilities").execute({});
  assert.equal(catalog.network, "paper_agent");
  assert.deepEqual(Object.keys(catalog.answerContract), [
    "answer", "value", "not_found", "confidence", "citations",
  ]);
});
