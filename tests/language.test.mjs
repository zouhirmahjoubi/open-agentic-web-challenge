// The language decides which model reads the page. Getting it wrong reads a page worse
// than the default does, so the rule is: name a language only when it is clearly ahead.
import assert from "node:assert/strict";
import { test } from "node:test";
import { detectLanguage, modelFor, DEFAULT_LANGUAGE } from "../js/language.js";

const ENGLISH = "Invoice INV-2027-0142. The total is due on 15/02/2027 and the amount is paid in full. Terms: the date of this invoice is the date of issue.";

const FRENCH = "Facture n° INV-2027-0142. Le montant total est de 1 728,00 EUR et l'échéance est fixée au 15/02/2027. Les conditions de paiement sont précisées ci-dessous, avec la TVA à 20% pour les prestations.";

const ARABIC = "فاتورة رقم INV-2027-0142. المجموع الإجمالي هو 1 728,00 يورو. التاريخ 15/02/2027. الدفع في أجل ثلاثين يوما من تاريخ الفاتورة.";

test("English is named as English", () => {
  const found = detectLanguage(ENGLISH);
  assert.equal(found.code, "en");
  assert.equal(found.model, "eng");
  assert.equal(found.confident, true);
});

test("French is named as French", () => {
  const found = detectLanguage(FRENCH);
  assert.equal(found.code, "fr");
  assert.equal(found.model, "fra");
  assert.equal(found.confident, true);
});

test("Arabic is named as Arabic", () => {
  const found = detectLanguage(ARABIC);
  assert.equal(found.code, "ar");
  assert.equal(found.model, "ara");
  assert.equal(found.confident, true);
});

test("numbers and punctuation alone name no language", () => {
  const found = detectLanguage("1 728,00 EUR — 15/02/2027 — 20%");
  assert.equal(found.code, DEFAULT_LANGUAGE);
  assert.equal(found.confident, false);
});

test("an empty page is read as the default, and says it is unsure", () => {
  assert.equal(detectLanguage("").code, DEFAULT_LANGUAGE);
  assert.equal(detectLanguage("").confident, false);
  assert.equal(detectLanguage(null).code, DEFAULT_LANGUAGE);
});

test("a short page with one common word is not enough to switch models", () => {
  const found = detectLanguage("Total 1 728,00");
  assert.equal(found.confident, false);
  assert.equal(found.code, DEFAULT_LANGUAGE);
});

test("a language code maps to its model, and anything unknown to English", () => {
  assert.equal(modelFor("fr"), "fra");
  assert.equal(modelFor("ar"), "ara");
  assert.equal(modelFor("en"), "eng");
  assert.equal(modelFor("de"), "eng");
  assert.equal(modelFor(null), "eng");
});
