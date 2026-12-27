// Which language a page is written in, so the reader uses the right model for it.
//
// A French or Arabic invoice read with the English model comes back as confident nonsense:
// the reader does not fail, it transliterates. The languages the site ships a model for are
// the ones it can name, and nothing else is guessed at: a page whose language is unclear is
// read as English and said to be so.

/** The languages this site ships an OCR model for, with the words that give each away. */
export const LANGUAGES = [
  {
    code: "en",
    name: "English",
    model: "eng",
    words: ["the", "and", "of", "to", "in", "is", "for", "with", "on", "that", "this", "from", "total", "due", "date", "invoice", "amount", "paid", "terms", "page"],
  },
  {
    code: "fr",
    name: "French",
    model: "fra",
    words: ["le", "la", "les", "des", "du", "et", "est", "pour", "avec", "sur", "dans", "une", "que", "qui", "aux", "par", "total", "montant", "date", "facture", "échéance", "tva", "page"],
    marks: /[àâçéèêëîïôûùüœ]/gi,
  },
  {
    code: "ar",
    name: "Arabic",
    model: "ara",
    words: ["في", "من", "على", "إلى", "أن", "هذا", "هذه", "مع", "عن", "المجموع", "التاريخ", "فاتورة"],
    marks: /[\u0600-\u06ff]/g,
  },
];

/** The language read when nothing else is clear. */
export const DEFAULT_LANGUAGE = "en";

/**
 * The language a page is written in.
 *
 * Words are counted, not guessed at: each language's common words that appear in the text
 * are counted, and a script's own letters (Arabic, or French's accents) are strong evidence
 * on their own. The winner is only named when it is clearly ahead, because a wrong language
 * model reads a page worse than the default one.
 *
 * @param {string} text The page's text.
 * @return {{code: string, name: string, model: string, confident: boolean}} The language,
 *   which is English when the text is empty or unclear.
 */
export function detectLanguage(text) {
  const plain = String(text || "").toLowerCase();
  const words = plain.split(/[^a-z\u00c0-\u024f\u0600-\u06ff]+/).filter(Boolean);
  const total = words.length;
  const fallback = LANGUAGES.find((one) => one.code === DEFAULT_LANGUAGE);
  if (!total) {
    return { code: fallback.code, name: fallback.name, model: fallback.model, confident: false };
  }
  const seen = new Map();
  for (const word of words) {
    seen.set(word, (seen.get(word) || 0) + 1);
  }
  const scores = LANGUAGES.map((language) => {
    let score = 0;
    for (const word of language.words) {
      score += seen.get(word) || 0;
    }
    if (language.marks) {
      const marks = (plain.match(language.marks) || []).length;
      // Accents and Arabic letters are worth several common words: a page does not carry
      // them by accident, and one "é" is better evidence than one "le".
      score += marks * 3;
    }
    return { language, score };
  });
  scores.sort((one, two) => two.score - one.score);
  const [best, second] = scores;
  // Two common words, and clearly ahead of the next language: below that the page is read
  // as English rather than risking a model that would make it worse.
  const confident = best.score >= 2 && best.score >= second.score * 1.5;
  if (!confident) {
    return { code: fallback.code, name: fallback.name, model: fallback.model, confident: false };
  }
  return { code: best.language.code, name: best.language.name, model: best.language.model, confident: true };
}

/** The OCR model name for a language code, falling back to English. */
export function modelFor(code) {
  const found = LANGUAGES.find((one) => one.code === String(code || "").toLowerCase());
  return found ? found.model : "eng";
}
