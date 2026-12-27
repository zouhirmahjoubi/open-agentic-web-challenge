// Tests for the document engine and the candidate facts. They run in Node with no DOM:
// both modules are plain JavaScript, which is why the page and the bridge can share them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DocIndex, MAX_CHARS } from "../js/doc-core.js";
import { DocFacts } from "../js/doc-facts.js";
import { SAMPLES, sampleById } from "../js/samples.js";

test("text without page markers is one page", () => {
  const index = DocIndex.fromText("Total: 10 EUR\nDue: 01/02/2027");
  assert.equal(index.pageCount, 1);
  assert.equal(index.pages[0].number, 1);
});

test("a page marker line splits pages, and the marker is not part of the text", () => {
  const index = DocIndex.fromText("--- page 1 ---\nfirst\n--- page 2 ---\nsecond");
  assert.equal(index.pageCount, 2);
  assert.equal(index.pages[1].text, "second");
});

test("a form feed splits pages", () => {
  const index = DocIndex.fromText("first\fsecond");
  assert.equal(index.pageCount, 2);
});

test("pages given separately keep their order", () => {
  const index = DocIndex.fromPages(["one", "two", "three"], { name: "a.pdf", kind: "pdf" });
  assert.deepEqual(index.pages.map((page) => page.number), [1, 2, 3]);
  assert.equal(index.pages[2].text, "three");
});

test("text is capped, so one document cannot exhaust the tab", () => {
  const index = DocIndex.fromText("x".repeat(MAX_CHARS + 5000));
  assert.equal(index.chars, MAX_CHARS);
});

test("search finds the page and quotes the line", () => {
  const index = DocIndex.fromText("--- page 1 ---\nTotal: 120 EUR\n--- page 2 ---\nDue date: 01/02/2027");
  const matches = index.search("due date");
  assert.equal(matches.length, 1);
  assert.equal(matches[0].page, 2);
  assert.match(matches[0].snippet, /Due date/);
});

test("search ranks the page with more of the words first", () => {
  const index = DocIndex.fromText("--- page 1 ---\nlate payment fee\n--- page 2 ---\nlate payment fee per month, late payment interest");
  const matches = index.search("late payment interest");
  assert.equal(matches[0].page, 2);
});

test("search can be limited to one page", () => {
  const index = DocIndex.fromText("--- page 1 ---\ntotal\n--- page 2 ---\ntotal");
  const matches = index.search("total", { page: 2 });
  assert.deepEqual(matches.map((match) => match.page), [2]);
});

test("a quoted phrase ranks the page that holds it above one that holds a word of it", () => {
  const index = DocIndex.fromText("--- page 1 ---\nthe cancellation policy is described below\n--- page 2 ---\nthe cancellation fee is 20%");
  const matches = index.search('"cancellation fee"');
  assert.equal(matches[0].page, 2);
});

test("a rare word outranks a common one, as idf should", () => {
  const index = DocIndex.fromText([
    "--- page 1 ---",
    "payment payment payment payment payment",
    "--- page 2 ---",
    "payment iban MA64 0110 0000",
  ].join("\n"));
  const matches = index.search("payment iban");
  assert.equal(matches[0].page, 2);
});

test("a short passage that matches beats a long one that mentions the word once", () => {
  const long = "Total is discussed in this long paragraph that goes on and on about many things without ever getting to the point of the matter at hand here ".repeat(3);
  const index = DocIndex.fromText(`--- page 1 ---\n${long}\n--- page 2 ---\nTotal ......... 1 728,00 EUR`);
  const matches = index.search("total");
  assert.equal(matches[0].page, 2);
});

test("query words sitting next to each other score above the same words apart", () => {
  const index = DocIndex.fromText([
    "--- page 1 ---",
    "late payment of the invoice",
    "--- page 2 ---",
    "payment terms: late",
  ].join("\n"));
  const matches = index.search("late payment");
  assert.equal(matches[0].page, 1);
});

test("stopwords alone match nothing", () => {
  const index = DocIndex.fromText("the and of the");
  assert.deepEqual(index.search("the and"), []);
});

test("the invoice sample yields its total, due date, parties and items", () => {
  const sample = sampleById("invoice");
  const found = DocFacts.find(DocIndex.fromText(sample.text, { name: "invoice" }));
  const byName = (name) => found.fields.filter((field) => field.name === name);
  assert.equal(byName("total")[0].value, "1 728,00");
  assert.equal(byName("total")[0].page, 1);
  assert.equal(byName("due_date")[0].value, "15/02/2027");
  assert.equal(byName("invoice_number")[0].value, "INV-2027-0142");
  assert.match(byName("party_to")[0].value, /Northwind School/);
  assert.equal(byName("line_item").length, 2);
  assert.equal(found.currency, "EUR");
});

test("a rate is not taken for an amount", () => {
  const found = DocFacts.find(DocIndex.fromText("VAT 20% ......... 288,00 EUR\nTotal ......... 1 728,00 EUR"));
  const tax = found.fields.find((field) => field.name === "tax");
  assert.equal(tax.value, "288,00");
});

test("a line that sums the others is not a line item", () => {
  const found = DocFacts.find(DocIndex.fromText("Subtotal ......... 1 440,00\nVAT 20% ......... 288,00\nTotal ......... 1 728,00"));
  assert.equal(found.fields.filter((field) => field.name === "line_item").length, 0);
});

test("the contract sample states a cancellation term with its page", () => {
  const sample = sampleById("contract");
  const found = DocFacts.find(DocIndex.fromText(sample.text, { name: "contract" }));
  const terms = found.fields.filter((field) => field.name === "term");
  assert.ok(terms.length >= 1);
  assert.equal(terms[0].page, 3);
  assert.ok(terms.some((term) => /terminate|notice/i.test(term.value)));
});

test("what the document does not state is reported as missing", () => {
  const found = DocFacts.find(DocIndex.fromText("Just a note about the weather."));
  assert.ok(found.missing.includes("total"));
  assert.ok(found.missing.includes("due_date"));
});

test("every sample loads, and the three differ", () => {
  assert.equal(SAMPLES.length, 3);
  const ids = SAMPLES.map((sample) => sample.id);
  assert.deepEqual(ids, ["invoice", "contract", "ticket"]);
  for (const sample of SAMPLES) {
    const index = DocIndex.fromText(sample.text, { name: sample.id });
    assert.ok(index.chars > 400, sample.id);
    assert.ok(index.pageCount >= 1, sample.id);
  }
});
