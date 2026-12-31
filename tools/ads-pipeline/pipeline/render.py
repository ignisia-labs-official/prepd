"""Video assembly: frames composed with Pillow, then one ffmpeg encode.

Shots are never assembled with hand-written ffmpeg one-liners. Each shot is
described in the timeline JSON: source image or clip, motion (push in, pull
out, pan) and caption.

Layout: every app shot is a 720x1280 card inside the 1080x1920 frame
(background: generated dark artwork, no content) with the caption in a
reserved band below the card. The WHOLE app capture is fitted inside the card
(scale to fit, never crop the left or right edge; the spare space is filled
with the card colour). A shot crop, if present, may only trim vertically:
its width must be the full capture width. Zoom and pan are clamped so the
fitted capture always stays inside the card, so no app text or control can
leave the card. The end card is a full-frame opaque shot with motion and no
caption layer at all.
"""
from __future__ import annotations

import subprocess
from pathlib import Path

from PIL import Image

from .config import (
    CAPTION_BAND, CARD_BG, FPS, HEIGHT, MEDIA_BOTTOM, MEDIA_CARD, WIDTH, ffmpeg, ffprobe,
)
from . import text as T

MOTION_AMOUNT_MAX = 0.30
CAPTION_FADE_S = 0.10


def _run(cmd: list[str], timeout: int = 900) -> subprocess.CompletedProcess:
    p = subprocess.run(cmd, capture_output=True, timeout=timeout)
    if p.returncode != 0:
        raise RuntimeError(f"ffmpeg failed ({p.returncode}): {p.stderr.decode('utf-8', 'ignore')[-1200:]}")
    return p


def _motion_params(shot: dict) -> tuple[str, float]:
    motion = shot.get("motion") or {"type": "push_in", "amount": 0.06}
    kind = motion.get("type", "push_in")
    amount = max(0.0, min(float(motion.get("amount", 0.06)), MOTION_AMOUNT_MAX))
    return kind, amount


def motion_state(shot: dict, u: float) -> tuple[float, float, float]:
    """Return (zoom, pan_x_fraction, pan_y_fraction) at shot time fraction u."""
    kind, amount = _motion_params(shot)
    u = max(0.0, min(1.0, u))
    if kind == "push_in":
        return 1.0 + amount * u, 0.5, 0.5
    if kind == "pull_out":
        return 1.0 + amount * (1.0 - u), 0.5, 0.5
    if kind in ("pan_left", "pan_right", "pan_up", "pan_down"):
        z = 1.0 + max(amount, 0.04)
        if kind == "pan_left":
            return z, 0.85 + (0.15 - 0.85) * u, 0.5
        if kind == "pan_right":
            return z, 0.15 + (0.85 - 0.15) * u, 0.5
        if kind == "pan_up":
            return z, 0.5, 0.85 + (0.15 - 0.85) * u
        return z, 0.5, 0.15 + (0.85 - 0.15) * u
    return 1.0, 0.5, 0.5


# ------------------------------------------------------- card framing ----
# The app capture is fitted inside the card. zmax is the largest zoom the shot
# can reach; the fitted content is sized so that even at zmax it still fits
# inside the card, so the left and right edges of the app are always visible
# and no app text or control can be pushed out of the card.

def crop_rect(shot: dict, src_size: tuple[int, int]) -> tuple[float, float, float, float]:
    """Source-pixel window shown for this shot (full capture width)."""
    crop = shot.get("crop")
    if crop:
        return float(crop["x"]), float(crop["y"]), float(crop["w"]), float(crop["h"])
    return 0.0, 0.0, float(src_size[0]), float(src_size[1])


def max_zoom(shot: dict) -> float:
    kind, amount = _motion_params(shot)
    if kind in ("push_in", "pull_out"):
        return 1.0 + amount
    if kind in ("pan_left", "pan_right", "pan_up", "pan_down"):
        return 1.0 + max(amount, 0.04)
    return 1.0


def fit_scale(shot: dict, src_size: tuple[int, int]) -> tuple[float, float]:
    """Return (base scale, max zoom): base fit of the window into the card."""
    _, _, cw, ch = crop_rect(shot, src_size)
    zmax = max_zoom(shot)
    return min(MEDIA_CARD["w"] / cw, MEDIA_CARD["h"] / ch) / zmax, zmax


def content_rect(shot: dict, src_size: tuple[int, int], u: float) -> tuple[float, ...]:
    """Return (x, y, w, h, crop_x, crop_y, crop_w, crop_h) in output-frame px."""
    cx, cy, cw0, ch0 = crop_rect(shot, src_size)
    s0, _ = fit_scale(shot, src_size)
    z, fx, fy = motion_state(shot, u)
    cw, ch = cw0 * s0 * z, ch0 * s0 * z
    x = MEDIA_CARD["x"] + (MEDIA_CARD["w"] - cw) * fx
    y = MEDIA_CARD["y"] + (MEDIA_CARD["h"] - ch) * fy
    return x, y, cw, ch, cx, cy, cw0, ch0


