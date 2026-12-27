// A fingerprint for the document, so a citation can name the exact bytes it came from.
//
// The hash is of the file itself, and of each page's extracted text. Together they let two
// people say they are talking about the same document without sending it to each other,
// and they make a citation checkable later: if the text behind a quote has changed, its
// page hash has too. Nothing is uploaded to compute them; it is the browser's own digest.

/** How much of a hash is shown to a visitor: enough to compare by eye, short enough to read. */
export const SHOWN = 12;

/**
 * The SHA-256 of some bytes, as lower-case hex.
 *
 * @param {ArrayBuffer|Uint8Array} bytes What to hash.
 * @return {Promise<string>} The digest.
 */
export async function sha256(bytes) {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", view);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * The document's fingerprints: the file, and each page's text.
 *
 * @param {ArrayBuffer|Uint8Array|null} bytes The file as it was read, or null for a sample.
 * @param {string[]} pageTexts Each page's text, in order.
 * @return {Promise<object>} The file's hash (or an empty string), the pages' hashes, and the
 *   short form a visitor sees.
 */
export async function fingerprint(bytes, pageTexts) {
  const pages = [];
  for (const text of pageTexts || []) {
    pages.push(await sha256(new TextEncoder().encode(String(text))));
  }
  const file = bytes ? await sha256(bytes) : "";
  const short = (file || pages[0] || "").slice(0, SHOWN);
  return { file, pages, short };
}
