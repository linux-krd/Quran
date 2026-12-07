#!/usr/bin/env python3
"""Offline data builder for the Quran app (run once on a machine with internet, BEFORE `cargo tauri build`).

  python3 tools/fetch_data.py fonts
        downloads the 604 QCF-V1 page fonts from the Quran Foundation CDN
        (https://verses.quran.foundation/fonts/quran/hafs/v1/woff2/pN.woff2)  ->  dist/data/fonts/

  python3 tools/fetch_data.py pages --words qpc-v1-glyph-codes-wbw.json --layout qpc-v1-15-lines.db [--ayahs ayah-meta.json]
        builds dist/data/pages/1..604.json from the two QUL exports (no login-free API needed):
          https://qul.tarteel.ai/resources/quran-script      ->  "QPC V1 Glyphs - Word by Word"  (download json)
          https://qul.tarteel.ai/resources/mushaf-layout     ->  "QPC V1 15 lines" layout        (download sqlite)
        optional --ayahs = QUL "QPC V1 Glyph codes - Ayah by Ayah" json (adds the exact hizb number to the page side box)
        (.zip downloads are fine, they are unpacked automatically)

  python3 tools/fetch_data.py pages --legacy [--base URL --token T --client ID]
        asks the quran.com v4 API page by page. The old unauthenticated api.quran.com is being retired; the official
        https://apis.quran.foundation/content/api/v4 needs a client id + token (--base/--token/--client).
"""
import argparse, json, os, re, sqlite3, sys, time, zipfile, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "dist", "data")
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) QuranApp/0.1"}
FONT_URL = "https://verses.quran.foundation/fonts/quran/hafs/v1/{ext}/p{p}.{ext}"
AR = str.maketrans("0123456789", "٠١٢٣٤٥٦٧٨٩")

def surah_names():
    s = open(os.path.join(ROOT, "dist", "surahs.js"), encoding="utf-8").read()
    return [x["n"] for x in json.loads(s[s.index("["):s.rindex("]") + 1])]

def get(url, headers=None, tries=4):
    last = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={**UA, **(headers or {})})
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            last = f"HTTP {e.code} {url}"
            if e.code not in (429, 500, 502, 503, 504): break
        except Exception as e:
            last = f"{url}: {e}"
        time.sleep(1 + i)
    raise RuntimeError(last)

# ---------------------------------------------------------------- fonts
def cmd_fonts(a):
    out = os.path.join(DATA, "fonts"); os.makedirs(out, exist_ok=True)
    def one(p):
        for ext in ("woff2", "ttf"):
            dst = os.path.join(out, f"p{p}.{ext}")
            if os.path.exists(dst): return p, None
        try:
            open(os.path.join(out, f"p{p}.woff2"), "wb").write(get(FONT_URL.format(ext="woff2", p=p)))
            return p, None
        except Exception as e:
            return p, str(e)
    bad = []
    with ThreadPoolExecutor(8) as ex:
        for i, (p, e) in enumerate(ex.map(one, range(1, 605)), 1):
            if e: bad.append((p, e))
            print(f"\rfonts {i}/604", end="", flush=True)
    print(f"\nfonts done, {len(bad)} failed")
    for p, e in bad[:5]: print("  page", p, e)

# ---------------------------------------------------------------- pages from QUL exports
def unzip_if_needed(path, want):
    if not path.lower().endswith(".zip"): return path
    z = zipfile.ZipFile(path); name = next(n for n in z.namelist() if n.lower().endswith(want))
    dst = os.path.join(os.path.dirname(path), os.path.basename(name)); open(dst, "wb").write(z.read(name)); return dst

def layout_rows(db):
    con = sqlite3.connect(db); con.row_factory = sqlite3.Row
    for (name,) in con.execute("select name from sqlite_master where type='table'"):
        cols = [r[1] for r in con.execute(f'pragma table_info("{name}")')]
        low = {c.lower(): c for c in cols}
        if "first_word_id" in low and "last_word_id" in low:
            pg = low.get("page_number") or low.get("page"); ln = low.get("line_number") or low.get("line")
            if pg and ln:
                q = f'select * from "{name}" order by cast("{pg}" as integer), cast("{ln}" as integer)'
                return [dict(r) for r in con.execute(q)], low, pg, ln
    sys.exit("layout db: no table with page/line/first_word_id/last_word_id columns. Tables: " +
             str([r[0] for r in con.execute("select name from sqlite_master")]))

def cmd_pages(a):
    os.makedirs(os.path.join(DATA, "pages"), exist_ok=True)
    return cmd_pages_legacy(a) if a.legacy else cmd_pages_qul(a)