def map_source_box(shot: dict, src_size: tuple[int, int], box: tuple[float, float, float, float],
                   u: float, clamp: bool = True) -> list[float] | None:
    """Map a source-pixel box (x, y, w, h) to output-frame pixels at shot time u.

    With clamp=True the box is clipped to the visible card (for the caption
    overlap check). With clamp=False the true mapped box is returned, even if
    part of it lies outside the card (for the card clipping check).
    """
    x, y, cw, ch, cx, cy, cw0, ch0 = content_rect(shot, src_size, u)
    sx, sy = cw / cw0, ch / ch0
    bx, by, bw, bh = box
    left = x + (bx - cx) * sx
    top = y + (by - cy) * sy
    right = left + bw * sx
    bottom = top + bh * sy
    if clamp:
        cl, ct = float(MEDIA_CARD["x"]), float(MEDIA_CARD["y"])
        cr, cb = cl + MEDIA_CARD["w"], ct + MEDIA_CARD["h"]
        left, top, right, bottom = max(left, cl), max(top, ct), min(right, cr), min(bottom, cb)
        if right - left <= 0.5 or bottom - top <= 0.5:
            return None
    return [round(left, 1), round(top, 1), round(right, 1), round(bottom, 1)]


def expected_end_card_frame(end_png: Path, shot: dict, u: float,
                            size: tuple[int, int] = (270, 480)):
    """Expected analysis-scale RGB frame of the end card at shot time u (numpy)."""
    import numpy as np
    im = Image.open(end_png).convert("RGB")
    z, fx, fy = motion_state(shot, u)
    win_w, win_h = im.width / z, im.height / z
    x = (im.width - win_w) * fx
    y = (im.height - win_h) * fy
    box = (int(round(x)), int(round(y)), int(round(x + win_w)), int(round(y + win_h)))
    frame = im.crop(box).resize(size, Image.LANCZOS)
    return np.asarray(frame, dtype=np.float32)


def _end_card_frame(im: Image.Image, shot: dict, u: float) -> Image.Image:
    z, fx, fy = motion_state(shot, u)
    win_w, win_h = im.width / z, im.height / z
    x = (im.width - win_w) * fx
    y = (im.height - win_h) * fy
    box = (int(round(x)), int(round(y)), int(round(x + win_w)), int(round(y + win_h)))
    return im.crop(box).resize((WIDTH, HEIGHT), Image.LANCZOS)


def _source_for_shot(shot: dict, timeline: dict, out_dir: Path, idx: int) -> tuple[Path, str]:
    base = Path(timeline["_base_dir"])
    if shot.get("end_card"):
        png = out_dir / f"end_card_{idx:02d}.png"
        T.render_end_card(timeline, png)
        return png, "image"
    if shot.get("generated"):
        raise RuntimeError(f"unknown generated source in shot {shot['id']}")
    src = (base / shot["source"]).resolve()
    if not src.exists():
        raise RuntimeError(f"shot {shot['id']}: source not found: {src}")
    kind = shot.get("type", "image")
    if kind not in ("image", "video"):
        raise RuntimeError(f"shot {shot['id']}: type must be image or video")
    if kind == "video":
        raise RuntimeError(f"shot {shot['id']}: video sources are not supported by the card renderer")
    return src, kind


def _caption_region(layout: dict, cpath: Path) -> tuple[Image.Image, tuple[int, int]]:
    """Caption overlay cropped to the area it can paint (fast per-frame paste)."""
    img = Image.open(cpath).convert("RGBA")
    x0, y0, x1, y1 = layout["pill_box"]
    bar_l = (WIDTH - 92) // 2 - 2
    bar_r = (WIDTH + 92) // 2 + 2
    box = (max(0, min(x0, bar_l)), max(0, y0 - 26), min(WIDTH, max(x1, bar_r)), min(HEIGHT, y1 + 2))
    return img.crop(box), (box[0], box[1])


