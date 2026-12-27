// Candidate facts: what a document appears to state about amounts, dates, parties,
// identifiers, line items and terms. Every candidate carries the page it sits on and the
// line it came from, so an agent can check it against the text before reporting it.
//
// This is a first pass, not a verdict: a document can word things in ways these patterns
// miss, and a pattern can catch something else. The agents verify with search and the
// page text.

/** A number with an optional currency, as documents write amounts. */
const AMOUNT = String.raw`(?:(?:USD|EUR|MAD|GBP|CHF|CAD|TND|DZD|DH|Dhs?|درهم)[ \u00a0]?)?[0-9][0-9 \u00a0.,'’]*[0-9]|[0-9]`;

/** A currency code or symbol written before or after a number. */
const CURRENCY = String.raw`(?:USD|EUR|MAD|GBP|CHF|CAD|TND|DZD|€|\$|£|DH|Dhs?\.?|درهم)`;

/** The labels a document puts before its most important amounts. */
const AMOUNT_LABELS = [
  ["total", String.raw`(?:grand total|total amount|amount due|balance due|total due|total ttc|net a payer|net à payer|total à payer|montant total|total general|total général|(?<!sous-)(?<!sub-)(?<!sub )\btotal\b)`],
  ["subtotal", String.raw`(?:subtotal|sub-total|sous-total|total ht|net ht|hors taxes)`],
  ["tax", String.raw`(?:\bvat\b|\btva\b|\btax\b|sales tax|gst|impôt|الضريبة)`],
  ["shipping", String.raw`(?:shipping|delivery fee|frais de port|frais de livraison|port)`],
];

/** The labels a document puts before its dates. */
const DATE_LABELS = [
  ["due_date", String.raw`(?:due date|payment due|payable by|date d'échéance|date d echeance|échéance|echeance|date limite de paiement|scadenza)`],
  ["issue_date", String.raw`(?:invoice date|date of issue|issue date|issued on|date de facture|date d'émission|date d emission|date)`],
  ["expiry_date", String.raw`(?:expiry|expires|expiration|valid until|valid through|date d'expiration|valable jusqu'au)`],
  ["delivery_date", String.raw`(?:delivery date|delivered on|date de livraison|shipped on|departure|départ|arrival|arrivée)`],
];

/** The labels a document puts before its own identifier. */
const ID_LABELS = [
  ["invoice_number", String.raw`(?:invoice|facture)`],
  ["contract_number", String.raw`(?:contract|contrat|agreement|policy|police)`],
  ["order_number", String.raw`(?:order|commande|ticket|receipt|reçu|recu|booking|réservation|reservation)`],
];

/** The words that start a line naming a party. */
const PARTY_LABELS = [
  ["party_from", String.raw`(?:from|issued by|seller|supplier|vendor|biller|fournisseur|émetteur|emetteur|vendeur)`],
  ["party_to", String.raw`(?:bill to|billed to|sold to|client|customer|buyer|ship to|destinataire|facturé à|facture a)`],
];

/** The words that make a sentence a term worth reporting. */
const TERM_WORDS = /cancel|refund|terminat|rescin|notice period|annul|rembours|r[ée]siliation|pr[ée]avis|غير قابل للاسترجاع|إلغاء/i;

/** Lines that sum other lines rather than name an item of their own. */
const SUMMARY_LABEL = /^(?:sub)?total|^(?:vat|tva|tax|gst)|^net\b|^balance|^amount due|^montant|^(?:shipping|delivery|port|frais)\b/i;

/** The longest evidence line kept with a candidate. */
const EVIDENCE_CHARS = 200;

/**
 * A candidate fact: a value, the page it is on, and the line it came from.
 */
export class Candidate {
  /**
   * @param {string} name The field's name, such as "total" or "due_date".
   * @param {string} value The value as the document writes it.
   * @param {number} page The page number, counted from 1.
   * @param {string} evidence The line, trimmed.
   * @param {string} confidence "high" when a label named it, "medium" otherwise.
   */
  constructor(name, value, page, evidence, confidence) {
    this.name = name;
    this.value = value;
    this.page = page;
    this.evidence = evidence;
    this.confidence = confidence;
  }
}

/**
 * Finds candidate facts in an index built by DocIndex.
 */
