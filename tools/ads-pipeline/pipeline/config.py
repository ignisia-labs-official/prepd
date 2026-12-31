"""Shared constants and paths for the Prepd ad pipeline."""
from __future__ import annotations

import os
import shutil
from pathlib import Path

PIPELINE_DIR = Path(__file__).resolve().parents[1]
REPO_ROOT = PIPELINE_DIR.parents[1]
ASSETS_DIR = PIPELINE_DIR / "assets"
FONTS_DIR = ASSETS_DIR / "fonts"
FONT_DISPLAY = FONTS_DIR / "BricolageGrotesque-ExtraBold.ttf"
FONT_DISPLAY_BOLD = FONTS_DIR / "BricolageGrotesque-Bold.ttf"
FONT_BODY = FONTS_DIR / "InstrumentSans-SemiBold.ttf"
FONT_BODY_MEDIUM = FONTS_DIR / "InstrumentSans-Medium.ttf"
DICTIONARY_PATH = ASSETS_DIR / "dictionary.txt"
FONTCONFIG_PATH = ASSETS_DIR / "fonts.conf"

LIVE_APP_URL = "https://go-prepd.vercel.app"

# Brand colours, taken from landing/assets/site.css.
INK = "#211012"
MILK = "#fffaf6"
CORAL = "#ff4d3d"
CORAL_DEEP = "#c92b1e"
SOFT = "#5f474a"

# Video format.
WIDTH = 1080
HEIGHT = 1920
FPS = 30

# Layout: the app capture sits in a framed card at the top of the frame. The
# caption band below the card is reserved: no app content, no controls. Every
# caption must fit inside this band (at most two lines), so it can never cover
# app text, buttons or the bottom tab bar.
MEDIA_CARD = {"x": 180, "y": 110, "w": 720, "h": 1280, "radius": 52}
MEDIA_BOTTOM = MEDIA_CARD["y"] + MEDIA_CARD["h"]          # 1390
CAPTION_BAND = {"top": 1424, "bottom": 1680}
CAPTION_MAX_LINES = 2
CAPTION_BAND_GAP = 8                                       # px between card and pill

# Text safe area (pixels). Keeps captions clear of the TikTok / Instagram UI
# and of the outer edge.
SAFE = {"left": 64, "right": 1016, "top": 250, "bottom": 1680}
END_CARD_SAFE = {"left": 100, "right": 980, "top": 300, "bottom": 1680}

# Frame background behind the app card (dark warm ink, no text or icons).
BG_BASE = "#1a1012"
BG_CIRCLE_A = "#2c1a1d"
BG_CIRCLE_B = "#3a201b"
CARD_BG = "#221316"          # fill behind the fitted app capture inside the card

# Format rules.
CAPTION_MIN_WORDS = 5
CAPTION_MAX_WORDS = 8
END_CARD_MIN_SECONDS = 3.0
END_CARD_MAX_SECONDS = 4.2
MAX_SHOT_SECONDS = 3.0
MIN_SHOT_SECONDS = 0.7

# Audio targets.
TARGET_LUFS = -14.0
LUFS_TOLERANCE = 0.7
MAX_TRUE_PEAK_DB = -1.0

# Gate thresholds.
BLACK_LUMA_MAX = 18.0          # 0..255 mean luma
BLANK_STD_MAX = 4.5            # 0..255 spatial standard deviation
DUP_DIFF_MAX = 0.12            # mean abs diff (0..255) at analysis scale
STATIC_DIFF_MAX = 0.55         # mean abs diff below which a frame counts as static
STATIC_HOLD_BACK_HALF = 2.0    # seconds, shots that start after the midpoint
STATIC_HOLD_FRONT_HALF = 2.5   # seconds, shots in the first half
GLITCH_DIFF_RATIO = 3.5        # single-frame spike vs its neighbours

# End card gates (analysis-scale 270x480 RGB, 0..255).
END_CARD_FRAME_DIFF_MAX = 4.0      # mean abs diff vs expected end-card frame
END_CARD_BAD_PIXEL_FRAC = 0.03     # fraction of pixels off by > 40 (sharp graphic edges)
CAPTION_PIXEL_FRAC = 0.0005        # same, restricted to the caption band
SHEET_TILE_DIFF_MAX = 10.0         # contact-sheet tile vs decoded frame (JPEG)
CARD_CLIP_TOLERANCE = 1.0          # px an app element may touch the card edge


def ffmpeg() -> str:
    return os.environ.get("ADS_FFMPEG") or shutil.which("ffmpeg") or "/opt/freebuff/ffmpeg/b6.1.1/ffmpeg"


def ffprobe() -> str:
    return os.environ.get("ADS_FFPROBE") or shutil.which("ffprobe") or "/opt/freebuff/ffmpeg/b6.1.1/ffprobe"


def rel_to_repo(path: Path) -> str:
    try:
        return str(Path(path).resolve().relative_to(REPO_ROOT))
    except ValueError:
        return str(path)
