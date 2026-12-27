#!/usr/bin/env python3
"""Make the rotated-page fixture the deskew check is judged on.

A skew estimator that is only tested on lines drawn by hand will pass and do nothing on a
real page: real pages are anti-aliased grey, their ink is sparse, and their border is a
straight edge that lines up at zero degrees. So the fixture is a rendered page of text,
turned by a known angle, made by this script so the angle and the words are known exactly.

    python3 scripts/make-skewed-fixture.py            # writes tests/fixtures/skewed-page.pdf
    python3 scripts/make-skewed-fixture.py --angle 8  # a different tilt, for a quick check

Needs Pillow. The page is 150 dpi, so a browser that renders it at 2.2 scale sees it at
about 330 dpi, which is the resolution the OCR path actually uses.
"""
import argparse
import pathlib

from PIL import Image, ImageDraw, ImageFont

LINES = [
    "INVOICE INV-2027-0142",
    "Atlas Studio SARL, Casablanca",
    "Northwind School, Rabat",
    "Design retainer, January ......... 1 200,00",
    "Extra revisions, 3 rounds ......... 240,00",
    "Subtotal ......... 1 440,00",
    "VAT 20% ......... 288,00",
    "Total ......... 1 728,00 EUR",
    "Issued 12/01/2027",
    "Due 15/02/2027",
]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--angle", type=float, default=6.0, help="degrees of tilt, clockwise")
    parser.add_argument("--out", default="tests/fixtures/skewed-page.pdf")
    args = parser.parse_args()

    width, height = 1240, 1754
    page = Image.new("RGB", (width, height), "white")
    draw = ImageDraw.Draw(page)
    font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 34)
    y = 160
    for line in LINES:
        draw.text((140, y), line, fill="black", font=font)
        y += 110
    turned = page.rotate(-args.angle, resample=Image.BICUBIC, expand=False, fillcolor="white")
    out = pathlib.Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    turned.save(out, "PDF", resolution=150)
    print(f"wrote {out} ({args.angle} degrees)")


if __name__ == "__main__":
    main()
