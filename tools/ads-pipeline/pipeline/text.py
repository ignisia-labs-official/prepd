"""On-screen text: caption layout with real font metrics, end card and cover.

Every caption is laid out with Pillow and the bundled TrueType fonts. The same
layout data is used to draw the caption and to run the text gate, so a caption
that overflows, leaves the safe area or needs a missing glyph fails the gate.
"""
from __future__ import annotations

import re
from functools import lru_cache
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
from fontTools.ttLib import TTFont

from .config import (
    BG_BASE, BG_CIRCLE_A, BG_CIRCLE_B, CAPTION_BAND, CAPTION_BAND_GAP, CAPTION_MAX_LINES,
    CORAL, END_CARD_MAX_SECONDS, END_CARD_MIN_SECONDS, END_CARD_SAFE,
    FONT_BODY, FONT_DISPLAY, FONT_DISPLAY_BOLD, HEIGHT, INK, MEDIA_BOTTOM, MEDIA_CARD,
    MILK, SAFE, SOFT, WIDTH,
)

# Broken app strings that must never reach a frame (old pantry bug) or a caption.
BANNED_PATTERNS = [
    (r"~?\b\d+\s*/\s*\d+\s*ths?\b", "broken app string (e.g. ~1/10ths full)"),
    (r"[—–]", "dash character (use a comma or a full stop)"),
    (r"\bkcal\b", "calorie claim (not part of this ad format)"),
    (r"\b(free trial|subscription|subscribe|sign up|sign-up|premium|pro plan|paid plan|unlock)\b", "paid or signup claim; Prepd is free"),
    (r"\b(mealime|paprika|whisk|anylist|yummly|samsung food|plan to eat|copy me that|noom|weightwatchers|weight watchers|lark|ollie)\b", "competitor name"),
    (r"\bno account needed\b", "old onboarding line, not used in ads"),
]


