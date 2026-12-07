# Quran (Ubuntu .deb) — Tauri 2 + Rust + SQLite

## Build the .deb (on Ubuntu)
    sudo apt install -y build-essential curl wget file libwebkit2gtk-4.1-dev libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev
    curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
    cargo install tauri-cli --version "^2"
    cargo tauri build --bundles deb
    sudo apt install ./src-tauri/target/release/bundle/deb/Quran_0.1.0_amd64.deb

## Where the data comes from (and why "download failed" happened)
| What | Source | Needs login? |
|---|---|---|
| QCF-V1 page fonts | `https://verses.quran.foundation/fonts/quran/hafs/v1/woff2/pN.woff2` | no |
| Per-ayah audio | `https://everyayah.com/data/<reciter>/SSSAAA.mp3` | no |
| Translations | fawazahmed0/quran-api via jsDelivr | no |
| Tafsir | spa5k/tafsir_api via jsDelivr (`…/tafsir/<slug>/<surah>/<ayah>.json`) | no |
| **Page layout + glyph codes** | the old `api.quran.com/api/v4` is being retired; the official `apis.quran.foundation` needs a client id + token | **yes** |

The page data was the part that failed. Pick one:

**A. Offline, recommended (no API at all)** – download two free exports from QUL
(<https://qul.tarteel.ai/resources/quran-script> → "QPC V1 Glyphs - Word by Word" → json,
and the QPC V1 15-line *mushaf layout* → sqlite), then, before `cargo tauri build`:

    python3 tools/fetch_data.py pages --words qpc-v1-glyph-codes-wbw.json --layout qpc-v1-15-lines.db
    # optional, adds the exact hizb number: --ayahs <QUL "QPC V1 Glyph codes - Ayah by Ayah" json>
    python3 tools/fetch_data.py fonts          # optional: bundle the 604 fonts too (otherwise downloaded on demand)

This writes `dist/data/pages/*.json` (with the printed layout: surah banners, basmalah lines, centred lines) and
the app uses it first, with no network.

**B. Quran Foundation API credentials** – `python3 tools/fetch_data.py pages --legacy --base https://apis.quran.foundation/content/api/v4 --token … --client …`

## Translations and tafsir (Tanzil)
Translations and Arabic tafsir (Al-Muyassar, Al-Jalalayn) are read from **tanzil.net** (`https://tanzil.net/trans/<id>`, e.g. `fa.makarem`, `ku.asan`, `en.sahih`):
one small text file per translation, so "download" is a single request and works where jsDelivr may be blocked.
jsDelivr lists (fawazahmed0 translations, spa5k tafsir) are shown as a second source when reachable.
Tanzil terms: non-commercial, link back to tanzil.net (the credit is shown in Settings → General).

## Your own translation / tafsir files
Settings → **Translation** and **Tafsir** tabs: *Upload JSON file* (several at once). Accepted: JSON as `{"1":{"1":"text",…}}`, a list of
`{surah, ayah, text}` (also `sura/chapter/verse/aya/translation/tafsir` names), keys like `"1:1"` (value a string or `{"text":…}`), fawazahmed0 files (`{"quran":[{chapter,verse,text}]}`),
alquran.cloud style (`data.surahs[].ayahs[]`), a list of 114 arrays, or text lines `surah|ayah|text`. The file is normalised and stored in the SQLite cache
(not re-downloaded, works offline). Tick any number of sources: all ticked translations are shown (single-page panel and hover card), tafsirs as well.
The × button removes an uploaded file.

## Side content (Settings → Appearance)
Like the reference: *Font family*, *Size*, *Translation*, *Tafsir* drop-downs. Translation/Tafsir drop-downs pick ONE source quickly (uploaded files and ticked ones);
tick several in the Translation / Tafsir tabs. In single-page mode the panel has two checkboxes (Translation, Tafsir) to show/hide each; the Quran page and the
panel are equal-width columns 20 px apart. Text blocks that are Persian / Kurdish / Arabic (any Arabic-script text) run right-to-left, others left-to-right.

## Surah banner, page info, synced meaning text
* Surah headers are drawn as an ornamental banner (end pieces with a star medallion + cartouche). The name uses the QUL "surah name v4" font
  (`static-cdn.tarteel.ai/qul/fonts/surah-names/v4/surah-name-v4.ttf`, ligatures `surah001…114`, `surah-icon` = "سورة") when it can be loaded
  (`tools/get_fonts.py` bundles it); otherwise plain Arabic text is shown. I could not preview that font here, and the frame itself is my own SVG drawing.