def build_video(timeline: dict, out_dir: Path) -> dict:
    """Compose every frame and encode the video-only MP4. Returns layout info."""
    work = out_dir / "work"
    work.mkdir(parents=True, exist_ok=True)
    shots = timeline["shots"]
    bg_img = Image.open(T.render_background_png(work / "background.png")).convert("RGB")
    mask_img = Image.open(T.render_card_mask_png(work / "card_mask.png")).convert("RGBA").getchannel("A")
    card = MEDIA_CARD
    card_base = Image.new("RGB", (card["w"], card["h"]), CARD_BG)

    caption_layouts: dict[str, dict] = {}
    end_card_info = None
    video_only = work / "video_only.mp4"

    def shot_frames(i: int, shot: dict):
        frames = int(shot["frames"])
        span = max(frames - 1, 1)
        if shot.get("end_card"):
            png = work / f"end_card_{i:02d}.png"
            T.render_end_card(timeline, png)
            im = Image.open(png).convert("RGB")
            for f in range(frames):
                yield _end_card_frame(im, shot, f / span)
            return

        src, _ = _source_for_shot(shot, timeline, work, i)
        source = Image.open(src).convert("RGB")
        src_size = source.size
        cx, cy, cw0, ch0 = crop_rect(shot, src_size)
        window = source.crop((int(round(cx)), int(round(cy)), int(round(cx + cw0)), int(round(cy + ch0))))
        s0, _ = fit_scale(shot, src_size)

        caption = shot.get("caption")
        cap_region = None
        cap_pos = (0, 0)
        if caption:
            size = int(shot.get("caption_size", timeline.get("caption", {}).get("size", 64)))
            layout = T.layout_caption(caption, size=size)
            caption_layouts[shot["id"]] = layout
            cpath = work / f"caption_{shot['id']}.png"
            T.render_caption_png(layout, cpath)
            cap_region, cap_pos = _caption_region(layout, cpath)

        for f in range(frames):
            u = f / span
            z, fx, fy = motion_state(shot, u)
            s = s0 * z
            cw = max(1, int(round(window.width * s)))
            ch = max(1, int(round(window.height * s)))
            x = card["x"] + (card["w"] - cw) * fx
            y = card["y"] + (card["h"] - ch) * fy

            content = window.resize((cw, ch), Image.LANCZOS)
            canvas = card_base.copy()
            canvas.paste(content, (int(round(x - card["x"])), int(round(y - card["y"]))))
            frame = bg_img.copy()
            frame.paste(canvas, (card["x"], card["y"]), mask_img)

            if cap_region is not None:
                alpha = min(1.0, (f / FPS) / CAPTION_FADE_S)
                region = cap_region
                if alpha < 1.0:
                    r, g, b, a = cap_region.split()
                    a = a.point(lambda v, k=alpha: int(v * k))
                    region = Image.merge("RGBA", (r, g, b, a))
                frame.paste(region, cap_pos, region)
            yield frame

    err_log = work / "encode.log"
    cmd = [ffmpeg(), "-y", "-v", "error",
           "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{WIDTH}x{HEIGHT}", "-r", str(FPS), "-i", "pipe:0",
           "-c:v", "libx264", "-preset", "medium", "-crf", "19",
           "-profile:v", "high", "-level", "4.1", "-pix_fmt", "yuv420p",
           "-g", str(FPS * 2), "-keyint_min", str(FPS), "-sc_threshold", "0",
           "-movflags", "+faststart", "-an", str(video_only)]
    with open(err_log, "wb") as errf:
        proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stderr=errf)
        try:
            for i, shot in enumerate(shots):
                for frame in shot_frames(i, shot):
                    proc.stdin.write(frame.tobytes())
        finally:
            try:
                proc.stdin.close()
            except Exception:
                pass
        rc = proc.wait(timeout=900)
    if rc != 0:
        msg = err_log.read_text(encoding="utf-8", errors="ignore")[-1200:]
        raise RuntimeError(f"ffmpeg encode failed ({rc}): {msg}")

    if shots and shots[-1].get("end_card"):
        end_png = work / f"end_card_{len(shots) - 1:02d}.png"
        end_card_info = _end_card_info(timeline, end_png)
    return {
        "video_only": str(video_only),
        "caption_layouts": caption_layouts,
        "end_card": end_card_info,
        "media_card": dict(card),
        "caption_band": dict(CAPTION_BAND),
        "motion": {s["id"]: _motion_params(s)[0] for s in shots},
    }


def _end_card_info(timeline: dict, png: Path) -> dict:
    """Read back the generated end card layout without rewriting the file."""
    import tempfile
    with tempfile.TemporaryDirectory() as td:
        tmp = Path(td) / "end.png"
        info = T.render_end_card(timeline, tmp)
    info["image"] = str(png)
    return info


def extract_frame(video: Path, t: float, out_png: Path) -> None:
    out_png.parent.mkdir(parents=True, exist_ok=True)
    _run([ffmpeg(), "-y", "-v", "error", "-ss", f"{t:.4f}", "-i", str(video), "-frames:v", "1", str(out_png)])


def probe_video(path: Path) -> dict:
    p = subprocess.run(
        [ffprobe(), "-v", "error", "-print_format", "json", "-show_format", "-show_streams", str(path)],
        capture_output=True, text=True)
    if p.returncode != 0:
        raise RuntimeError(f"ffprobe failed: {p.stderr[-400:]}")
    import json
    return json.loads(p.stdout)
