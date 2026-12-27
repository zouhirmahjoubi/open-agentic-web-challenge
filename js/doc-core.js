// The document engine: it turns a document's text into pages you can search, and pulls
// candidate facts out of it. It has no DOM and no network calls, so the page and the
// action bridge share it, and Node tests can run it directly.
//
// Nothing here decides what a document means. It finds candidates and the page each one
// sits on; the agents check them against the text before they report anything.

/** The most pages one document may have. */
export const MAX_PAGES = 120;

/** The most characters one document may have. */
export const MAX_CHARS = 600000;

/** The longest snippet a search result carries, in characters. */
export const SNIPPET_CHARS = 260;

/** Words too common to narrow a search. English, French and a little Arabic. */
const STOPWORDS = new Set([
  "the", "and", "for", "are", "but", "not", "you", "all", "any", "can", "had", "her",
  "was", "one", "our", "out", "day", "get", "has", "him", "his", "how", "its", "may",
  "new", "now", "old", "see", "two", "who", "did", "she", "use", "with", "this", "that",
  "from", "have", "they", "will", "what", "when", "where", "which", "there", "their",
  "them", "then", "than", "been", "were", "does", "into", "about", "would", "could",
  "should", "your", "ours", "must", "also", "such", "only", "over", "under", "more",
  "most", "some", "each", "other", "many", "much", "very", "just", "like", "said",
  "les", "des", "une", "aux", "que", "qui", "quoi", "dans", "pour", "par", "sur", "avec",
  "sans", "est", "sont", "être", "avoir", "fait", "cette", "cet", "ces", "son", "ses",
  "leur", "nous", "vous", "ils", "elles", "elle", "lui", "plus", "moins", "tout", "tous",
  "toute", "comme", "mais", "donc", "alors", "entre", "vers", "chez", "peut", "doit",
  "في", "من", "على", "إلى", "عن", "أن", "هذا", "هذه", "ذلك", "التي", "الذي", "مع", "لا",
]);

/**
 * One page of a document: its number, counted from 1, and its text.
 */
export class DocPage {
  /**
   * @param {number} number The page number, counted from 1.
   * @param {string} text The page's text.
   */
  constructor(number, text) {
    this.number = number;
    this.text = text;
  }
}

/**
 * A document, split into pages and ready to search.
 */
export class DocIndex {
  /**
   * @param {object} input The document's parts.
   * @param {string} input.name The file name, or the sample's name.
   * @param {string} input.kind "pdf", "text" or "sample".
   * @param {string} input.source Where it came from: "file", "sample" or "peer".
   * @param {DocPage[]} input.pages The pages.
   */
  constructor({ name, kind, source, pages }) {
    this.name = name || "Untitled document";
    this.kind = kind || "text";
    this.source = source || "file";
    this.pages = pages;
    this.chars = pages.reduce((total, page) => total + page.text.length, 0);
  }

  /**
   * Build an index from text that may carry page breaks: a form feed, or a line such as
   * "--- page 2 ---". Text with neither is one page.
   *
   * @param {string} text The document's text.
   * @param {object} meta The name, kind and source.
   * @return {DocIndex} The index.
   */
  static fromText(text, meta = {}) {
    const clean = DocIndex.normalize(text).slice(0, MAX_CHARS);
    const parts = DocIndex.splitPages(clean).slice(0, MAX_PAGES);
    const pages = parts.map((part, index) => new DocPage(index + 1, part.trim()));
    return new DocIndex({
      name: meta.name,
      kind: meta.kind || "text",
      source: meta.source || "file",
      pages: pages.length ? pages : [new DocPage(1, "")],
    });
  }

  /**
   * Build an index from pages that are already separate, as a PDF reader returns them.
   *
   * @param {string[]} pageTexts One string per page.
   * @param {object} meta The name, kind and source.
   * @return {DocIndex} The index.
   */
  static fromPages(pageTexts, meta = {}) {
    let budget = MAX_CHARS;
    const pages = [];
    for (const text of pageTexts.slice(0, MAX_PAGES)) {
      if (budget <= 0) {
        break;
      }
      const clean = DocIndex.normalize(text).slice(0, budget);
      budget -= clean.length;
      pages.push(new DocPage(pages.length + 1, clean.trim()));
    }
    return new DocIndex({
      name: meta.name,
      kind: meta.kind || "pdf",
      source: meta.source || "file",
      pages: pages.length ? pages : [new DocPage(1, "")],
    });
  }