* Each page edge carries two vertical lines 10 px from the text: line 1 the surah, line 2 `الجزء … | الربع … | الحزب …` (rub/hizb only when the data has them).
* While an ayah is recited, its translation/tafsir block gets a soft background in the chosen highlight colour and the panel scrolls with the recitation.

## Fonts for translation / tafsir text = your system fonts
Settings → Appearance → *Side content* → *Font family* lists the fonts installed on your computer (the Rust backend asks fontconfig:
`fc-list :lang=ar family`, falling back to all families). Pick any installed font, e.g. Lateef, Vazirmatn or IBM Plex Sans Arabic *if you installed them*;
"System default" otherwise. Nothing is downloaded for these texts. (`tools/get_fonts.py` only bundles the surah-name font used in the surah banner.)

## Page theme
Settings → Appearance → *Page theme*: Cream (default), White, Light gray, Sky blue, Purple for the paper behind the pages (night mode keeps its own dark colours).
The old text-size slider was removed; pages are fitted to the window automatically.

## Surah list, reciters
* Click the surah name in the player bar → a stand-alone surah window (search, juz filter, ornamental cards); the same list is in Settings → Surahs.
* Settings → Reciters: one framed card per reciter; its qualities (kbps, with an estimated size for the whole Quran ≈ kbps × 3.6 MB, assuming ~8 h of recitation) are
  chosen with check boxes (exactly one is always ticked); the arrow downloads the current surah in that quality.

## Book-style page turning (turn.js)
Settings → Appearance → *Page turning*: **Normal** (built-in) or **Book** (turn.js).
`dist/lib/` already contains `jquery.min.js` (MIT) and `turn.min.js` = **turn.js r3** from the author's repository (github.com/blasten/turn.js,
"non-commercial BSD licence", see turnjs.com/license.txt – keep it for non-commercial use). To use the newer turn.js 4 instead, download `turnjs4.zip`
from <http://www.turnjs.com/> (check its licence) and run `python3 tools/get_libs.py turnjs4.zip`, then rebuild.
Book mode builds the mushaf in reverse (turn page = 606 − mushaf page) so it works with turn.js 3 and 4 without the `rtl` option;
forward in the Quran is turn.js "previous". The blank end pages (turn page 1 and 606) can never be opened.

## App icon
`src-tauri/icons/` (32, 128, 256, 512 PNG + .ico) is generated from your `icon.png` (256 px, so the 512 px file is upscaled). For a perfectly sharp 512/1024 version
supply a larger source and run `cargo tauri icon path/to/icon.png`. The same icon is the logo in Settings → About and the window favicon.

## Layout notes
* The Surah / Ayah / Page bar sits centred under BOTH columns (in single-page mode: aligned between the Quran page and the tafsir panel).
* The bottom bar has 30 px of space above the player controls (`.bottombar{padding-top:30px}` in style.css) and a soft shadow on its top edge.
* Soft Islamic star pattern behind the app (Settings → Appearance → *Islamic background pattern* switches it off); book mode keeps the pages themselves plain.
* Settings → About is a placeholder to complete later (`tabAbout` in settings.js, marked TODO).

## Search
The search icon (bottom-left) searches offline: the plain Arabic Quran text (Tanzil "simple-clean", downloaded once from tanzil.net and cached in SQLite; mirror: Quran19 on GitHub)
and, with check boxes, the ticked translations and tafsirs (uploaded files and Tanzil sources). Arabic is matched without vowel marks and with letter variants
(ا/أ/إ, ي/ى/ی, ك/ک, ة/ه); the old quran.com API search was removed (it now needs credentials).

## If the window closes / goes blank at start
* The Rust backend now sets `WEBKIT_DISABLE_DMABUF_RENDERER=1` on Linux (a common cause of WebKitGTK windows closing or turning blank with some GPU drivers).
  If it still happens, start the app from a terminal (`quran-app`, or `WEBKIT_DISABLE_COMPOSITING_MODE=1 quran-app`) and look at the last lines.
* JavaScript errors and Rust panics are written to `~/.local/share/org.linuxkrd.quran/app.log`; JS errors also show a small red notice at the bottom.
* Parallel requests for the same translation/tafsir file are now merged into one load.

## If a download still fails
Settings (gear) → General → **Test connection** shows ✓/✗ for every source with the real error text
(DNS, TLS, HTTP status). "Download all" now keeps going when one source fails, shows the first error,
and never lets a page-data problem block the fonts.
The app stores everything in `~/.local/share/org.linuxkrd.quran/quran.db` (SQLite).

## Layout
`dist/` web UI · `src-tauri/src/main.rs` Rust backend (SQLite cache, HTTP with retries) · `tools/fetch_data.py` offline data builder
