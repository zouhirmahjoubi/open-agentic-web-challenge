// The page: one document, its candidate facts, and the facts an agent has confirmed with
// the visitor. site-actions.js and site.js import this module, so the buttons on the page
// and the agents' tools work on the same state.
//
// The document never leaves this tab. The file is read here, in the browser; nothing is
// uploaded, and closing the tab discards it.
import { DocIndex, MAX_CHARS, MAX_PAGES } from "./doc-core.js";
import { OcrReader } from "./ocr.js";
import { DocFacts } from "./doc-facts.js";
import { SAMPLES, sampleById } from "./samples.js";

/**
 * What the site itself can and cannot do. The agents read this instead of being told it
 * in their instructions, so the page and the answers cannot drift apart.
 */
export const PAGE_FACTS = {
  reads: "PDF files, plain text files (.txt, .md) and images (.png, .jpg, .webp). A PDF's own text layer is read page by page; a page with no text layer, such as a scan, is read with OCR in this browser.",
  limits: `Up to ${MAX_PAGES} pages and ${MAX_CHARS} characters per document. One document at a time.`,
  privacy: "The file is read in this tab and is never uploaded. The site stores nothing and has no server that could store it.",
  ocr: "Scanned pages are read with OCR, on this computer: printed text in a common font at a readable size, usually above 95% of words. Handwriting, decorative fonts, very small print, ruled tables and faint scans come out wrong or empty, and a page that reads badly says so with its confidence.",
  cannot: [
    "read handwriting, or a scan too faint or too small to read",
    "read Word or Excel files",
    "keep a document between visits, or answer about a document that is not loaded in this tab",
    "give legal, tax or accounting advice",
    "sign, send, file or pay anything",
  ],
  samples: SAMPLES.map((sample) => ({ id: sample.id, label: sample.label, hint: sample.hint })),
  answerContract: {
    answer: "the answer in one or two sentences",
    value: "the single value asked for, or null",
    page: "the page number the value is on, or null",
    quote: "the words on that page, copied exactly, or null",
    not_found: "true when the document does not state it",
    confidence: "high, medium or low",
  },
};

/**
 * The page's state, and the operations the agents and the page's own buttons share.
 */
export class DocumentPage {
  constructor() {
    this.doc = null;
    this.candidates = null;
    this.facts = [];
    this.version = 0;
    this.ocrPages = [];
    this.status = "";
    this.busy = false;
  }

  /**
   * Load a sample document by its id.
   *
   * @param {string} id The sample's id, such as "invoice".
   * @return {object} ok, or a reason.
   */
  loadSample(id) {
    const sample = sampleById(id);
    if (!sample) {
      return { ok: false, reason: `There is no sample called "${id}". The samples are: ${SAMPLES.map((one) => one.id).join(", ")}.` };
    }
    this.setDocument(DocIndex.fromText(sample.text, { name: `Sample ${sample.label.toLowerCase()}`, kind: "sample", source: "sample" }));
    this.status = `Loaded the sample ${sample.label.toLowerCase()}. Drop your own file to replace it.`;
    this.render();
    return { ok: true, document: this.summary() };
  }