  /**
   * Tidy text without changing its words: line endings, tabs, runs of blank lines.
   *
   * @param {string} text The raw text.
   * @return {string} The tidy text.
   */
  static normalize(text) {
    return String(text || "")
      .replace(/\r\n?/g, "\n")
      .replace(/\t/g, " ")
      .replace(/[ \u00a0]{2,}/g, " ")
      .replace(/ *\n */g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  /**
   * Cut text into pages.
   *
   * @param {string} text The tidy text.
   * @return {string[]} One string per page.
   */
  static splitPages(text) {
    if (text.includes("\f")) {
      return text.split("\f");
    }
    const marker = /^[ \t]*[-=*]{0,4}[ \t]*(?:page|صفحة)[ \t]+\d+[ \t]*[-=*]{0,4}[ \t]*$/gim;
    const found = text.split(marker);
    return found.length > 1 ? found.filter((part) => part.trim().length) : [text];
  }

  /**
   * The number of pages.
   *
   * @return {number} The page count.
   */
  get pageCount() {
    return this.pages.length;
  }

  /**
   * The whole document as text, with a page marker before each page after the first.
   *
   * @return {string} The text.
   */
  fullText() {
    const parts = [];
    for (const page of this.pages) {
      if (page.number > 1) {
        parts.push(`--- page ${page.number} ---`);
      }
      parts.push(page.text);
    }
    return parts.join("\n");
  }

  /**
   * One page.
   *
   * @param {number} number The page number, counted from 1.
   * @return {DocPage|null} The page, or null when there is no such page.
   */
  page(number) {
    return this.pages.find((page) => page.number === number) || null;
  }

  /**
   * The words that narrow a search: lower case, without punctuation or stopwords.
   *
   * @param {string} text Any text.
   * @return {string[]} The words, in order, without duplicates.
   */
  static words(text) {
    const found = String(text || "").toLowerCase().match(/[a-z0-9\u00c0-\u024f\u0600-\u06ff][a-z0-9\u00c0-\u024f\u0600-\u06ff'’_-]*/g) || [];
    const words = [];
    for (const raw of found) {
      const word = raw.replace(/^[-_']+|[-_']+$/g, "");
      if (word.length < 2 || STOPWORDS.has(word) || words.includes(word)) {
        continue;
      }
      words.push(word);
    }
    return words;
  }

  /**
   * The passages of one page: blank-line blocks, or windows of about forty words when the
   * page has no blank lines. Passages are what a search scores, so a short precise block
   * beats a long page that mentions a word once.
   *
   * @param {DocPage} page The page.
   * @return {object[]} Passages, each with its page, its text and its word count.
   */
  static passagesOf(page) {
    const blocks = page.text.split(/\n\s*\n/).map((block) => block.trim()).filter((block) => block.length > 0);
    const passages = [];
    for (const block of blocks) {
      const words = block.split(/\s+/);
      if (words.length <= 90) {
        passages.push({ page: page.number, text: block, words: words.length });
        continue;
      }
      for (let at = 0; at < words.length; at += 60) {
        const slice = words.slice(at, at + 80);
        passages.push({ page: page.number, text: slice.join(" "), words: slice.length });
        if (at + 80 >= words.length) {
          break;
        }
      }
    }
    return passages;
  }

  /**
   * Score the document's passages for a query with BM25, then fuse in what a bag of words
   * cannot see: an exact phrase, and query words that sit next to each other.
   *
   * BM25 is the ranking function search engines use for short passages: it rewards a
   * frequent query word, discounts words that are common in this document (idf), and
   * normalises by passage length so a long block cannot win on size alone.
   *
   * @param {string} query What to look for. A "quoted phrase" scores higher.
   * @param {object} options The search's limits.
   * @param {number|null} options.page Search only this page.
   * @param {number} options.limit How many results at most.
   * @return {object[]} Matches, best first, each with page, score, snippet and matched words.
   */
  search(query, { page = null, limit = 6 } = {}) {
    const asked = String(query || "");
    const words = DocIndex.words(asked);
    const phrases = [];
    for (const match of asked.matchAll(/"([^"]{2,80})"/g)) {
      phrases.push(match[1].toLowerCase());
    }
    if (!words.length && !phrases.length) {
      return [];
    }
    const passages = [];
    for (const docPage of this.pages) {
      if (page && docPage.number !== page) {
        continue;
      }
      passages.push(...DocIndex.passagesOf(docPage));
    }
    if (!passages.length) {
      return [];
    }
    const lower = passages.map((passage) => passage.text.toLowerCase());
    const tokens = lower.map((text) => DocIndex.words(text));
    const average = passages.reduce((total, passage) => total + passage.words, 0) / passages.length || 1;
    // idf: a word that appears in many passages tells you less than a rare one.
    const idf = new Map();
    for (const word of words) {
      let seen = 0;
      for (const list of tokens) {
        if (list.includes(word)) {
          seen += 1;
        }
      }
      idf.set(word, Math.log(1 + (passages.length - seen + 0.5) / (seen + 0.5)));
    }
    const k1 = 1.2;
    const b = 0.75;
    const scored = [];
    for (const [at, passage] of passages.entries()) {
      let score = 0;
      const matched = [];
      for (const word of words) {
        const count = tokens[at].filter((token) => token === word).length;
        if (!count) {
          continue;
        }
        matched.push(word);
        const saturation = (count * (k1 + 1)) / (count + k1 * (1 - b + (b * passage.words) / average));
        score += (idf.get(word) || 0.5) * saturation;
      }
      // Fusion: an exact phrase, and query words that sit next to each other.
      const text = lower[at];
      for (const phrase of phrases) {
        if (text.includes(phrase)) {
          score += 2.5;
          if (!matched.includes(phrase)) {
            matched.push(phrase);
          }
        }
      }
      for (const pair of DocIndex.adjacentPairs(asked)) {
        if (text.includes(pair)) {
          score += 1.2;
        }
      }
      if (score <= 0) {
        continue;
      }
      scored.push({
        page: passage.page,
        score: Math.round(score * 1000) / 1000,
        matched: matched,
        snippet: DocIndex.snippet(passage.text, matched.length ? matched : words),
      });
    }
    scored.sort((left, right) => right.score - left.score || left.page - right.page);
    return scored.slice(0, Math.max(1, Math.min(limit, 12)));
  }

  /**
   * Two-word joins of the query, so a passage holding "late payment" beats one holding the
   * words apart.
   *
   * @param {string} query The query as typed.
   * @return {string[]} The pairs, lower case.
   */
  static adjacentPairs(query) {
    const words = DocIndex.words(query);
    const pairs = [];
    for (let at = 0; at + 1 < words.length; at += 1) {
      pairs.push(`${words[at]} ${words[at + 1]}`);
    }
    return pairs;
  }

  /**
   * How often a word appears in text.
   *
   * @param {string} haystack Lower-case text.
   * @param {string} word The word or phrase.
   * @return {number} The count.
   */
  static countOf(haystack, word) {
    let count = 0;
    let at = haystack.indexOf(word);
    while (at !== -1 && count < 50) {
      count += 1;
      at = haystack.indexOf(word, at + word.length);
    }
    return count;
  }

  /**
   * The passage around the first match, with the page's own line breaks kept to one line.
   *
   * @param {string} text The page's text.
   * @param {string[]} words The words that matched.
   * @return {string} The passage.
   */
  static snippet(text, words) {
    const lower = text.toLowerCase();
    let at = -1;
    for (const word of words) {
      const found = lower.indexOf(word);
      if (found !== -1 && (at === -1 || found < at)) {
        at = found;
      }
    }
    if (at === -1) {
      at = 0;
    }
    const start = Math.max(0, at - 90);
    const end = Math.min(text.length, at + SNIPPET_CHARS);
    const passage = text.slice(start, end).replace(/\s*\n\s*/g, " ").trim();
    return `${start > 0 ? "…" : ""}${passage}${end < text.length ? "…" : ""}`;
  }
}
