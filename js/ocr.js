// OCR for pages that carry no text layer: a scanned page, a photograph of paper, an image
// file. tesseract.js runs the engine in a Web Worker with WebAssembly, and every file it
// needs is served from this site's own lib/tesseract/, so no third-party script runs here.
//
// What it can and cannot read is stated on the page and in the README, and measured there
// too: printed text in a common font at a reasonable size reads well; handwriting,
// decorative fonts, very small print, tables with ruled lines and low-contrast scans do not.

/** Where this site keeps the engine, its worker and the English model. */
const BASE = new URL("../lib/tesseract/", import.meta.url).href;

/** The language pack the site ships: English, the fast model. */
const LANGUAGE = "eng";

/**
 * Reads text from a canvas or an image, with one engine shared by every page.
 */
export class OcrReader {
  /** The worker, once it is up. */
  static worker = null;

  /** The promise that starts the worker, so two pages never start two of them. */
  static starting = null;

  /**
   * Start the engine if it is not running.
   *
   * @return {Promise<object>} The tesseract.js worker.
   * @raises Error When the engine is missing or cannot start.
   */
  static async ready() {
    if (OcrReader.worker) {
      return OcrReader.worker;
    }
    if (OcrReader.starting) {
      return OcrReader.starting;
    }
    const tesseract = globalThis.Tesseract;
    if (!tesseract) {
      throw new Error("The OCR engine did not load, so a scanned page cannot be read. Reload the page and try again.");
    }
    OcrReader.starting = (async () => {
      const worker = await tesseract.createWorker(LANGUAGE, 1, {
        workerPath: `${BASE}worker.min.js`,
        corePath: `${BASE}tesseract-core-simd.wasm.js`,
        langPath: BASE,
        gzip: true,
        workerBlobURL: false,
        logger: () => {},
      });
      OcrReader.worker = worker;
      return worker;
    })();
    return OcrReader.starting;
  }

  /**
   * Read the text in an image or a canvas.
   *
   * @param {HTMLCanvasElement|HTMLImageElement|string} source What to read.
   * @return {Promise<object>} The text, and the engine's own confidence from 0 to 100.
   * @raises Error When the engine cannot start or the image cannot be read.
   */
  static async recognize(source) {
    const worker = await OcrReader.ready();
    const { data } = await worker.recognize(source);
    // Where each word sits, so the page's tilt can be measured from the same read that
    // produced the text rather than guessed at from the image. The engine's own baseline
    // for a word is a level segment, so it carries no tilt: the boxes do.
    const words = (data.words || [])
      .map((word) => word && word.bbox)
      .filter((bbox) => bbox && Number.isFinite(Number(bbox.x1)))
      .map((bbox) => ({ x0: bbox.x0, y0: bbox.y0, x1: bbox.x1, y1: bbox.y1 }));
    return {
      text: String(data.text || "").trim(),
      confidence: Number(data.confidence) || 0,
      words: words,
    };
  }

  /**
   * Stop the engine and free its memory. The next page starts it again.
   *
   * @return {Promise<void>} Resolves when it has stopped.
   */
  static async stop() {
    if (OcrReader.worker) {
      const worker = OcrReader.worker;
      OcrReader.worker = null;
      OcrReader.starting = null;
      await worker.terminate();
    }
  }
}
