"""Puts pictures side by side. Usage: python tools/sheet.py out.jpg width columns a.jpg b.jpg ..."""

import sys
from PIL import Image, ImageDraw

out, w, cols, files = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4:]
h = w * 9 // 16
rows = -(-len(files) // cols)
s = Image.new("RGB", (w * cols, h * rows))
d = ImageDraw.Draw(s)
for k, f in enumerate(files):
    at = (k % cols * w, k // cols * h)
    s.paste(Image.open(f).convert("RGB").resize((w, h), Image.LANCZOS), at)
    d.rectangle((at[0], at[1], at[0] + 170, at[1] + 14), fill="black")
    d.text((at[0] + 4, at[1] + 1), "/".join(f.replace("\\", "/").split("/")[-2:])[:-4], fill="white")
s.save(out, quality=88)
