// Measure the OCR pipeline on the scan-like image, with the same model the site ships.
import { createWorker } from "tesseract.js";
import { readFileSync } from "node:fs";

const truth = readFileSync("/tmp/scan.log", "utf8").split("GROUND_TRUTH_START")[1].trim();
const worker = await createWorker("eng", 1, {
  langPath: "/workspace/oawc/lib/tesseract",
  gzip: true,
  cachePath: "/tmp/tess-cache",
  logger: () => {},
});
const started = Date.now();
const { data } = await worker.recognize("/workspace/tools/scan-page.jpg");
const seconds = ((Date.now() - started) / 1000).toFixed(1);
await worker.terminate();

const words = (text) => text.toLowerCase().replace(/[^a-z0-9.,%/:€\s-]/g, " ").split(/\s+/).filter(Boolean);
const truthWords = words(truth);
const gotWords = words(data.text);
// Levenshtein over words, so a wrong word counts once.
const previous = Array.from({ length: gotWords.length + 1 }, (_, i) => i);
for (let i = 1; i <= truthWords.length; i += 1) {
  const row = [i];
  for (let j = 1; j <= gotWords.length; j += 1) {
    row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + (truthWords[i - 1] === gotWords[j - 1] ? 0 : 1));
  }
  previous.splice(0, previous.length, ...row);
}
const distance = previous[gotWords.length];
const accuracy = ((1 - distance / Math.max(truthWords.length, gotWords.length)) * 100).toFixed(1);
console.log("seconds:", seconds, "confidence:", data.confidence.toFixed(1));
console.log("truth words:", truthWords.length, "ocr words:", gotWords.length, "word edits:", distance, "word accuracy:", accuracy + "%");
console.log("--- text ---");
console.log(data.text.trim());
