#!/usr/bin/env python3
"""Fetch the open assets the pipeline needs (free, no keys):

- Caption / end-card fonts: Bricolage Grotesque (700, 800) and Instrument Sans
  (500, 600), built as static TTFs from the Google Fonts variable fonts.
  SIL Open Font License.
- English spelling dictionary (google-10000-english-no-secrets), plus the
  committed allowlist.

The repo ships small ASCII-subset TTFs so captions render without a network.
Run this once to restore the full fonts (all Latin glyphs) or if assets/fonts
is missing:

    python3 tools/ads-pipeline/fetch_assets.py

Optional fonts for *browser captures* (not committed): Noto Emoji, Noto Sans
Symbols 2 and Noto Sans Math, downloaded into /tmp/adp-fonts (see README).
"""
from __future__ import annotations

import argparse
import sys
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
FONT_DIR = HERE / "assets" / "fonts"
GF = "https://raw.githubusercontent.com/google/fonts/main/ofl"

FONTS = [
    # (output name, url, weight)
    ("BricolageGrotesque-Bold.ttf", f"{GF}/bricolagegrotesque/BricolageGrotesque%5Bopsz,wdth,wght%5D.ttf", 700),
    ("BricolageGrotesque-ExtraBold.ttf", f"{GF}/bricolagegrotesque/BricolageGrotesque%5Bopsz,wdth,wght%5D.ttf", 800),
    ("InstrumentSans-Medium.ttf", f"{GF}/instrumentsans/InstrumentSans%5Bwdth,wght%5D.ttf", 500),
    ("InstrumentSans-SemiBold.ttf", f"{GF}/instrumentsans/InstrumentSans%5Bwdth,wght%5D.ttf", 600),
]
DICT_URL = "https://raw.githubusercontent.com/first20hours/google-10000-english/master/google-10000-english-no-secrets.txt"
DICT_OUT = HERE / "assets" / "dictionary.txt"

CAPTURE_FONTS = [
    ("emoji/NotoEmoji.ttf", f"{GF}/notoemoji/NotoEmoji%5Bwght%5D.ttf"),
    ("symbols/NotoSansSymbols2-Regular.ttf", f"{GF}/notosanssymbols2/NotoSansSymbols2-Regular.ttf"),
    ("math/NotoSansMath-Regular.ttf", f"{GF}/notosansmath/NotoSansMath-Regular.ttf"),
]


def fetch(url: str, dest: Path) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(url, headers={"User-Agent": "ads-pipeline"})
    with urllib.request.urlopen(req, timeout=120) as r:
        dest.write_bytes(r.read())


def build_static(vf_path: Path, out_path: Path, weight: int) -> None:
    from fontTools.ttLib import TTFont
    from fontTools.varLib import instancer

    font = TTFont(str(vf_path))
    axes = {a.axisTag: a.defaultValue for a in font["fvar"].axes}
    axes["wght"] = weight
    inst = instancer.instantiateVariableFont(font, axes, inplace=False)
    inst.save(str(out_path))


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--capture-fonts", action="store_true", help="also download Noto fonts for browser captures into /tmp/adp-fonts")
    ap.add_argument("--capture-dir", default="/tmp/adp-fonts")
    args = ap.parse_args()

    tmp = HERE / "assets" / "_download"
    tmp.mkdir(parents=True, exist_ok=True)
    FONT_DIR.mkdir(parents=True, exist_ok=True)
    cache: dict[str, Path] = {}
    for name, url, weight in FONTS:
        if url not in cache:
            p = tmp / (url.rsplit("/", 1)[1].replace("%5B", "_").replace("%5D", ""))
            if not p.exists():
                print("fetch", url)
                fetch(url, p)
            cache[url] = p
        out = FONT_DIR / name
        build_static(cache[url], out, weight)
        print("built", out.relative_to(HERE), out.stat().st_size, "bytes")

    if not DICT_OUT.exists():
        print("fetch", DICT_URL)
        fetch(DICT_URL, DICT_OUT)
    print("dictionary", DICT_OUT.relative_to(HERE), DICT_OUT.stat().st_size, "bytes")

    for p in tmp.glob("*"):
        p.unlink()
    tmp.rmdir()

    if args.capture_fonts:
        base = Path(args.capture_dir)
        for rel, url in CAPTURE_FONTS:
            out = base / rel
            if out.exists():
                print("have", out)
                continue
            print("fetch", url)
            fetch(url, out)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
