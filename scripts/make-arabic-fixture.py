#!/usr/bin/env python3
"""Make the Arabic page the Arabic OCR path is checked against.

Arabic needs a font that shapes its letters and a right-to-left layout, so this uses Pillow
with the RAQM layout engine and the Amiri font in tests/fixtures/fonts/ (SIL Open Font
License, from the google/fonts repository). Without RAQM the letters come out unjoined and
the fixture would test the wrong thing.

    python3 scripts/make-arabic-fixture.py     # writes tests/fixtures/arabic-invoice.pdf
"""
import pathlib

from PIL import Image, ImageDraw, ImageFont

LINES = [
    "فاتورة رقم INV-2027-0142",
    "شركة أطلس ستوديو، الدار البيضاء",
    "مدرسة نورث ويند، الرباط",
    "أعمال التصميم، يناير ......... 1 200,00",
    "المجموع الفرعي ......... 1 440,00",
    "الضريبة 20% ......... 288,00",
    "المجموع الإجمالي ......... 1 728,00 يورو",
    "تاريخ الفاتورة: 12/01/2027",
    "أجل الدفع: 15/02/2027",
    "شروط الدفع منصوص عليها في العقد.",
]


def main():
    width, height = 1240, 1754
    page = Image.new("RGB", (width, height), "white")
    draw = ImageDraw.Draw(page)
    font = ImageFont.truetype("tests/fixtures/fonts/Amiri-Regular.ttf", 40, layout_engine=ImageFont.Layout.RAQM)
    y = 160
    for line in LINES:
        draw.text((width - 120, y), line, fill="black", font=font, anchor="ra", direction="rtl", language="ar")
        y += 120
    out = pathlib.Path("tests/fixtures/arabic-invoice.pdf")
    page.save(out, "PDF", resolution=150)
    print(f"wrote {out}")


if __name__ == "__main__":
    main()
