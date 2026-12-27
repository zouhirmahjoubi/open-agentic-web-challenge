# Make a scan-like image of a page: text drawn at 200 dpi, then rotated a little, softened,
# JPEG-compressed and given sensor noise, like a page from a flatbed or a phone.
import random
from PIL import Image, ImageDraw, ImageFilter, ImageFont

LINES = [
    ("INVOICE", 26),
    ("", 12),
    ("Atlas Studio SARL", 18),
    ("12 Rue des Orangers, 20250 Casablanca", 15),
    ("", 12),
    ("From: Atlas Studio SARL, Casablanca", 15),
    ("Bill to: Northwind School, Rabat", 15),
    ("", 12),
    ("Invoice No: INV-2027-0142", 15),
    ("Invoice date: 12/01/2027", 15),
    ("Due date: 15/02/2027", 15),
    ("", 12),
    ("Design retainer, January ......... 1 200,00 EUR", 15),
    ("Extra revisions, 3 rounds ......... 240,00 EUR", 15),
    ("Subtotal ......... 1 440,00 EUR", 15),
    ("VAT 20% ......... 288,00 EUR", 15),
    ("Total ......... 1 728,00 EUR", 17),
    ("", 12),
    ("Payment is due within 30 days of the invoice date.", 15),
    ("Late payment attracts a penalty of 1.5% per month.", 15),
]

W, H = 1654, 2339  # A4 at 200 dpi
image = Image.new("L", (W, H), 252)
draw = ImageDraw.Draw(image)
y = 170
for text, size in LINES:
    font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf", size * 2)
    if text:
        draw.text((170, y), text, fill=25, font=font)
    y += size * 2 + 18
image = image.rotate(0.6, resample=Image.BICUBIC, expand=False, fillcolor=252)
image = image.filter(ImageFilter.GaussianBlur(0.6))
# Uneven lighting and sensor noise.
pixels = image.load()
for _ in range(60000):
    x = random.randrange(W); y2 = random.randrange(H)
    pixels[x, y2] = max(0, min(255, pixels[x, y2] + random.randint(-28, 28)))
image.save("/workspace/tools/scan-page.jpg", quality=62)
print("wrote /workspace/tools/scan-page.jpg")
print("GROUND_TRUTH_START")
print(" ".join(text for text, _ in LINES if text))
