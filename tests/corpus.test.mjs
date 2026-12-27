// J1: a regression set. Ten documents of the shapes this product meets, each with the
// facts a reader must find, the page each is on, a search that must land on the right page,
// and a quote the checker must accept or refuse. If the extractor, the ranking or the quote
// check drifts, one of these breaks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DocIndex } from "../js/doc-core.js";
import { DocFacts } from "../js/doc-facts.js";
import { App } from "../js/app.js";

/** The ten documents, each with what must be true of it. */
const CORPUS = [
  {
    name: "invoice-eur",
    text: `--- page 1 ---
INVOICE
From: Atlas Studio SARL, Casablanca
Bill to: Northwind School, Rabat
Invoice No: INV-2027-0142
Invoice date: 12/01/2027
Due date: 15/02/2027
Design retainer ......... 1 200,00 EUR
Total ......... 1 728,00 EUR`,
    facts: { total: "1 728,00", due_date: "15/02/2027", invoice_number: "INV-2027-0142" },
    search: { query: "due date", page: 1 },
    quote: { page: 1, quote: "Total ......... 1 728,00 EUR", ok: true },
  },
  {
    name: "invoice-mad",
    text: `--- page 1 ---
FACTURE
Fournisseur: Menuiserie Amal, Fès
Client: École Ibn Sina, Essaouira
Facture n° FA-2027-0088
Date: 04/03/2027
Échéance: 03/04/2027
Montant total ......... 14 500,00 MAD
TVA 20% ......... 2 900,00 MAD`,
    facts: { total: "14 500,00", contract_number: null },
    search: { query: "échéance", page: 1 },
    quote: { page: 1, quote: "Montant total ......... 14 500,00 MAD", ok: true },
  },
  {
    name: "receipt",
    text: `--- page 1 ---
RECEIPT
Merchant: Café Argana
Receipt No: R-4471
Date: 09/02/2027
Mint tea ......... 18,00 MAD
Msemen ......... 24,00 MAD
Total ......... 42,00 MAD`,
    facts: { total: "42,00" },
    search: { query: "mint tea", page: 1 },
    quote: { page: 1, quote: "Total ......... 42,00 MAD", ok: true },
  },
  {
    name: "contract-termination",
    text: `--- page 1 ---
SERVICES AGREEMENT
Contract No: CSA-2027-0031
Between: Northwind School
And: Atlas Studio SARL
--- page 2 ---
3. Fees
The total fee is 24 000,00 EUR, excluding VAT.
--- page 3 ---
5. Termination
Either party may terminate this agreement with 30 days' written notice.`,
    facts: { contract_number: "CSA-2027-0031", total: "24 000,00" },
    search: { query: "written notice", page: 3 },
    quote: { page: 3, quote: "30 days' written notice", ok: true },
  },
  {
    name: "ticket",
    text: `--- page 1 ---
ONCF E-TICKET
Booking reference: ONCF-7KQ2LM
Outbound: Marrakech to Casablanca, 14/03/2027, 07:30
Fare ......... 480,00 MAD
Total paid ......... 500,00 MAD
--- page 2 ---
Refunds: possible up to 24 hours before departure, with a 20% deduction.`,
    facts: { total: "500,00" },
    search: { query: "refunds", page: 2 },
    quote: { page: 2, quote: "with a 20% deduction", ok: true },
  },
  {
    name: "purchase-order",
    text: `--- page 1 ---
PURCHASE ORDER
Order No: PO-2027-331
Supplier: Atlas Studio SARL
Delivery date: 20/03/2027
10 x Poster A2 ......... 900,00 EUR
Total ......... 900,00 EUR`,
    facts: { order_number: "PO-2027-331", total: "900,00", delivery_date: "20/03/2027" },
    search: { query: "delivery date", page: 1 },
    quote: { page: 1, quote: "10 x Poster A2 ......... 900,00 EUR", ok: true },
  },
  {
    name: "policy",
    text: `--- page 1 ---
INSURANCE POLICY
Policy No: POL-77-2027
Issued by: Assurances Atlas
Valid until: 31/12/2027
Premium ......... 3 200,00 MAD`,
    facts: { contract_number: "POL-77-2027", expiry_date: "31/12/2027" },
    search: { query: "valid until", page: 1 },
    quote: { page: 1, quote: "Premium ......... 3 200,00 MAD", ok: true },
  },
  {
    name: "statement",
    text: `--- page 1 ---
STATEMENT
Account: MA64 0110 0000 0001
From: 01/01/2027
Balance due: 1 250,00 MAD
--- page 2 ---
Late payment: interest of 1.5% per month applies after the due date.`,
    facts: { total: "1 250,00" },
    search: { query: "interest", page: 2 },
    quote: { page: 2, quote: "interest of 1.5% per month", ok: true },
  },
  {
    name: "two-invoices-one-page",
    text: `--- page 1 ---
Invoice No: A-1
Total ......... 100,00 EUR
Invoice No: B-2
Total ......... 250,00 EUR`,
    facts: { total: "100,00" },
    search: { query: "250", page: 1 },
    quote: { page: 1, quote: "Total ......... 250,00 EUR", ok: true },
  },
  {
    name: "no-facts",
    text: `--- page 1 ---
A short note about the weather in Essaouira: windy in the afternoon, mild in the evening.`,
    facts: {},
    search: { query: "weather", page: 1 },
    quote: { page: 1, quote: "Total ......... 1 000,00 EUR", ok: false },
  },
];

for (const entry of CORPUS) {
  test(`${entry.name}: the facts a reader must find`, () => {
    const found = DocFacts.find(DocIndex.fromText(entry.text, { name: entry.name }));
    for (const [name, value] of Object.entries(entry.facts)) {
      if (value === null) {
        assert.equal(found.fields.some((field) => field.name === name), false, `${name} should not be found`);
        continue;
      }
      const hit = found.fields.find((field) => field.name === name);
      assert.ok(hit, `${name} should be found`);
      assert.equal(hit.value, value, `${name} value`);
    }
  });

  test(`${entry.name}: a search lands on the right page`, () => {
    const index = DocIndex.fromText(entry.text, { name: entry.name });
    const matches = index.search(entry.search.query);
    assert.ok(matches.length > 0, "the search should match something");
    assert.equal(matches[0].page, entry.search.page, `"${entry.search.query}" should land on page ${entry.search.page}`);
  });

  test(`${entry.name}: the quote check answers as it must`, () => {
    App.page.loadSample("invoice", "A");
    App.page.setDocument(DocIndex.fromText(entry.text, { name: entry.name }), "A");
    const checked = App.page.checkQuote(entry.quote);
    assert.equal(checked.ok, entry.quote.ok, `quote "${entry.quote.quote}"`);
  });
}