@lru_cache(maxsize=64)
def load_font(path: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(path, size=size)


@lru_cache(maxsize=8)
def _cmap(path: str) -> set[int]:
    tt = TTFont(path, lazy=True)
    cps = set()
    for table in tt["cmap"].tables:
        cps.update(table.cmap.keys())
    tt.close()
    return cps


def missing_glyphs(text: str, font_path: Path) -> list[str]:
    cmap = _cmap(str(font_path))
    missing = []
    for ch in text:
        if ch in "\n\r\t ":
            continue
        if ord(ch) not in cmap:
            missing.append(ch)
    return sorted(set(missing))


def clean_text(text: str) -> str:
    return re.sub(r"\s+", " ", str(text)).strip()


def word_count(text: str) -> int:
    return len(re.findall(r"[A-Za-z0-9][A-Za-z0-9'’.-]*", clean_text(text)))


def banned_hits(text: str) -> list[dict]:
    hits = []
    for pat, why in BANNED_PATTERNS:
        for m in re.finditer(pat, text, flags=re.I):
            hits.append({"match": m.group(0), "reason": why})
    return hits


def wrap_text(text: str, font: ImageFont.FreeTypeFont, max_width: float, max_lines: int = CAPTION_MAX_LINES) -> list[str]:
    words = clean_text(text).split(" ")
    lines: list[str] = []
    cur = ""
    for w in words:
        trial = (cur + " " + w).strip()
        if font.getlength(trial) <= max_width or not cur:
            cur = trial
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    # Balance a two- or three-line caption so the last line is not one orphan word.
    changed = True
    while changed and len(lines) > 1:
        changed = False
        if len(lines[-1].split(" ")) == 1 and len(lines[-2].split(" ")) > 2:
            prev = lines[-2].split(" ")
            last = lines[-1].split(" ")
            cand_last = " ".join([prev[-1]] + last)
            if font.getlength(cand_last) <= max_width:
                lines[-2] = " ".join(prev[:-1])
                lines[-1] = cand_last
                changed = True
    # A single word wider than the box cannot be wrapped: keep it as its own line
    # so the width check fails loudly.
    return lines


def layout_caption(text: str, font_path: Path = FONT_DISPLAY, size: int = 64,
                   pad_x: int = 34, pad_y: int = 26, max_width: int | None = None,
                   max_lines: int = CAPTION_MAX_LINES) -> dict:
    """Lay out one caption. Returns geometry and fit checks (no drawing)."""
    text = clean_text(text)
    font = load_font(str(font_path), size)
    line_h = int(round(size * 1.14))
    max_pill_w = (SAFE["right"] - SAFE["left"])
    if max_width is None:
        max_width = max_pill_w - 2 * pad_x
    lines = wrap_text(text, font, max_width, max_lines=max_lines)
    widths = [float(font.getlength(l)) for l in lines]
    text_w = max(widths) if widths else 0.0
    text_h = line_h * len(lines)
    pill_w = int(round(text_w + 2 * pad_x))
    pill_h = int(round(text_h + 2 * pad_y))
    pill_x = int(round((WIDTH - pill_w) / 2))
    band_center_y = (CAPTION_BAND["top"] + CAPTION_BAND["bottom"]) / 2
    pill_y = int(round(band_center_y - pill_h / 2))
    pill_box = [pill_x, pill_y, pill_x + pill_w, pill_y + pill_h]
    # Ink boxes (real glyph metrics) for each line
    line_boxes = []
    y = pill_y + pad_y
    for i, line in enumerate(lines):
        bbox = font.getbbox(line, anchor="ls")  # left baseline
        left = pill_x + pad_x
        baseline = y + int(round(size * 0.96))
        ink = [int(round(left + bbox[0])), int(round(baseline + bbox[1])),
               int(round(left + bbox[2])), int(round(baseline + bbox[3]))]
        line_boxes.append(ink)
        y += line_h
    all_ink = [
        min(b[0] for b in line_boxes), min(b[1] for b in line_boxes),
        max(b[2] for b in line_boxes), max(b[3] for b in line_boxes),
    ] if line_boxes else [0, 0, 0, 0]

    checks = {
        "line_count_ok": len(lines) <= max_lines,
        "width_ok": text_w <= max_width and pill_w <= max_pill_w,
        "ink_in_safe_x": all_ink[0] >= SAFE["left"] and all_ink[2] <= SAFE["right"],
        "ink_in_safe_y": all_ink[1] >= SAFE["top"] and all_ink[3] <= SAFE["bottom"],
        "pill_in_caption_band": pill_box[1] >= CAPTION_BAND["top"] - 2 and pill_box[3] <= CAPTION_BAND["bottom"] + 2,
        "pill_below_media_card": pill_box[1] >= MEDIA_BOTTOM + CAPTION_BAND_GAP,
        "pill_in_safe_x": pill_box[0] >= SAFE["left"] and pill_box[2] <= SAFE["right"],
        "no_missing_glyphs": not missing_glyphs(text, font_path),
    }
    return {
        "text": text, "font": str(font_path), "size": size, "max_lines": max_lines,
        "lines": lines, "line_widths": [round(w, 1) for w in widths],
        "text_width": round(text_w, 1), "max_width": round(max_width, 1),
        "line_height": line_h, "text_height": text_h,
        "pill_box": pill_box, "line_ink_boxes": line_boxes, "ink_box": all_ink,
        "missing_glyphs": missing_glyphs(text, font_path),
        "checks": checks, "pass": all(checks.values()),
        "words": word_count(text),
    }


def render_caption_png(layout: dict, out_path: Path) -> None:
    """Draw the caption (milk pill, ink text, coral underline tab) transparent."""
    img = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    x0, y0, x1, y1 = layout["pill_box"]
    d.rounded_rectangle([x0, y0, x1, y1], radius=34, fill=(255, 250, 246, 242),
                        outline=(226, 200, 192, 255), width=3)
    # small coral accent bar above the pill
    bar_w, bar_h = 92, 10
    bx = int(round((WIDTH - bar_w) / 2))
    d.rounded_rectangle([bx, y0 - 20, bx + bar_w, y0 - 20 + bar_h], radius=5, fill=CORAL)
    font = load_font(str(layout["font"]), layout["size"])
    y = y0 + (layout["pill_box"][3] - layout["pill_box"][1] - layout["text_height"]) // 2
    for line in layout["lines"]:
        lw = font.getlength(line)
        lx = (WIDTH - lw) / 2
        baseline = y + int(round(layout["size"] * 0.96))
        d.text((lx, baseline), line, font=font, fill=INK, anchor="ls")
        y += layout["line_height"]
    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path)


