// The pills' only real logic is the hover card's neighbourhood: the quote plus the two
// lines around it, taken from the page's own text. That is what a visitor reads to decide
// whether the citation is real, so it is worth pinning down.
import assert from "node:assert/strict";
import { test } from "node:test";
import { contextLines, CONTEXT_LINES } from "../js/citation-pills.js";

const INVOICE = [
  "FACTURE",
  "Émise le 01/02/2027",
  "Client : Atelier Nord",
  "Total ......... 1 728,00 EUR",
  "Échéance 15/02/2027",
  "Page 1 sur 1",
].join("\n");

test("the quote comes back with two lines either side", () => {
  const context = contextLines(INVOICE, "1 728,00 EUR");
  assert.deepEqual(context.before, ["Émise le 01/02/2027", "Client : Atelier Nord"]);
  assert.equal(context.quote, "Total ......... 1 728,00 EUR");
  assert.deepEqual(context.after, ["Échéance 15/02/2027", "Page 1 sur 1"]);
});

test("the span is configurable and the default is two", () => {
  assert.equal(CONTEXT_LINES, 2);
  const context = contextLines(INVOICE, "1 728,00 EUR", 1);
  assert.deepEqual(context.before, ["Client : Atelier Nord"]);
  assert.deepEqual(context.after, ["Échéance 15/02/2027"]);
});

test("the match ignores case, spacing and curly quotes", () => {
  const page = "Terms\nThe Buyer’s   notice period is thirty (30) days.\nSigned";
  const context = contextLines(page, "the buyer's notice period is thirty (30) days.");
  assert.equal(context.quote, "The Buyer’s notice period is thirty (30) days.");
  assert.deepEqual(context.before, ["Terms"]);
  assert.deepEqual(context.after, ["Signed"]);
});

test("a quote the page does not hold comes back alone, without invented neighbours", () => {
  const context = contextLines(INVOICE, "a sentence that is not on this page");
  assert.deepEqual(context.before, []);
  assert.deepEqual(context.after, []);
  assert.equal(context.quote, "a sentence that is not on this page");
});

test("a quote at the top of the page has no lines before it", () => {
  const context = contextLines(INVOICE, "FACTURE");
  assert.deepEqual(context.before, []);
  assert.deepEqual(context.after, ["Émise le 01/02/2027", "Client : Atelier Nord"]);
});

test("a missing page text is not a crash", () => {
  assert.deepEqual(contextLines("", "anything at all"), { before: [], quote: "anything at all", after: [] });
  assert.deepEqual(contextLines(undefined, undefined), { before: [], quote: "", after: [] });
});