def cmd_pages_qul(a):
    if not (a.words and a.layout): sys.exit("need --words and --layout (or --legacy)")
    words_path = unzip_if_needed(a.words, ".json"); layout_path = unzip_if_needed(a.layout, (".db", ".sqlite", ".sqlite3"))
    raw = json.load(open(words_path, encoding="utf-8"))
    ws = sorted(raw.values() if isinstance(raw, dict) else raw, key=lambda w: int(w["id"]))
    word = {int(w["id"]): (int(w["surah"]), int(w["ayah"]), w["text"]) for w in ws}
    rows, low, pg, ln = layout_rows(layout_path)
    names = surah_names(); meta = {}
    if a.ayahs:
        for k, v in json.load(open(a.ayahs, encoding="utf-8")).items(): meta[k] = v
    pages = {}
    for r in rows:
        p = int(r[pg]); l = int(r[ln]); typ = str(r.get(low.get("line_type", ""), "ayah") or "ayah").lower()
        page = pages.setdefault(p, {"page": p, "lines": {}, "kinds": {}, "centered": []})
        cen = r.get(low.get("is_centered", ""))
        if cen in (1, "1", True, "t", "true"): page["centered"].append(l)
        if "surah" in typ or "name" in typ:
            sn = r.get(low.get("surah_number", ""))
            page["kinds"][str(l)] = {"t": "ban", "s": int(sn) if sn not in (None, "") else None}
        elif "basmal" in typ or "bismil" in typ:
            page["kinds"][str(l)] = {"t": "bas"}
        else:
            f, e = r[low["first_word_id"]], r[low["last_word_id"]]
            if f in (None, "") or e in (None, ""): continue
            page["lines"][str(l)] = [{"s": word[i][0], "a": word[i][1], "c": word[i][2]} for i in range(int(f), int(e) + 1)]
    for p, page in sorted(pages.items()):
        first = next((page["lines"][k][0] for k in sorted(page["lines"], key=int)), None)
        for k, v in page["kinds"].items():                      # surah banner without a surah number -> the surah that starts next
            if v.get("s") is None:
                nxt = next((page["lines"][j][0] for j in sorted(page["lines"], key=int) if int(j) > int(k)), first)
                v["s"] = nxt["s"] if nxt else 1
        s0 = first["s"] if first else 1
        m = meta.get(f'{s0}:{first["a"]}') if first else None
        page.update({"surah": "سورة " + names[s0 - 1], "juz": (m or {}).get("juz_number") or min(30, 1 if p < 22 else (p - 2) // 20 + 1)})
        page["juzName"] = str(page["juz"]).translate(AR)
        if m and m.get("hizb_number"): page["hizb"] = m["hizb_number"]
        json.dump(page, open(os.path.join(DATA, "pages", f"{p}.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print(f"wrote {len(pages)} pages to dist/data/pages")
    if len(pages) != 604: print("WARNING: expected 604 pages")

def cmd_pages_legacy(a):
    base = (a.base or "https://api.quran.com/api/v4").rstrip("/"); hdr = {}
    if a.token: hdr = {"x-auth-token": a.token, "x-client-id": a.client or ""}
    names = surah_names()
    for p in range(1, 605):
        dst = os.path.join(DATA, "pages", f"{p}.json")
        if os.path.exists(dst): continue
        try:
            j = json.loads(get(f"{base}/verses/by_page/{p}?words=true&word_fields=code_v1,line_number&per_page=50&mushaf=2", hdr))
        except Exception as e:
            sys.exit(f"page {p}: {e}\nThe unauthenticated quran.com API is being retired - use --base https://apis.quran.foundation/content/api/v4 --token ... --client ..., or the QUL route.")
        lines, ss = {}, []
        for v in j["verses"]:
            s, ay = map(int, v["verse_key"].split(":"))
            if s not in ss: ss.append(s)
            for w in v["words"]: lines.setdefault(str(w["line_number"]), []).append({"s": s, "a": ay, "c": w["code_v1"]})
        v0 = j["verses"][0]
        json.dump({"page": p, "surah": "سورة " + names[ss[0] - 1], "juz": v0["juz_number"], "juzName": str(v0["juz_number"]).translate(AR),
                   "hizb": v0["hizb_number"], "rub": (v0["rub_el_hizb_number"] - 1) % 4 + 1, "lines": lines},
                  open(dst, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
        print(f"\rpage {p}/604", end="", flush=True); time.sleep(0.25)
    print()

if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sp = ap.add_subparsers(dest="cmd", required=True)
    sp.add_parser("fonts").set_defaults(fn=cmd_fonts)
    pp = sp.add_parser("pages"); pp.set_defaults(fn=cmd_pages)
    pp.add_argument("--words"); pp.add_argument("--layout"); pp.add_argument("--ayahs")
    pp.add_argument("--legacy", action="store_true"); pp.add_argument("--base"); pp.add_argument("--token"); pp.add_argument("--client")
    a = ap.parse_args(); a.fn(a)
