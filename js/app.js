// The page: one document, its candidate facts, and the facts an agent has confirmed with
// the visitor. site-actions.js and site.js import this module, so the buttons on the page
// and the agents' tools work on the same state.
//
// The document never leaves this tab. The file is read here, in the browser; nothing is
// uploaded, and closing the tab discards it.
import { DocIndex, MAX_CHARS, MAX_PAGES } from "./doc-core.js";
import { OcrReader } from "./ocr.js";
import { HiddenTextFinder } from "./hidden-text.js";
import { CitationPills } from "./citation-pills.js";
import { readUpright } from "./deskew.js";
import { fingerprint } from "./fingerprint.js";
import { detectLanguage, LANGUAGES } from "./language.js";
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
  hiddenText: "Text that a PDF carries but does not draw is found and reported: drawn off the page, set too small to read, or placed where the rendered page has no ink. It is a screen, not a proof: text hidden inside an image, or through a font that maps to nothing, is not caught.",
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
    not_found: "true when the document does not state it",
    confidence: "high, medium or low",
    citations: "an array of {document, page, quote}: one entry per fact, the page it is on and the words copied from it",
  },
};

/**
 * Below this confidence, the first read is weak enough that another model is worth trying:
 * a page in a script the English model cannot read scores far below this.
 */
const WEAK_READ = 60;

/**
 * The page's state, and the operations the agents and the page's own buttons share.
 */
export class DocumentPage {
  constructor() {
    this.doc = null;
    this.other = null;
    this.otherCandidates = null;
    this.candidates = null;
    this.facts = [];
    this.version = 0;
    this.ocrPages = [];
    this.citations = [];
    this.fingerprint = { file: "", pages: [], short: "" };
    this.hiddenText = [];
    this.status = "";
    this.busy = false;
  }

  /**
   * Load a sample document by its id.
   *
   * @param {string} id The sample's id, such as "invoice".
   * @return {object} ok, or a reason.
   */
  loadSample(id, slot = "A") {
    const sample = sampleById(id);
    if (!sample) {
      return { ok: false, reason: `There is no sample called "${id}". The samples are: ${SAMPLES.map((one) => one.id).join(", ")}.` };
    }
    this.setDocument(DocIndex.fromText(sample.text, { name: `Sample ${sample.label.toLowerCase()}`, kind: "sample", source: "sample" }), slot);
    this.status = slot === "B"
      ? `Loaded the sample ${sample.label.toLowerCase()} as the second document.`
      : `Loaded the sample ${sample.label.toLowerCase()}. Drop your own file to replace it.`;
    this.render();
    return { ok: true, document: this.summary() };
  }