def render_background_png(out_path: Path) -> Path:
    """Frame background behind the app card. No text, no icons, no app content."""
    img = Image.new("RGB", (WIDTH, HEIGHT), BG_BASE)
    d = ImageDraw.Draw(img)
    d.ellipse([WIDTH - 460, -340, WIDTH + 320, 440], fill=BG_CIRCLE_A)
    d.ellipse([-380, HEIGHT - 560, 300, HEIGHT + 120], fill=BG_CIRCLE_B)
    d.ellipse([WIDTH - 260, HEIGHT - 300, WIDTH + 180, HEIGHT + 140], fill=BG_CIRCLE_A)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path)
    return out_path


def render_card_mask_png(out_path: Path, card: dict | None = None) -> Path:
    """Alpha mask (white, rounded corners) for the app card, 4x supersampled."""
    card = card or MEDIA_CARD
    w, h, r = card["w"], card["h"], card["radius"]
    ss = 4
    big = Image.new("L", (w * ss, h * ss), 0)
    ImageDraw.Draw(big).rounded_rectangle([0, 0, w * ss - 1, h * ss - 1], radius=r * ss, fill=255)
    mask = big.resize((w, h), Image.LANCZOS)
    rgba = Image.new("RGBA", (w, h), (255, 255, 255, 0))
    rgba.putalpha(mask)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    rgba.save(out_path)
    return out_path


