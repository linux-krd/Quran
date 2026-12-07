#!/usr/bin/env python3
"""Put turn.js next to the app:   python3 tools/get_libs.py path/to/turnjs4.zip
Download turnjs4.zip yourself from http://www.turnjs.com/ (Download button) - check the licence there (v3 is BSD on GitHub;
v4 adds features that are licensed separately). This script only copies lib/turn.min.js (or turn.js) into dist/lib/.
jQuery (MIT) is already included in dist/lib/jquery.min.js."""
import os, sys, zipfile
if len(sys.argv) != 2: sys.exit(__doc__)
dst = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "dist", "lib"); os.makedirs(dst, exist_ok=True)
z = zipfile.ZipFile(sys.argv[1]); names = z.namelist()
pick = next((n for n in names if n.lower().endswith("turn.min.js")), None) or next((n for n in names if n.lower().endswith("/turn.js") or n.lower() == "turn.js"), None)
if not pick: sys.exit("turn.min.js not found in the zip; contents: " + ", ".join(names[:20]))
open(os.path.join(dst, "turn.min.js"), "wb").write(z.read(pick)); print("copied", pick, "->", os.path.join(dst, "turn.min.js"))
