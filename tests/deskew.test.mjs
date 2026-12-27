// The angle has to be right, and it has to be right on a page that was really turned: the
// first attempt at this passed tests on drawn lines and did nothing on a real page.
import assert from "node:assert/strict";
import { test } from "node:test";
import { angleFromWordBoxes, MIN_WORDS } from "../js/deskew.js";

/** Word boxes laid out on `lines` lines of text tilted by `degrees`. */
function words(lines, perLine, degrees, { width = 90, height = 22 } = {}) {
  const slope = Math.tan((degrees * Math.PI) / 180);
  const boxes = [];
  for (let line = 0; line < lines; line += 1) {
    const y = 120 + line * 60;
    for (let word = 0; word < perLine; word += 1) {
      const x = 80 + word * 110;
      const dy = Math.round(x * slope);
      boxes.push({ bbox: { x0: x, y0: y + dy, x1: x + width, y1: y + dy + height } });
    }
  }
  return boxes;
}

test("a straight page measures zero", () => {
  assert.equal(angleFromWordBoxes(words(8, 5, 0)), 0);
});

test("a page tilted six degrees downhill measures six", () => {
  assert.equal(angleFromWordBoxes(words(8, 5, 6)), 6);
});

test("a page tilted the other way measures a negative angle", () => {
  const found = angleFromWordBoxes(words(8, 5, -5));
  assert.ok(found < -4 && found > -6, `expected about -5, got ${found}`);
});

test("a speck of a box does not decide the page", () => {
  const boxes = words(8, 5, 4);
  boxes.push({ bbox: { x0: 10, y0: 10, x1: 12, y1: 11 } });
  boxes.push({ bbox: { x0: 10, y0: 300, x1: 300, y1: 301 } });
  const found = angleFromWordBoxes(boxes);
  assert.ok(Math.abs(found - 4) <= 0.5, `expected about 4, got ${found}`);
});

test("too few words is not a measurement", () => {
  assert.equal(angleFromWordBoxes(words(1, MIN_WORDS - 1, 6)), 0);
  assert.equal(angleFromWordBoxes([]), 0);
  assert.equal(angleFromWordBoxes(null), 0);
});

test("a box with a missing coordinate is skipped, not counted as zero", () => {
  const boxes = words(8, 5, 3);
  boxes.push({ bbox: { x0: 1, y0: 2 } });
  assert.ok(Math.abs(angleFromWordBoxes(boxes) - 3) <= 0.5);
});
