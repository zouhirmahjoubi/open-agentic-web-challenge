// Straighten a scanned page before it is read, using the angle the reader itself saw.
//
// A phone photo of a contract is the normal case, and a page tilted by a few degrees is
// where OCR fails worst: the engine still returns text, just confidently wrong text. The
// angle is measured from the baselines of the words the first read found, so there is no
// second guess about where the text is: the reader's own answer is the measurement.
//
// An image heuristic was tried first and thrown away. It lined up ink into rows and kept
// the sharpest angle, and on real pages it returned zero: real ink is sparse and grey, and
// the page's border is a straight edge that lines up at zero degrees and outvotes the text.

/** Below this many words, there is not enough to measure a tilt from. */
export const MIN_WORDS = 8;

/**
 * Below this angle in degrees, a page is straight enough and turning it only blurs it. It
 * is deliberately above the noise a straight page shows: a level scan's word boxes drift by
 * about a degree, and claiming to have straightened a page that was already straight is a
 * false statement about what the site did.
 */
export const MIN_ANGLE = 1.5;

/** Beyond this angle in degrees, it is not a skew but a page drawn some other way. */
export const MAX_ANGLE = 12;

/** The angle steps tried, in degrees. */
export const SKEW_STEP = 0.25;

/**
 * The angle the page is tilted by, in degrees, measured from where the words sit.
 *
 * Words that share a line of text share a height. So for each candidate angle, every word
 * is slid sideways onto a row, and the angle kept is the one whose rows are most crowded,
 * because that is the angle at which words from the same line land on the same row. Only
 * the reader's own word boxes are used: no pixels, no edges, and nothing that a page's
 * border or a photograph's lighting can bend.
 *
 * @param {object[]} words Each with a box: x0, y0, x1, y1, in the page's own pixels.
 * @return {number} The tilt in degrees, positive when the text runs downhill to the right,
 *   or 0 when there is not enough to measure.
 */
export function angleFromWordBoxes(words) {
  const centres = [];
  for (const word of words || []) {
    const box = word && (word.bbox || word);
    const x0 = Number(box && box.x0);
    const y0 = Number(box && box.y0);
    const x1 = Number(box && box.x1);
    const y1 = Number(box && box.y1);
    if (![x0, y0, x1, y1].every(Number.isFinite)) {
      continue;
    }
    // A box a couple of pixels wide is a speck, and its centre says nothing.
    if (Math.abs(x1 - x0) < 6 || Math.abs(y1 - y0) < 4) {
      continue;
    }
    centres.push([(x0 + x1) / 2, (y0 + y1) / 2]);
  }
  if (centres.length < MIN_WORDS) {
    return 0;
  }
  const top = Math.min(...centres.map((one) => one[1]));
  const bottom = Math.max(...centres.map((one) => one[1]));
  const rows = new Int32Array(Math.ceil(bottom - top) + 2);
  let best = 0;
  let bestScore = -1;
  for (let angle = -MAX_ANGLE; angle <= MAX_ANGLE + 1e-9; angle += SKEW_STEP) {
    rows.fill(0);
    const slope = Math.tan((angle * Math.PI) / 180);
    for (const [x, y] of centres) {
      const row = Math.round(y - x * slope - top);
      if (row >= 0 && row < rows.length) {
        rows[row] += 1;
      }
    }
    let sum = 0;
    let sumSquares = 0;
    for (const count of rows) {
      sum += count;
      sumSquares += count * count;
    }
    // Crowding, not spread: the same ordering as the variance, without the division.
    const score = sumSquares - (sum * sum) / rows.length;
    if (score > bestScore) {
      bestScore = score;
      best = angle;
    }
  }
  return Math.abs(best) < MIN_ANGLE ? 0 : Math.round(best * 10) / 10;
}

/**
 * The same page, turned upright and with the corners filled in white.
 *
 * @param {HTMLCanvasElement} canvas The page as drawn.
 * @param {number} angle The tilt in degrees, as angleFromWordBoxes reports it.
 * @return {HTMLCanvasElement} The straightened page, or the original when it is already
 *   straight or when there is no canvas to draw on.
 */
export function deskewCanvas(canvas, angle) {
  if (!canvas || !angle || typeof document === "undefined") {
    return canvas;
  }
  const radians = (Math.abs(angle) * Math.PI) / 180;
  const width = canvas.width;
  const height = canvas.height;
  const turned = document.createElement("canvas");
  turned.width = Math.round(width * Math.cos(radians) + height * Math.sin(radians));
  turned.height = Math.round(height * Math.cos(radians) + width * Math.sin(radians));
  const context = turned.getContext("2d");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, turned.width, turned.height);
  context.translate(turned.width / 2, turned.height / 2);
  // The page is turned back by the angle it was found to be tilted by.
  context.rotate((-angle * Math.PI) / 180);
  context.drawImage(canvas, -width / 2, -height / 2);
  return turned;
}

/**
 * Read a page with OCR, straightening it first when the first read shows it is tilted.
 *
 * The first read is not thrown away: when the page turns out to be straight, or when there
 * were too few words to tell, its answer is the answer. When it is tilted, the page is
 * turned and read again, and the second read is the one reported, unless the turn made the
 * page read clearly worse, in which case the first read stands and the page was not turned.
 *
 * @param {HTMLCanvasElement} canvas The page as drawn.
 * @param {function(HTMLCanvasElement): Promise<object>} recognize The OCR call, returning
 *   the text, the confidence and the words' boxes.
 * @return {Promise<object>} The text, the confidence, the tilt that was corrected in
 *   degrees (0 when the page was straight), and how many reads it took.
 */
export async function readUpright(canvas, recognize) {
  const first = await recognize(canvas);
  const angle = angleFromWordBoxes(first && first.words);
  if (!angle) {
    return { ...first, skew: 0, reads: 1 };
  }
  const second = await recognize(deskewCanvas(canvas, angle));
  if (Number(second.confidence) < Number(first.confidence) - 10) {
    return { ...first, skew: 0, reads: 2 };
  }
  return { ...second, skew: angle, reads: 2 };
}