export class DocFacts {
  /**
   * Find every candidate in the document.
   *
   * @param {import("./doc-core.js").DocIndex} index The document.
   * @return {object} The candidates, the currency found, and what the document does not
   *   appear to state.
   */
  static find(index) {
    const fields = [];
    const seen = new Set();
    let currency = "";
    let lineItems = 0;
    let terms = 0;
    for (const page of index.pages) {
      const lines = page.text.split("\n");
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) {
          continue;
        }
        if (!currency) {
          const found = line.match(new RegExp(CURRENCY, "i"));
          currency = found ? found[0] : "";
        }
        DocFacts.readLabeledAmounts(line, page.number, fields, seen);
        DocFacts.readLabeledDates(line, page.number, fields, seen);
        DocFacts.readIdentifiers(line, page.number, fields, seen);
        DocFacts.readParty(line, page.number, fields, seen);
        DocFacts.readLineItem(line, page.number, fields, seen) && (lineItems += 1);
        DocFacts.readTerm(line, page.number, fields, seen) && (terms += 1);
      }
    }
    const totals = fields.filter((field) => field.name === "total");
    return {
      fields: fields,
      currency: currency,
      lineItems: lineItems,
      terms: terms,
      missing: DocFacts.missing(fields),
      biggestTotal: totals.length ? totals[0] : null,
    };
  }

  /**
   * Note a candidate once, keyed by its name, value and page.
   *
   * @param {Candidate[]} fields The list to add to.
   * @param {Set<string>} seen The keys already added.
   * @param {Candidate} candidate The candidate.
   * @return {boolean} True when it was added.
   */
  static add(fields, seen, candidate) {
    const key = `${candidate.name}|${candidate.value}|${candidate.page}`;
    if (seen.has(key) || fields.length > 120) {
      return false;
    }
    seen.add(key);
    fields.push(candidate);
    return true;
  }

  /**
   * Read an amount the document labelled, such as "Total: 1 240,00 EUR".
   *
   * @param {string} line One line of the page.
   * @param {number} page The page number.
   * @param {Candidate[]} fields The list to add to.
   * @param {Set<string>} seen The keys already added.
   */
  static readLabeledAmounts(line, page, fields, seen) {
    // A rate such as "VAT 20%" is not the amount: drop rates, then take the first number.
    const text = line.replace(/\d+(?:[.,]\d+)?\s*%/g, " ");
    for (const [name, label] of AMOUNT_LABELS) {
      const pattern = new RegExp(String.raw`(?:^|[^a-zà-ÿ])${label}[^0-9\n]{0,30}?(${AMOUNT})`, "i");
      const match = text.match(pattern);
      if (!match) {
        continue;
      }
      DocFacts.add(fields, seen, new Candidate(name, match[1].trim(), page, DocFacts.evidence(line), "high"));
      return;
    }
  }

  /**
   * Read a date the document labelled, such as "Due date: 15/02/2027".
   *
   * @param {string} line One line of the page.
   * @param {number} page The page number.
   * @param {Candidate[]} fields The list to add to.
   * @param {Set<string>} seen The keys already added.
   */
  static readLabeledDates(line, page, fields, seen) {
    // The longest label wins: "Delivery date" is a delivery date, not an issue date,
    // even though it contains the word "date".
    let best = null;
    for (const [name, label] of DATE_LABELS) {
      const pattern = new RegExp(String.raw`${label}[^0-9\n]{0,20}?(${DocFacts.DATE_PATTERN})`, "i");
      const match = line.match(pattern);
      if (!match) {
        continue;
      }
      const length = match[0].length - match[1].length;
      if (!best || length > best.length) {
        best = { name: name, value: match[1].trim(), length: length };
      }
    }
    if (best) {
      DocFacts.add(fields, seen, new Candidate(best.name, best.value, page, DocFacts.evidence(line), "high"));
    }
  }

  /**
   * The shapes a date takes in the documents this site sees.
   */
  static DATE_PATTERN = String.raw`\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4}|\d{4}-\d{2}-\d{2}|\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|janv|f[ée]vr|mars|avr|mai|juin|juil|ao[ûu]t|sept|oct|nov|d[ée]c)[a-zéû.]*\.?\s+\d{4}`;

  /**
   * Read the document's own identifier, such as "Invoice No: INV-2027-0142".
   *
   * @param {string} line One line of the page.
   * @param {number} page The page number.
   * @param {Candidate[]} fields The list to add to.
   * @param {Set<string>} seen The keys already added.
   */
  static readIdentifiers(line, page, fields, seen) {
    for (const [name, label] of ID_LABELS) {
      const pattern = new RegExp(String.raw`${label}\s*(?:no|nr|n|num|number|#|n°|numero|numéro)?\.?\s*[:#\-]?\s*([A-Za-z0-9][A-Za-z0-9\/\-_.]{2,24})`, "i");
      const match = line.match(pattern);
      if (!match) {
        continue;
      }
      // An identifier carries digits: "date" and "contact" are words, not identifiers.
      if (!/\d/.test(match[1])) {
        continue;
      }
      DocFacts.add(fields, seen, new Candidate(name, match[1].trim(), page, DocFacts.evidence(line), "high"));
      return;
    }
  }

  /**
   * Read a party named at the start of a line, such as "Bill to: Atlas Studio SARL".
   *
   * @param {string} line One line of the page.
   * @param {number} page The page number.
   * @param {Candidate[]} fields The list to add to.
   * @param {Set<string>} seen The keys already added.
   */
  static readParty(line, page, fields, seen) {
    for (const [name, label] of PARTY_LABELS) {
      const pattern = new RegExp(String.raw`^\s*${label}\s*[:\-–]\s*(.{2,80})$`, "i");
      const match = line.match(pattern);
      if (!match) {
        continue;
      }
      DocFacts.add(fields, seen, new Candidate(name, match[1].trim(), page, DocFacts.evidence(line), "high"));
      return;
    }
  }

  /**
   * Read a line item: a description followed by an amount at the end of the line.
   *
   * @param {string} line One line of the page.
   * @param {number} page The page number.
   * @param {Candidate[]} fields The list to add to.
   * @param {Set<string>} seen The keys already added.
   * @return {boolean} True when the line is a line item.
   */
  static readLineItem(line, page, fields, seen) {
    if (line.length < 8 || line.length > 200) {
      return false;
    }
    const match = line.match(new RegExp(String.raw`^(.{3,120}?)[\s.·…]{2,}(${AMOUNT})\s*(${CURRENCY})?$`, "i"));
    if (!match) {
      return false;
    }
    const description = match[1].replace(/[\s.·…]+$/, "").trim();
    if (!/[a-zà-ÿ\u0600-\u06ff]/i.test(description)) {
      return false;
    }
    // A line that sums the others is a total, not an item.
    if (SUMMARY_LABEL.test(description)) {
      return false;
    }
    return DocFacts.add(fields, seen, new Candidate("line_item", `${description} — ${match[2].trim()}`, page, DocFacts.evidence(line), "high"));
  }

  /**
   * Read a sentence that states a term, such as a cancellation or refund rule.
   *
   * @param {string} line One line of the page.
   * @param {number} page The page number.
   * @param {Candidate[]} fields The list to add to.
   * @param {Set<string>} seen The keys already added.
   * @return {boolean} True when the line states a term.
   */
  static readTerm(line, page, fields, seen) {
    if (line.length < 20 || !TERM_WORDS.test(line)) {
      return false;
    }
    return DocFacts.add(fields, seen, new Candidate("term", line, page, DocFacts.evidence(line), "medium"));
  }

  /**
   * The line as evidence, short enough to carry in a result.
   *
   * @param {string} line The line.
   * @return {string} The evidence.
   */
  static evidence(line) {
    const clean = line.replace(/\s+/g, " ").trim();
    return clean.length > EVIDENCE_CHARS ? `${clean.slice(0, EVIDENCE_CHARS)}…` : clean;
  }

  /**
   * What these candidates do not cover, so an agent can say what the document leaves out.
   *
   * @param {Candidate[]} fields The candidates found.
   * @return {string[]} The names with no candidate.
   */
  static missing(fields) {
    const wanted = ["total", "due_date", "party_from", "party_to", "line_item"];
    const found = new Set(fields.map((field) => field.name));
    return wanted.filter((name) => !found.has(name));
  }
}