  /**
   * Load a file the visitor dropped or chose.
   *
   * @param {File} file The file.
   * @return {Promise<object>} ok, or a reason.
   */
  async loadFile(file, slot = "A") {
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
      let hiddenText = [];
      if (lower.endsWith(".pdf") || file.type === "application/pdf") {
        const read = await DocumentPage.readPdf(file, (progress) => {
          this.status = progress.step === "ocr"
            ? `Reading page ${progress.page} of ${progress.pages} with OCR (a scanned page has no text layer)…`
            : `Reading page ${progress.page} of ${progress.pages}…`;
          this.render();
        });
        const pages = read.pages;
        hiddenText = read.hidden;
        for (const [at, page] of pages.entries()) {
          if (page.ocr) {
            ocrPages.push({ page: at + 1, confidence: page.confidence, skew: page.skew || 0, languageCode: page.languageCode || "en", languageName: page.language || "" });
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
        ocrPages.push({ page: 1, confidence: read.confidence, skew: read.skew || 0, languageCode: read.languageCode || "en", languageName: read.language || "" });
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
      // The document's own fingerprint: the file's digest and each page's. It is what lets
      // a citation name the exact bytes it came from, and it costs one pass over the file.
      let print = { file: "", pages: [], short: "" };
      try {
        print = await fingerprint(await file.arrayBuffer(), index.pages.map((one) => one.text));
      } catch (error) {
        console.warn("Could not fingerprint the document", error);
      }
      this.setDocument(index, slot);
      if (slot !== "B") {
        this.fingerprint = print;
        this.ocrPages = ocrPages;
        this.hiddenText = hiddenText;
      }
      this.status = `Loaded ${name}: ${index.pageCount} page${index.pageCount === 1 ? "" : "s"}, ${index.chars.toLocaleString("en")} characters.`
        + (ocrPages.length ? ` ${ocrPages.length} page${ocrPages.length === 1 ? "" : "s"} read with OCR (confidence ${Math.round(ocrPages.reduce((total, one) => total + one.confidence, 0) / ocrPages.length)}%).` : "")
        + DocumentPage.straightened(ocrPages)
        + DocumentPage.readAs(ocrPages)
        + (print.short ? ` Fingerprint ${print.short}.` : "");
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
    const hidden = [];
    const count = Math.min(pdf.numPages, MAX_PAGES);
    for (let number = 1; number <= count; number += 1) {
      const page = await pdf.getPage(number);
      const content = await page.getTextContent();
      try {
        hidden.push(...await DocumentPage.findHiddenText(page, content.items, number));
      } catch (error) {
        console.warn("Could not check page " + number + " for hidden text", error);
      }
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
          pages.push({ text: read.text, ocr: true, confidence: read.confidence, skew: read.skew || 0, languageCode: read.languageCode || "en", language: read.language || "" });
          page.cleanup();
          continue;
        }
      }
      onProgress({ page: number, pages: count, step: "text" });
      pages.push({ text: text, ocr: false, confidence: null });
      page.cleanup();
    }
    return { pages, hidden };
  }

  /**
   * Find text on a page that a reader cannot see, by geometry and by pixels.
   *
   * @param {object} page A page from pdf.js.
   * @param {object[]} items The page's text items.
   * @param {number} number The page number.
   * @return {Promise<object[]>} The hidden pieces found.
   */
  static async findHiddenText(page, items, number) {
    const readable = items.filter((item) => String(item.str || "").trim().length >= 4);
    if (!readable.length) {
      return [];
    }
    const viewport = page.getViewport({ scale: 1 });
    const size = { width: viewport.width, height: viewport.height };
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const context = canvas.getContext("2d", { willReadFrequently: true });
    await page.render({ canvasContext: context, viewport: viewport }).promise;
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const sampler = (x, y, width, height) => {
      const left = Math.max(0, Math.floor(x));
      const right = Math.min(canvas.width, Math.ceil(x + width));
      const top = Math.max(0, Math.floor(canvas.height - (y + height)));
      const bottom = Math.min(canvas.height, Math.ceil(canvas.height - y));
      if (right <= left || bottom <= top) {
        return { ink: 0 };
      }
      let low = 255;
      let high = 0;
      for (let row = top; row < bottom; row += 1) {
        for (let column = left; column < right; column += 1) {
          const at = (row * canvas.width + column) * 4;
          const luminance = (pixels[at] * 299 + pixels[at + 1] * 587 + pixels[at + 2] * 114) / 1000;
          if (luminance < low) {
            low = luminance;
          }
          if (luminance > high) {
            high = luminance;
          }
        }
      }
      return { ink: high - low };
    };
    const found = HiddenTextFinder.page(items, size, number, sampler);
    canvas.width = 0;
    canvas.height = 0;
    return found;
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
    const read = await DocumentPage.readCanvas(canvas);
    canvas.width = 0;
    canvas.height = 0;
    return read;
  }

  /**
   * Read one page: in the language it is written in, and upright.
   *
   * The first read is in English, because that is the model that is always there. What it
   * returns is enough to tell whether the page is really French or Arabic, and if it is,
   * the page is read again with that model: reading a French page with the English model
   * does not fail, it produces confident nonsense.
   *
   * @param {HTMLCanvasElement} canvas The page as drawn.
   * @return {Promise<object>} The text, the confidence, the tilt corrected, and the language.
   */
  static async readCanvas(canvas) {
    const first = await readUpright(canvas, (one) => OcrReader.recognize(one));
    const language = detectLanguage(first.text);
    let best = { ...first, language: language.name, languageCode: language.code };
    if (language.confident && language.code !== "en") {
      const again = await readUpright(canvas, (one) => OcrReader.recognize(one, language.model));
      best = { ...again, language: language.name, languageCode: language.code };
    }
    // A page written in a script the English model cannot read comes back as confident
    // nonsense, and nothing in that nonsense says "Arabic". So when the read is weak, the
    // other shipped models are tried and the best read wins: a wrong model cannot beat a
    // right one, and the visitor is told which one read it.
    if (Number(best.confidence) < WEAK_READ) {
      for (const other of LANGUAGES.filter((one) => one.code !== best.languageCode)) {
        const attempt = await readUpright(canvas, (one) => OcrReader.recognize(one, other.model));
        if (Number(attempt.confidence) > Number(best.confidence) + 5) {
          best = { ...attempt, language: other.name, languageCode: other.code };
        }
      }
    }
    return best;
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
      return await DocumentPage.readCanvas(canvas);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  /**
   * Put a new document in one of the page's two slots, and forget the facts that belonged
   * to the old one.
   *
   * @param {DocIndex} index The document.
   * @param {string} slot "A" for the first slot, "B" for the second.
   */
  setDocument(index, slot = "A") {
    if (slot === "B") {
      this.other = index;
      this.citations = this.citations.filter((one) => one.document !== "B");
      this.otherCandidates = DocFacts.find(index);
      this.otherOcrPages = this.ocrPages;
      this.version += 1;
      return;
    }
    this.doc = index;
    this.facts = [];
    this.citations = [];
    this.fingerprint = { file: "", pages: [], short: "" };
    this.hiddenText = [];
    this.ocrPages = [];
    this.candidates = DocFacts.find(index);
    this.version += 1;
  }

  /**
   * One slot's document.
   *
   * @param {string} slot "A" or "B".
   * @return {object|null} The document's index, or null when that slot is empty.
   */
  slot(slot) {
    return String(slot || "A").toUpperCase() === "B" ? this.other : this.doc;
  }

  /**
   * One slot's candidate facts.
   *
   * @param {string} slot "A" or "B".
   * @return {object|null} The candidates, or null when that slot is empty.
   */
  slotCandidates(slot) {
    return String(slot || "A").toUpperCase() === "B" ? this.otherCandidates : this.candidates;
  }

  /**
   * What is loaded, without its text.
   *
   * @return {object|null} The document's summary.
   */
  summary(slot = "A") {
    const doc = this.slot(slot);
    if (!doc) {
      return null;
    }
    const ocr = String(slot).toUpperCase() === "B" ? this.otherOcrPages || [] : this.ocrPages;
    return {
      name: doc.name,
      kind: doc.kind,
      source: doc.source,
      pages: doc.pageCount,
      chars: doc.chars,
      ocrPages: ocr.map((one) => one.page),
      opening: doc.pages[0] ? doc.pages[0].text.split("\n").slice(0, 4).join(" / ") : "",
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
      document: this.summary("A"),
      secondDocument: this.summary("B"),
      confirmedFacts: this.facts.map((fact) => ({ ...fact })),
      citations: this.citations.map((one) => ({ ...one })),
      fingerprint: this.fingerprint ? this.fingerprint.short : "",
      hiddenText: {
        count: this.hiddenText.length,
        pages: [...new Set(this.hiddenText.map((one) => one.page))],
        described: HiddenTextFinder.describe(this.hiddenText),
      },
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
  search({ query, page = null, limit = 6, document = "A" } = {}) {
    const asked = String(query || "").trim();
    if (!asked) {
      return { ok: false, reason: "Give the words to look for, as the document would write them." };
    }
    const slot = String(document || "A").toUpperCase() === "B" ? "B" : "A";
    const doc = this.slot(slot);
    if (!doc) {
      return { ok: true, document: null, slot: slot, query: asked, matches: [], note: `No document is loaded in slot ${slot}, so there is nothing to search there.` };
    }
    if (page !== null && page !== undefined && !doc.page(page)) {
      return { ok: false, reason: `Document ${slot} has ${doc.pageCount} page(s), so there is no page ${page}.` };
    }
    const matches = doc.search(asked, { page: page || null, limit: Number(limit) || 6 });
    return {
      ok: true,
      document: doc.name,
      slot: slot,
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
  readPage({ page, maxChars = 3000, document = "A" } = {}) {
    const number = Number(page);
    const slot = String(document || "A").toUpperCase() === "B" ? "B" : "A";
    const doc = this.slot(slot);
    if (!doc) {
      return { ok: false, reason: `No document is loaded in slot ${slot}.` };
    }
    const found = doc.page(number);
    if (!found) {
      return { ok: false, reason: `Document ${slot} has ${doc.pageCount} page(s), so there is no page ${number}.` };
    }
    const limit = Math.max(200, Math.min(Number(maxChars) || 3000, 6000));
    const text = found.text.slice(0, limit);
    return {
      ok: true,
      document: doc.name,
      slot: slot,
      page: number,
      pages: doc.pageCount,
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
  extractFacts({ document = "A" } = {}) {
    const slot = String(document || "A").toUpperCase() === "B" ? "B" : "A";
    const doc = this.slot(slot);
    const candidates = this.slotCandidates(slot);
    if (!doc || !candidates) {
      return { ok: false, reason: `No document is loaded in slot ${slot}, so there are no facts to extract.` };
    }
    return {
      ok: true,
      document: doc.name,
      slot: slot,
      pages: doc.pageCount,
      currency: candidates.currency,
      fields: candidates.fields.map((field) => ({ ...field })),
      lineItems: candidates.lineItems,
      terms: candidates.terms,
      missing: candidates.missing,
      note: "These are candidates: the page's reader found them by their labels. Check each one against the text before you report it, and give its page.",
    };
  }

  /**
   * Check a fact before the page records it, without changing anything.
   *
   * @param {object} args The fact.
   * @return {object} ok, or the reason the page would refuse it.
   */
  checkFact({ name, value, page = null, document = "A" } = {}) {
    const slot = String(document || "A").toUpperCase() === "B" ? "B" : "A";
    const doc = this.slot(slot);
    if (!doc) {
      return { ok: false, reason: `No document is loaded in slot ${slot}, so there is nothing to record a fact about.` };
    }
    const label = String(name || "").trim();
    const text = String(value || "").trim();
    if (label.length < 2 || label.length > 60) {
      return { ok: false, reason: "Give the fact a name between 2 and 60 characters, such as total or due date." };
    }
    if (text.length < 1 || text.length > 200) {
      return { ok: false, reason: "Give the fact a value between 1 and 200 characters." };
    }
    if (page !== null && page !== undefined && !doc.page(Number(page))) {
      return { ok: false, reason: `Document ${slot} has ${doc.pageCount} page(s), so there is no page ${page} to point at.` };
    }
    return { ok: true, name: label, value: text, slot: slot, page: page === null || page === undefined ? null : Number(page) };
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
    if (args && args.quote) {
      const quoted = this.checkQuote({ document: args.document, page: args.page, quote: args.quote });
      if (!quoted.ok) {
        return quoted;
      }
      checked.quote = quoted.quote;
    }
    const existing = this.facts.findIndex((fact) => fact.name.toLowerCase() === checked.name.toLowerCase());
    const fact = { name: checked.name, value: checked.value, page: checked.page, slot: checked.slot, quote: checked.quote || null, confirmed: true };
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
  forget({ document = "A" } = {}) {
    const slot = String(document || "A").toUpperCase() === "B" ? "B" : "A";
    const doc = this.slot(slot);
    if (!doc) {
      return { ok: false, reason: `No document is loaded in slot ${slot}, so there is nothing to forget.` };
    }
    const forgotten = { name: doc.name, pages: doc.pageCount, slot: slot };
    if (slot === "B") {
      this.other = null;
      this.otherCandidates = null;
      this.otherOcrPages = [];
    } else {
      this.doc = null;
      this.candidates = null;
      this.facts = this.facts.filter((fact) => fact.slot === "B");
      this.ocrPages = [];
    }
    this.version += 1;
    this.status = `Forgot ${forgotten.name}. Its text is gone from this tab.`;
    this.render();
    return { ok: true, forgotten: forgotten, note: "That document's text and its facts are gone from this tab. To ask about it again, drop the file again." };
  }

  /**
   * Say which pages had to be straightened, when any did. A page read sideways is read
   * wrong, so a visitor should know the page was turned before it was read.
   *
   * @param {object[]} pages The OCR pages, each with its tilt in degrees.
   * @return {string} The sentence, or nothing when every page was straight.
   */
  static readAs(pages) {
    const named = (pages || []).filter((one) => one.languageCode && one.languageCode !== "en");
    if (!named.length) {
      return "";
    }
    const names = [...new Set(named.map((one) => one.languageName).filter(Boolean))];
    return names.length ? ` Read as ${names.join(", ")}.` : "";
  }

  static straightened(pages) {
    const turned = (pages || []).filter((one) => Math.abs(Number(one.skew) || 0) >= 0.5);
    if (!turned.length) {
      return "";
    }
    const most = Math.max(...turned.map((one) => Math.abs(one.skew)));
    return ` ${turned.length} page${turned.length === 1 ? " was" : "s were"} straightened before reading (up to ${Math.round(most)}°).`;
  }

  /**
   * Check that a quote really is on a page, word for word, and say where it is when it is
   * not. This is the product's promise in code: no citation reaches the page unless the
   * document holds it.
   *
   * @param {object} args The citation.
   * @param {string} args.document "A" or "B".
   * @param {number} args.page The page the quote is claimed to be on.
   * @param {string} args.quote The words, copied from the page.
   * @return {object} ok with the page and the exact quote, or a reason and a suggestion.
   */
  checkQuote({ document = "A", page, quote } = {}) {
    const slot = String(document || "A").toUpperCase() === "B" ? "B" : "A";
    const doc = this.slot(slot);
    if (!doc) {
      return { ok: false, reason: `No document is loaded in slot ${slot}, so there is nothing to quote.` };
    }
    const claimed = Number(page);
    if (!doc.page(claimed)) {
      return { ok: false, reason: `Document ${slot} has ${doc.pageCount} page(s), so there is no page ${claimed}.` };
    }
    const text = String(quote || "").trim();
    if (DocumentPage.normalizeQuote(text).length < 8) {
      return { ok: false, reason: "That quote is too short to prove anything. Copy a full phrase from the page, at least a few words." };
    }
    // A quote with an ellipsis is checked part by part, in order, on the same page.
    const parts = text.split(/\s*(?:…|\.\.\.)\s*/).map(DocumentPage.normalizeQuote).filter((part) => part.length >= 4);
    if (parts.length > 1) {
      const pageText = DocumentPage.normalizeQuote(doc.page(claimed).text);
      let at = 0;
      let missing = null;
      for (const part of parts) {
        const found = pageText.indexOf(part, at);
        if (found === -1) {
          missing = part;
          break;
        }
        at = found + part.length;
      }
      if (!missing) {
        return { ok: true, document: slot, page: claimed, quote: text };
      }
    }
    const wanted = DocumentPage.normalizeQuote(text);
    const onPage = DocumentPage.normalizeQuote(doc.page(claimed).text).includes(wanted);
    if (onPage) {
      return { ok: true, document: slot, page: claimed, quote: text };
    }
    for (const other of doc.pages) {
      if (other.number !== claimed && DocumentPage.normalizeQuote(other.text).includes(wanted)) {
        return {
          ok: false,
          reason: `That quote is on page ${other.number} of document ${slot}, not page ${claimed}.`,
          suggestion: { page: other.number, quote: text },
        };
      }
    }
    const words = DocIndex.words(text).slice(0, 6).join(" ");
    const near = words ? doc.search(words, { limit: 2 }) : [];
    return {
      ok: false,
      reason: "That quote is not in the document word for word. Copy the line exactly as the page writes it, or cite the page without a quote.",
      suggestion: near.length ? { page: near[0].page, passage: near[0].snippet } : null,
    };
  }

  /**
   * Record one citation for a fact the agent is about to report. The quote is checked
   * against the document first; a citation the document does not hold is refused.
   *
   * @param {object} args The citation.
   * @return {object} The recorded citation, or the reason it was refused.
   */
  recordCitation(args = {}) {
    const checked = this.checkQuote(args);
    if (!checked.ok) {
      return checked;
    }
    const name = this.slot(checked.document).name;
    const existing = this.citations.findIndex((one) => one.document === checked.document
      && one.page === checked.page
      && DocumentPage.normalizeQuote(one.quote) === DocumentPage.normalizeQuote(checked.quote));
    const citation = {
      document: checked.document,
      name: name,
      page: checked.page,
      quote: checked.quote,
      verified: true,
    };
    if (existing === -1) {
      this.citations.push(citation);
    } else {
      this.citations[existing] = citation;
    }
    this.version += 1;
    this.status = `Citation recorded: document ${checked.document}, page ${checked.page}.`;
    this.render();
    return { ok: true, citation: citation, count: this.citations.length };
  }

  /**
   * Compare two quotes the way the checker does: case and spacing do not count, words do.
   *
   * @param {string} text A quote.
   * @return {string} The text to compare.
   */
  static normalizeQuote(text) {
    return String(text || "")
      .toLowerCase()
      .replace(/[\u2018\u2019\u201c\u201d]/g, (mark) => (mark === "\u2018" || mark === "\u2019" ? "'" : '"'))
      .replace(/\s+/g, " ")
      .trim();
  }

  /**
   * Compare the two documents' candidate facts, field by field, with the page each value
   * is on. The page does the alignment; the agents explain the differences and cite pages.
   *
   * @return {object} The aligned fields, the ones that differ, and what only one document
   *   states.
   */
  compare() {
    if (!this.doc || !this.other) {
      return {
        ok: false,
        reason: this.doc || this.other
          ? "Only one document is loaded. Load a second one in the other slot to compare them."
          : "No documents are loaded in this tab, so there is nothing to compare.",
      };
    }
    const first = this.candidates ? this.candidates.fields : [];
    const second = this.otherCandidates ? this.otherCandidates.fields : [];
    const key = (field) => field.name;
    const names = [];
    for (const field of [...first, ...second]) {
      if (!names.includes(key(field))) {
        names.push(key(field));
      }
    }
    const rows = [];
    for (const name of names) {
      const inFirst = first.filter((field) => key(field) === name);
      const inSecond = second.filter((field) => key(field) === name);
      const count = Math.max(inFirst.length, inSecond.length);
      for (let at = 0; at < count; at += 1) {
        const one = inFirst[at] || null;
        const two = inSecond[at] || null;
        rows.push({
          name: name,
          a: one ? { value: one.value, page: one.page } : null,
          b: two ? { value: two.value, page: two.page } : null,
          differs: !one || !two || DocumentPage.sameValue(one.value, two.value) === false,
          onlyIn: one && !two ? "A" : two && !one ? "B" : null,
        });
      }
    }
    return {
      ok: true,
      a: { document: this.doc.name, pages: this.doc.pageCount },
      b: { document: this.other.name, pages: this.other.pageCount },
      rows: rows,
      differing: rows.filter((row) => row.differs).length,
      note: "Each row holds both documents' value and page. Report only the rows that differ or that only one document states, and cite both pages. A value the reader did not find is absent, not equal: say it is not stated in that document.",
    };
  }

  /**
   * Compare two values the way a reader would: case, spacing and thousands separators do
   * not make a difference.
   *
   * @param {string} one A value.
   * @param {string} two Another value.
   * @return {boolean} True when they say the same thing.
   */
  static sameValue(one, two) {
    const clean = (value) => String(value || "")
      .toLowerCase()
      .replace(/[\s\u00a0]/g, "")
      .replace(/[,']/g, (match) => (match === "," ? "." : ""))
      .replace(/\.$/, "");
    return clean(one) === clean(two);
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
    const second = at("second-name");
    if (second) {
      const other = this.summary("B");
      second.textContent = other ? `${other.name} · ${other.pages} page${other.pages === 1 ? "" : "s"}` : "No second document";
    }
    const forgetB = at("second-forget");
    if (forgetB) {
      forgetB.hidden = !this.other;
    }
    this.renderFacts();
    this.renderHiddenText();
    this.renderCitations();
    this.startCitationPills();
    this.renderPageView();
    this.renderCompare();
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
   * Warn when the document carries text that a reader cannot see.
   */
  renderHiddenText() {
    const section = document.getElementById("hidden-warning");
    if (!section) {
      return;
    }
    section.hidden = this.hiddenText.length === 0;
    if (!this.hiddenText.length) {
      return;
    }
    const count = document.getElementById("hidden-count");
    if (count) {
      count.textContent = String(this.hiddenText.length);
    }
    const text = document.getElementById("hidden-text");
    if (text) {
      text.textContent = HiddenTextFinder.describe(this.hiddenText);
    }
  }

  /**
   * Put numbered pills under each answer, built from the citations that answer recorded.
   *
   * The runtime draws the chat and is the spec's, unchanged, so this watches the message
   * list instead of asking it to render anything. The citation list stays the full record.
   */
  startCitationPills() {
    if (this.pills) {
      return;
    }
    const container = document.querySelector('[data-ns-slot="chat"]');
    if (!container) {
      return;
    }
    this.pills = new CitationPills({
      container: container,
      citationsOf: () => this.citations,
      pageTextOf: (citation) => {
        const doc = this.slot(citation.document);
        const page = doc && doc.page(citation.page);
        return page ? page.text : "";
      },
      onPick: (citation) => this.openPage(citation.document, citation.page, citation.quote),
    }).start();
  }

  /**
   * Show the citations the agents recorded, each with its document, page and quote.
   */
  renderCitations() {
    const section = document.getElementById("citations");
    if (!section) {
      return;
    }
    section.hidden = this.citations.length === 0;
    const list = document.getElementById("citation-list");
    list.textContent = "";
    for (const citation of this.citations) {
      const item = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.className = "citation";
      button.dataset.page = String(citation.page);
      button.dataset.document = citation.document;
      const doc = document.createElement("span");
      doc.className = "citation-doc";
      doc.textContent = citation.document;
      const page = document.createElement("span");
      page.className = "citation-page";
      page.textContent = `p. ${citation.page}`;
      const quote = document.createElement("span");
      quote.className = "citation-quote";
      quote.textContent = `“${citation.quote}”`;
      button.append(doc, page, quote);
      button.addEventListener("click", () => this.openPage(citation.document, citation.page, citation.quote));
      item.append(button);
      list.append(item);
    }
    const count = document.getElementById("citation-count");
    if (count) {
      count.textContent = String(this.citations.length);
    }
  }

  /**
   * Open one page of one document, with the quote highlighted.
   *
   * @param {string} document "A" or "B".
   * @param {number} page The page number.
   * @param {string} quote The words to highlight.
   */
  openPage(document, page, quote) {
    const doc = this.slot(document);
    if (!doc) {
      return;
    }
    this.viewing = { document: document, page: page, quote: quote };
    this.render();
    if (typeof document !== "undefined") {
      const view = globalThis.document.getElementById("page-view");
      if (view) {
        view.scrollIntoView({ block: "center" });
      }
    }
  }

  /**
   * Show the page a citation points at, with the quote marked.
   */
  renderPageView() {
    const section = document.getElementById("page-view");
    if (!section) {
      return;
    }
    const view = this.viewing;
    const doc = view ? this.slot(view.document) : null;
    const page = doc && view ? doc.page(view.page) : null;
    section.hidden = !page;
    if (!page) {
      return;
    }
    const title = document.getElementById("page-view-title");
    if (title) {
      title.textContent = `Document ${view.document} · page ${page.number} of ${doc.pageCount}`;
    }
    const body = document.getElementById("page-view-text");
    body.textContent = "";
    for (const piece of DocumentPage.highlight(page.text, view.quote || "")) {
      if (piece.mark) {
        const mark = document.createElement("mark");
        mark.textContent = piece.mark;
        body.append(mark);
      } else {
        body.append(document.createTextNode(piece.text));
      }
    }
  }

  /**
   * Split a page's text around a quote, so the quote can be marked. Whitespace and case do
   * not have to match; an ellipsis joins two parts of the same page.
   *
   * @param {string} text The page's text.
   * @param {string} quote The quote to mark.
   * @return {object[]} Pieces, each with text or mark.
   */
  static highlight(text, quote) {
    const parts = String(quote || "").split(/\s*(?:…|\.\.\.)\s*/).map((part) => part.trim()).filter((part) => part.length >= 4);
    if (!parts.length) {
      return [{ text: text }];
    }
    const pieces = [];
    let rest = text;
    for (const part of parts) {
      const words = part.split(/\s+/).map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
      let match = null;
      try {
        match = new RegExp(words.join("\\s+"), "i").exec(rest);
      } catch {
        match = null;
      }
      if (!match) {
        continue;
      }
      pieces.push({ text: rest.slice(0, match.index) }, { mark: match[0] });
      rest = rest.slice(match.index + match[0].length);
    }
    pieces.push({ text: rest });
    return pieces;
  }

  /**
   * Show the fields that differ between the two documents, with both pages.
   */
  renderCompare() {
    const section = document.getElementById("compare");
    if (!section) {
      return;
    }
    const compared = this.compare();
    section.hidden = !compared.ok;
    if (!compared.ok) {
      return;
    }
    const body = document.getElementById("compare-body");
    const rows = compared.rows.filter((row) => row.differs);
    body.textContent = "";
    for (const row of rows) {
      const tr = document.createElement("tr");
      tr.className = "diff";
      const label = document.createElement("th");
      label.scope = "row";
      label.textContent = row.name.replace(/_/g, " ");
      const one = document.createElement("td");
      one.textContent = row.a ? row.a.value : "not stated";
      if (row.a) {
        const page = document.createElement("span");
        page.className = "page-ref";
        page.textContent = `p. ${row.a.page}`;
        one.append(page);
      }
      const two = document.createElement("td");
      two.textContent = row.b ? row.b.value : "not stated";
      if (row.b) {
        const page = document.createElement("span");
        page.className = "page-ref";
        page.textContent = `p. ${row.b.page}`;
        two.append(page);
      }
      tr.append(label, one, two);
      body.append(tr);
    }
    const count = document.getElementById("compare-count");
    if (count) {
      count.textContent = `${rows.length}`;
    }
    const empty = document.getElementById("compare-empty");
    if (empty) {
      empty.hidden = rows.length > 0;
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
      button.addEventListener("click", () => this.loadSample(button.dataset.sample, "A"));
    }
    const inputB = document.getElementById("doc-file-b");
    if (inputB) {
      inputB.addEventListener("change", () => {
        const file = inputB.files && inputB.files[0];
        if (file) {
          this.loadFile(file, "B");
        }
      });
    }
    for (const button of document.querySelectorAll("[data-sample-b]")) {
      button.addEventListener("click", () => this.loadSample(button.dataset.sampleB, "B"));
    }
    const closeView = document.getElementById("page-view-close");
    if (closeView) {
      closeView.addEventListener("click", () => {
        this.viewing = null;
        this.render();
      });
    }
    const forgetB = document.getElementById("second-forget");
    if (forgetB) {
      forgetB.addEventListener("click", () => {
        if (this.other && globalThis.confirm(`Forget ${this.other.name}? Its text leaves this tab.`)) {
          this.forget({ document: "B" });
        }
      });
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