  /**
   * Load a file the visitor dropped or chose.
   *
   * @param {File} file The file.
   * @return {Promise<object>} ok, or a reason.
   */
  async loadFile(file) {
    if (!file) {
      return { ok: false, reason: "No file was given." };
    }
    if (file.size > 25 * 1024 * 1024) {
      return { ok: false, reason: "That file is larger than 25 MB. Try a smaller one." };
    }
    const name = file.name || "document";
    const lower = name.toLowerCase();
    this.busy = true;
    this.render();
    try {
      let index;
      const ocrPages = [];
      if (lower.endsWith(".pdf") || file.type === "application/pdf") {
        const pages = await DocumentPage.readPdf(file, (progress) => {
          this.status = progress.step === "ocr"
            ? `Reading page ${progress.page} of ${progress.pages} with OCR (a scanned page has no text layer)…`
            : `Reading page ${progress.page} of ${progress.pages}…`;
          this.render();
        });
        for (const [at, page] of pages.entries()) {
          if (page.ocr) {
            ocrPages.push({ page: at + 1, confidence: page.confidence });
          }
        }
        index = DocIndex.fromPages(pages.map((page) => page.text), { name, kind: "pdf", source: "file" });
      } else if (lower.endsWith(".txt") || lower.endsWith(".md") || lower.endsWith(".text") || (file.type || "").startsWith("text/")) {
        index = DocIndex.fromText(await file.text(), { name, kind: "text", source: "file" });
      } else if (/\.(png|jpe?g|webp)$/.test(lower) || (file.type || "").startsWith("image/")) {
        this.status = "Reading the image with OCR…";
        this.render();
        const read = await DocumentPage.readImage(file);
        if (!read.text) {
          this.busy = false;
          this.render();
          return { ok: false, reason: `${name}: OCR found no text in this image.` };
        }
        ocrPages.push({ page: 1, confidence: read.confidence });
        index = DocIndex.fromText(read.text, { name, kind: "image", source: "file" });
      } else {
        this.busy = false;
        this.render();
        return { ok: false, reason: `${name} is not a file this site reads. Use a PDF, an image, a .txt or a .md file.` };
      }
      if (!index.chars) {
        this.busy = false;
        this.render();
        return { ok: false, reason: `${name} has no text this site can read. A scanned PDF stores an image of each page, not its words.` };
      }
      this.setDocument(index);
      this.ocrPages = ocrPages;
      this.status = `Loaded ${name}: ${index.pageCount} page${index.pageCount === 1 ? "" : "s"}, ${index.chars.toLocaleString("en")} characters.`
        + (ocrPages.length ? ` ${ocrPages.length} page${ocrPages.length === 1 ? "" : "s"} read with OCR (confidence ${Math.round(ocrPages.reduce((total, one) => total + one.confidence, 0) / ocrPages.length)}%).` : "");
      this.busy = false;
      this.render();
      return { ok: true, document: this.summary() };
    } catch (error) {
      this.busy = false;
      this.status = `Could not read ${name}: ${error.message}`;
      this.render();
      return { ok: false, reason: this.status };
    }
  }

  /**
   * Read a PDF's text, one string per page, with the reader bundled in lib/pdfjs.
   *
   * @param {File} file The PDF file.
   * @return {Promise<string[]>} One string per page.
   * @raises Error When the reader is missing or the file cannot be parsed.
   */
  static async readPdf(file, onProgress = () => {}) {
    const reader = globalThis.pdfjsLib;
    if (!reader) {
      throw new Error("The PDF reader did not load. Reload the page and try again.");
    }
    const data = new Uint8Array(await file.arrayBuffer());
    const pdf = await reader.getDocument({ data, isEvalSupported: false, useSystemFonts: true }).promise;
    const pages = [];
    const count = Math.min(pdf.numPages, MAX_PAGES);
    for (let number = 1; number <= count; number += 1) {
      const page = await pdf.getPage(number);
      const content = await page.getTextContent();
      let text = "";
      for (const item of content.items) {
        if (typeof item.str !== "string") {
          continue;
        }
        text += item.str;
        text += item.hasEOL ? "\n" : " ";
      }
      // A page with no text layer is a scan: draw it and read it with OCR.
      if (text.replace(/\s+/g, "").length < 40) {
        onProgress({ page: number, pages: count, step: "ocr" });
        const read = await DocumentPage.ocrPage(page);
        if (read.text) {
          pages.push({ text: read.text, ocr: true, confidence: read.confidence });
          page.cleanup();
          continue;
        }
      }
      onProgress({ page: number, pages: count, step: "text" });
      pages.push({ text: text, ocr: false, confidence: null });
      page.cleanup();
    }
    return pages;
  }

  /**
   * Draw one PDF page at about 200 dpi and read its text with OCR.
   *
   * @param {object} page A page from pdf.js.
   * @return {Promise<object>} The text and the engine's confidence.
   */
  static async ocrPage(page) {
    const viewport = page.getViewport({ scale: 2.2 });
    const canvas = document.createElement("canvas");
    canvas.width = Math.min(Math.round(viewport.width), 4000);
    canvas.height = Math.min(Math.round(viewport.height), 5600);
    const context = canvas.getContext("2d");
    await page.render({ canvasContext: context, viewport: viewport }).promise;
    const read = await OcrReader.recognize(canvas);
    canvas.width = 0;
    canvas.height = 0;
    return read;
  }