def render_end_card(timeline: dict, out_path: Path) -> dict:
    """Draw the end card: logo, ask line, URL and comment-word call to action."""
    cfg = timeline.get("end_card") or {}
    ask = clean_text(cfg.get("line", "Plan your week free."))
    url = clean_text(cfg.get("url", "go-prepd.vercel.app"))
    cta = clean_text(cfg.get("cta", "Comment PLAN"))
    img = Image.new("RGB", (WIDTH, HEIGHT), MILK)
    d = ImageDraw.Draw(img)
    # soft brand circles
    d.ellipse([WIDTH - 470, -300, WIDTH + 260, 430], fill="#ffe9e4")
    d.ellipse([-330, HEIGHT - 470, 330, HEIGHT + 190], fill="#fff0dd")
    d.ellipse([-140, 660, 160, 960], fill="#fff3ef")

    icon_path = Path(timeline["_repo_root"]) / "landing" / "brand" / "prepd-icon-512.png"
    blocks = []
    y = 520
    if icon_path.exists():
        icon = Image.open(icon_path).convert("RGBA").resize((150, 150), Image.LANCZOS)
        img.paste(icon, ((WIDTH - 150) // 2, y), icon)
        blocks.append({"name": "icon", "box": [(WIDTH - 150) // 2, y, (WIDTH + 150) // 2, y + 150]})
        y += 150 + 26
    wordmark_font = load_font(str(FONT_DISPLAY), 128)
    wm = "Prepd"
    wm_w = wordmark_font.getlength(wm)
    wm_box = wordmark_font.getbbox(wm, anchor="ls")
    d.text(((WIDTH - wm_w) / 2, y - wm_box[1] + 4), wm, font=wordmark_font, fill=CORAL, anchor="ls")
    ink_box = [int((WIDTH - wm_w) / 2 + wm_box[0]), int(y + 4), int((WIDTH - wm_w) / 2 + wm_box[2]), int(y + 4 + wm_box[3] - wm_box[1])]
    blocks.append({"name": "wordmark", "text": wm, "ink_box": ink_box})
    y = ink_box[3] + 110

    ask_size = int(cfg.get("ask_size", 82))
    while ask_size > 48:
        ask_font = load_font(str(FONT_DISPLAY_BOLD), ask_size)
        ask_lines = wrap_text(ask, ask_font, END_CARD_SAFE["right"] - END_CARD_SAFE["left"], max_lines=3)
        if len(ask_lines) <= 3 and all(ask_font.getlength(l) <= END_CARD_SAFE["right"] - END_CARD_SAFE["left"] for l in ask_lines):
            break
        ask_size -= 4
    ask_line_h = int(round(ask_size * 1.16))
    ask_h = ask_line_h * len(ask_lines)
    ask_x = (WIDTH - max(ask_font.getlength(l) for l in ask_lines)) / 2
    ask_y = y
    ask_boxes = []
    for line in ask_lines:
        lw = ask_font.getlength(line)
        bx = (WIDTH - lw) / 2
        base = ask_y + int(round(ask_size * 0.95))
        b = ask_font.getbbox(line, anchor="ls")
        d.text((bx, base), line, font=ask_font, fill=INK, anchor="ls")
        ask_boxes.append([int(bx + b[0]), int(base + b[1]), int(bx + b[2]), int(base + b[3])])
        ask_y += ask_line_h
    ask_ink = [min(b[0] for b in ask_boxes), min(b[1] for b in ask_boxes), max(b[2] for b in ask_boxes), max(b[3] for b in ask_boxes)]
    blocks.append({"name": "ask", "text": ask, "ink_box": ask_ink, "lines": ask_lines})
    y = ask_ink[3] + 96

    cta_font = load_font(str(FONT_BODY), 50)
    cta_w = cta_font.getlength(cta)
    cta_pill = [int((WIDTH - cta_w) / 2 - 44), y, int((WIDTH + cta_w) / 2 + 44), y + 96]
    d.rounded_rectangle(cta_pill, radius=48, fill=CORAL)
    cta_b = cta_font.getbbox(cta, anchor="ls")
    cta_base = cta_pill[1] + 48 + int(round((cta_b[3] - cta_b[1]) / 2)) - cta_b[3] + 6
    d.text(((WIDTH - cta_w) / 2, cta_base), cta, font=cta_font, fill=MILK, anchor="ls")
    cta_ink = [int((WIDTH - cta_w) / 2 + cta_b[0]), int(cta_base + cta_b[1]), int((WIDTH - cta_w) / 2 + cta_b[2]), int(cta_base + cta_b[3])]
    blocks.append({"name": "cta", "text": cta, "ink_box": cta_ink, "pill_box": cta_pill})
    y = cta_pill[3] + 72

    url_font = load_font(str(FONT_BODY), 48)
    url_w = url_font.getlength(url)
    url_base = y + 44
    url_b = url_font.getbbox(url, anchor="ls")
    d.text(((WIDTH - url_w) / 2, url_base), url, font=url_font, fill=SOFT, anchor="ls")
    # underline
    uy = url_base + url_b[3] + 14
    d.rounded_rectangle([int((WIDTH - url_w) / 2), uy, int((WIDTH + url_w) / 2), uy + 8], radius=4, fill=CORAL)
    url_ink = [int((WIDTH - url_w) / 2 + url_b[0]), int(url_base + url_b[1]), int((WIDTH - url_w) / 2 + url_b[2]), int(url_base + url_b[3])]
    blocks.append({"name": "url", "text": url, "ink_box": url_ink})

    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path)

    # Layout checks: all text inside the end-card safe area, glyphs present.
    all_text = [ask, cta, url, wm]
    fonts = {ask: FONT_DISPLAY_BOLD, cta: FONT_BODY, url: FONT_BODY, wm: FONT_DISPLAY}
    missing = {t: missing_glyphs(t, fonts[t]) for t in all_text}
    in_safe = True
    for name in ("ask", "cta", "url"):
        b = next(x for x in blocks if x["name"] == name)
        box = b.get("pill_box", b["ink_box"])
        if box[0] < END_CARD_SAFE["left"] or box[2] > END_CARD_SAFE["right"] or box[1] < END_CARD_SAFE["top"] or box[3] > END_CARD_SAFE["bottom"]:
            in_safe = False
    return {
        "image": str(out_path), "ask": ask, "url": url, "cta": cta, "wordmark": wm,
        "blocks": blocks,
        "missing_glyphs": {k: v for k, v in missing.items() if v},
        "checks": {
            "text_in_safe": in_safe,
            "no_missing_glyphs": not any(missing.values()),
            "has_ask": bool(ask),
            "has_url": bool(url),
            "has_cta": bool(cta),
        },
        "duration_s": timeline["shots"][-1]["end"] - timeline["shots"][-1]["start"],
        "duration_ok": END_CARD_MIN_SECONDS <= (timeline["shots"][-1]["end"] - timeline["shots"][-1]["start"]) <= END_CARD_MAX_SECONDS,
    }


def render_cover_png(frame_png: Path, out_jpg: Path, title: str | None = None) -> None:
    img = Image.open(frame_png).convert("RGB")
    if img.size != (WIDTH, HEIGHT):
        img = img.resize((WIDTH, HEIGHT), Image.LANCZOS)
    img.save(out_jpg, quality=92, optimize=True)
