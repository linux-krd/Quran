#!/usr/bin/env python3
"""Optional: bundle the calligraphic surah-name font (QUL "surah name v4", ligatures surah001..114) so the app does not download it.
   python3 tools/get_fonts.py      ->  dist/fonts/surah-name-v4.ttf
Translation / tafsir text uses the fonts installed on your computer (Settings -> Appearance -> Side content), nothing to bundle."""
import os, urllib.request
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = os.path.join(ROOT, "dist", "fonts"); os.makedirs(OUT, exist_ok=True)
files = {"surah-name-v4.ttf": "https://static-cdn.tarteel.ai/qul/fonts/surah-names/v4/surah-name-v4.ttf"}
for name, url in files.items():
    dst = os.path.join(OUT, name)
    if os.path.exists(dst): print("have", name); continue
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        open(dst, "wb").write(urllib.request.urlopen(req, timeout=60).read()); print("ok  ", name)
    except Exception as e:
        print("FAIL", name, e)