  /**
   * Read an image file with OCR: a photograph of a page, or a screenshot.
   *
   * @param {File} file The image.
   * @return {Promise<object>} The text and the engine's confidence.
   */
  static async readImage(file) {
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const scale = Math.min(1, 3000 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(image.naturalWidth * scale);
      canvas.height = Math.round(image.naturalHeight * scale);
      canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
      return await OcrReader.recognize(canvas);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  /**
   * Put a new document in the page, and forget the facts that belonged to the old one.
   *
   * @param {DocIndex} index The document.
   */
  setDocument(index) {
    this.doc = index;
    this.facts = [];
    this.ocrPages = [];
    this.candidates = DocFacts.find(index);
    this.version += 1;
  }

  /**
   * What is loaded, without its text.
   *
   * @return {object|null} The document's summary.
   */
  summary() {
    if (!this.doc) {
      return null;
    }
    return {
      name: this.doc.name,
      kind: this.doc.kind,
      source: this.doc.source,
      pages: this.doc.pageCount,
      chars: this.doc.chars,
      ocrPages: this.ocrPages.map((one) => one.page),
      opening: this.doc.pages[0] ? this.doc.pages[0].text.split("\n").slice(0, 4).join(" / ") : "",
    };
  }

  /**
   * The state an agent reads first.
   *
   * @return {object} The document, the facts confirmed so far, and the page's own facts.
   */
  readState() {
    return {
      ok: true,
      document: this.summary(),
      confirmedFacts: this.facts.map((fact) => ({ ...fact })),
      candidates: this.candidates ? this.candidates.fields.length : 0,
      pageFacts: PAGE_FACTS,
      version: this.version,
      today: new Date().toISOString().slice(0, 10),
      note: this.doc ? "Call website_extract_facts for the candidate facts, or website_search_document to look for a passage." : "No document is loaded in this tab. The visitor can drop a PDF or a text file, or load one of the samples.",
    };
  }

  /**
   * Look for the pages that answer a question.
   *
   * @param {object} args The arguments.
   * @param {string} args.query What to look for.
   * @param {number} [args.page] Search only this page.
   * @param {number} [args.limit] How many matches at most.
   * @return {object} The matches, each with its page, snippet and the words that matched.
   */
  search({ query, page = null, limit = 6 } = {}) {
    const asked = String(query || "").trim();
    if (!asked) {
      return { ok: false, reason: "Give the words to look for, as the document would write them." };
    }
    if (!this.doc) {
      return { ok: true, document: null, query: asked, matches: [], note: "No document is loaded in this tab, so there is nothing to search." };
    }
    if (page !== null && page !== undefined && !this.doc.page(page)) {
      return { ok: false, reason: `This document has ${this.doc.pageCount} page(s), so there is no page ${page}.` };
    }
    const matches = this.doc.search(asked, { page: page || null, limit: Number(limit) || 6 });
    return {
      ok: true,
      document: this.doc.name,
      query: asked,
      matches: matches,
      note: matches.length ? "Quote the words you rely on, and give the page." : "No page holds those words. Try the words the document itself would use, or read the pages one by one.",
    };
  }

  /**
   * Read one page of the document.
   *
   * @param {object} args The arguments.
   * @param {number} args.page The page number, counted from 1.
   * @param {number} [args.maxChars] How much of the page to return.
   * @return {object} The page's text.
   */
  readPage({ page, maxChars = 3000 } = {}) {
    const number = Number(page);
    if (!this.doc) {
      return { ok: false, reason: "No document is loaded in this tab." };
    }
    const found = this.doc.page(number);
    if (!found) {
      return { ok: false, reason: `This document has ${this.doc.pageCount} page(s), so there is no page ${number}.` };
    }
    const limit = Math.max(200, Math.min(Number(maxChars) || 3000, 6000));
    const text = found.text.slice(0, limit);
    return {
      ok: true,
      document: this.doc.name,
      page: number,
      pages: this.doc.pageCount,
      text: text,
      truncated: found.text.length > text.length,
      note: found.text.length > text.length ? `Page ${number} continues; read it again with a larger maxChars to see the rest.` : "The whole page is here.",
    };
  }

  /**
   * The candidate facts, found by the page's own reader. The agents check them.
   *
   * @return {object} The candidates, grouped, with the pages they are on.
   */
  extractFacts() {
    if (!this.doc || !this.candidates) {
      return { ok: false, reason: "No document is loaded in this tab, so there are no facts to extract." };
    }
    return {
      ok: true,
      document: this.doc.name,
      pages: this.doc.pageCount,
      currency: this.candidates.currency,
      fields: this.candidates.fields.map((field) => ({ ...field })),
      lineItems: this.candidates.lineItems,
      terms: this.candidates.terms,
      missing: this.candidates.missing,
      note: "These are candidates: the page's reader found them by their labels. Check each one against the text before you report it, and give its page.",
    };
  }

  /**
   * Check a fact before the page records it, without changing anything.
   *
   * @param {object} args The fact.
   * @return {object} ok, or the reason the page would refuse it.
   */
  checkFact({ name, value, page = null } = {}) {
    if (!this.doc) {
      return { ok: false, reason: "No document is loaded in this tab, so there is nothing to record a fact about." };
    }
    const label = String(name || "").trim();
    const text = String(value || "").trim();
    if (label.length < 2 || label.length > 60) {
      return { ok: false, reason: "Give the fact a name between 2 and 60 characters, such as total or due date." };
    }
    if (text.length < 1 || text.length > 200) {
      return { ok: false, reason: "Give the fact a value between 1 and 200 characters." };
    }
    if (page !== null && page !== undefined && !this.doc.page(Number(page))) {
      return { ok: false, reason: `This document has ${this.doc.pageCount} page(s), so there is no page ${page} to point at.` };
    }
    return { ok: true, name: label, value: text, page: page === null || page === undefined ? null : Number(page) };
  }

  /**
   * Record a fact the visitor confirmed, and show it at the top of the facts table.
   *
   * @param {object} args The fact.
   * @return {object} The recorded fact, or the reason nothing was recorded.
   */
  recordFact(args = {}) {
    const checked = this.checkFact(args);
    if (!checked.ok) {
      return checked;
    }
    const existing = this.facts.findIndex((fact) => fact.name.toLowerCase() === checked.name.toLowerCase());
    const fact = { name: checked.name, value: checked.value, page: checked.page, confirmed: true };
    if (existing === -1) {
      this.facts.push(fact);
    } else {
      this.facts[existing] = fact;
    }
    this.version += 1;
    this.status = `Recorded ${fact.name}${fact.page ? ` from page ${fact.page}` : ""}.`;
    this.render();
    return { ok: true, fact: fact, version: this.version };
  }

  /**
   * Forget the document, its text and its facts. This cannot be undone here: the visitor
   * has to drop the file again.
   *
   * @return {object} What was forgotten.
   */
  forget() {
    if (!this.doc) {
      return { ok: false, reason: "No document is loaded in this tab, so there is nothing to forget." };
    }
    const forgotten = { name: this.doc.name, pages: this.doc.pageCount, facts: this.facts.length };
    this.doc = null;
    this.candidates = null;
    this.facts = [];
    this.version += 1;
    this.status = `Forgot ${forgotten.name}. Its text is gone from this tab.`;
    this.render();
    return { ok: true, forgotten: forgotten, note: "The document's text and its facts are gone from this tab. To ask about it again, drop the file again." };
  }

  /**
   * Read text a peer's agent sent, and answer the question it asked about it.
   *
   * @param {object} args The arguments.
   * @param {string} args.text The document's text.
   * @param {string} [args.question] What to answer about it.
   * @return {object} The candidate facts and the passages that match the question.
   */
  analyseText({ text, question = "" } = {}) {
    const body = String(text || "");
    if (body.trim().length < 20) {
      return { ok: false, reason: "Send the document's text in the text argument, at least a couple of sentences. This site has no copy of your document." };
    }
    if (body.length > MAX_CHARS) {
      return { ok: false, reason: `Send at most ${MAX_CHARS} characters; this text has ${body.length}.` };
    }
    const index = DocIndex.fromText(body, { name: "Text from another site", kind: "text", source: "peer" });
    const found = DocFacts.find(index);
    const passages = question.trim() ? index.search(question, { limit: 4 }) : [];
    return {
      ok: true,
      pages: index.pageCount,
      chars: index.chars,
      currency: found.currency,
      fields: found.fields.map((field) => ({ ...field })),
      missing: found.missing,
      passages: passages,
      note: passages.length ? "Answer from these passages only, and give the page of the one you use." : "No passage matched the question. Answer from the fields, or say the document does not state it.",
    };
  }

  /**
   * What this network can do for another agentic site, and the shape of its answers.
   *
   * @return {object} The catalog.
   */
  capabilities() {
    return {
      ok: true,
      network: "paper_agent",
      what: "Reads one document and answers questions about it: amounts, dates, parties, line items and terms, each with the page it came from.",
      howToCall: "List this site's network URL in your agent's tools and this origin in allowed_peers. Your visitor agrees on a card, then your agent sends the document's text and its question.",
      send: "analyse_text takes the text itself: this site keeps no copy of anyone's document, so it cannot look yours up.",
      answerContract: PAGE_FACTS.answerContract,
      reads: PAGE_FACTS.reads,
      limits: PAGE_FACTS.limits,
      pageUrl: typeof location !== "undefined" ? location.href : "",
    };
  }

  // Rendering. Each function does nothing when the page is not in a browser, so Node can
  // import this module for tests.

  /**
   * Show the current state on the page.
   */
  render() {
    if (typeof document === "undefined") {
      return;
    }
    const at = (id) => document.getElementById(id);
    const summary = this.summary();
    const name = at("doc-name");
    if (name) {
      name.textContent = summary ? summary.name : "No document yet";
    }
    const meta = at("doc-meta");
    if (meta) {
      meta.textContent = summary
        ? `${summary.kind === "pdf" ? "PDF" : summary.kind === "sample" ? "Sample document" : "Text file"} · ${summary.pages} page${summary.pages === 1 ? "" : "s"} · ${summary.chars.toLocaleString("en")} characters`
        : "Drop a PDF, or load a sample below.";
    }
    const badge = at("doc-badge");
    if (badge) {
      badge.hidden = !summary || summary.source !== "sample";
    }
    const empty = at("doc-empty");
    if (empty) {
      empty.hidden = Boolean(summary);
    }
    this.renderFacts();
    this.renderPages();
    const status = at("doc-status");
    if (status) {
      status.textContent = this.busy ? "Reading the document…" : this.status;
    }
  }

  /**
   * Show the confirmed facts, then the candidates the reader found.
   */
  renderFacts() {
    const body = document.getElementById("facts-body");
    if (!body) {
      return;
    }
    body.textContent = "";
    const rows = [];
    for (const fact of this.facts) {
      rows.push({ name: fact.name, value: fact.value, page: fact.page, mark: "confirmed" });
    }
    for (const field of this.candidates ? this.candidates.fields : []) {
      rows.push({ name: field.name, value: field.value, page: field.page, mark: field.confidence });
    }
    for (const row of rows) {
      const tr = document.createElement("tr");
      tr.className = row.mark === "confirmed" ? "fact confirmed" : "fact";
      const label = document.createElement("th");
      label.scope = "row";
      label.textContent = row.name.replace(/_/g, " ");
      const value = document.createElement("td");
      value.textContent = row.value;
      const page = document.createElement("td");
      page.className = "page-ref";
      page.textContent = row.page ? `p. ${row.page}` : "—";
      tr.append(label, value, page);
      body.append(tr);
    }
    const count = document.getElementById("facts-count");
    if (count) {
      count.textContent = rows.length ? `${rows.length}` : "";
    }
    const none = document.getElementById("facts-empty");
    if (none) {
      none.hidden = rows.length > 0;
    }
  }

  /**
   * Show one line per page, so a visitor can see what the agents are reading.
   */
  renderPages() {
    const list = document.getElementById("pages-list");
    if (!list) {
      return;
    }
    list.textContent = "";
    if (!this.doc) {
      return;
    }
    for (const page of this.doc.pages) {
      const item = document.createElement("li");
      const number = document.createElement("span");
      number.className = "page-number";
      number.textContent = `Page ${page.number}`;
      const ocr = this.ocrPages.find((one) => one.page === page.number);
      if (ocr) {
        const badge = document.createElement("span");
        badge.className = "page-ocr";
        badge.textContent = `OCR ${Math.round(ocr.confidence)}%`;
        number.append(" ", badge);
      }
      const text = document.createElement("span");
      text.className = "page-text";
      const opening = page.text.replace(/\s+/g, " ").slice(0, 150);
      text.textContent = opening + (page.text.length > 150 ? "…" : "");
      item.append(number, text);
      list.append(item);
    }
  }

  /**
   * Wire the page's own controls, and open on the sample invoice.
   */
  start() {
    if (typeof document === "undefined" || this.started) {
      return;
    }
    this.started = true;
    const input = document.getElementById("doc-file");
    if (input) {
      input.addEventListener("change", () => {
        const file = input.files && input.files[0];
        if (file) {
          this.loadFile(file);
        }
      });
    }
    const drop = document.getElementById("doc-drop");
    if (drop) {
      for (const type of ["dragenter", "dragover"]) {
        drop.addEventListener(type, (event) => {
          event.preventDefault();
          drop.classList.add("over");
        });
      }
      for (const type of ["dragleave", "drop"]) {
        drop.addEventListener(type, (event) => {
          event.preventDefault();
          drop.classList.remove("over");
        });
      }
      drop.addEventListener("drop", (event) => {
        const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
        if (file) {
          this.loadFile(file);
        }
      });
    }
    for (const button of document.querySelectorAll("[data-sample]")) {
      button.addEventListener("click", () => this.loadSample(button.dataset.sample));
    }
    const forget = document.getElementById("doc-forget");
    if (forget) {
      forget.addEventListener("click", () => {
        if (this.doc && globalThis.confirm(`Forget ${this.doc.name}? Its text leaves this tab and cannot be brought back without the file.`)) {
          this.forget();
        }
      });
    }
    this.loadSample("invoice");
  }
}

/**
 * The page object the actions and the assistant mount share.
 */
export class App {
  static page = new DocumentPage();
}
