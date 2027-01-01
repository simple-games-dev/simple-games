#!/usr/bin/env python3
"""Makes the small square pictures for the grid menu: images/<game>.jpg -> images/thumbs/<game>.webp

Run it after adding a game (needs Pillow):   python3 tools/make-thumbs.py
A game without a small picture still shows up in the grid, it just loads its big one.
"""
import re
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
SIZE = 256   # the squares are about 85-130 px wide; phones have 2-3 pixels per px

out = ROOT / 'images' / 'thumbs'
out.mkdir(exist_ok=True)
page = (ROOT / 'index.html').read_text(encoding='utf-8')
for src in sorted(set(re.findall(r'<div class="art"><img src="(images/[^"]+)"', page))):
    pic = ImageOps.fit(Image.open(ROOT / src).convert('RGB'), (SIZE, SIZE), Image.LANCZOS)
    to = out / (Path(src).stem + '.webp')
    pic.save(to, quality=78, method=6)
    print(f'{to.relative_to(ROOT)}  {to.stat().st_size // 1024} KB')
