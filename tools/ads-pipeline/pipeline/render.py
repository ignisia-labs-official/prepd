"""Video assembly: one ffmpeg graph for all shots, then audio mux and cover.

Shots are never assembled with hand-written ffmpeg one-liners. Each shot is
described in the timeline JSON: source image or clip, crop box (9:16), motion
(push in, pull out, pan) and caption.

Layout: every app shot is a 720x1280 card inside the 1080x1920 frame
(background: generated dark artwork, no content) with the caption in a
reserved band below the card. Captions therefore never cover app text,
buttons or the tab bar. The end card is a full-frame opaque shot with motion
and no caption layer at all.
"""
from __future__ import annotations

import subprocess
from pathlib import Path

from PIL import Image

from .config import (
    CAPTION_BAND, END_CARD_MAX_SECONDS, END_CARD_MIN_SECONDS, FPS, HEIGHT,
    MEDIA_BOTTOM, MEDIA_CARD, WIDTH, ffmpeg, ffprobe,
)
from . import text as T

# Motion is rendered on a 2x oversampled source and scaled down, so zoom and
# pan steps stay smooth.
CARD_MOTION_W, CARD_MOTION_H = 1440, 2560     # 720x1280 card, 2x
END_MOTION_W, END_MOTION_H = 2160, 3840       # 1080x1920 end card, 2x

MOTION_AMOUNT_MAX = 0.30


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


def _motion_filter(shot: dict, out_w: int, out_h: int) -> tuple[str | None, str]:
    """Return (zoompan filter or None for static, kind).

    zoompan evaluates its zoom/x/y expressions on every output frame against
    the real frame size, so a centred push-in stays centred. (A crop after a
    per-frame scale pins x/y to the first, unzoomed frame.)
    """
    kind, amount = _motion_params(shot)
    frames = int(shot.get("frames") or round(float(shot["duration"]) * FPS))
    span = max(frames - 1, 1)
    u = f"min(on/{span},1)"
    if kind == "push_in":
        z = f"1+{amount:.4f}*{u}"
    elif kind == "pull_out":
        z = f"{1.0 + amount:.4f}-{amount:.4f}*{u}"
    elif kind in ("pan_left", "pan_right", "pan_up", "pan_down"):
        z = f"{1.0 + max(amount, 0.04):.4f}"
    else:
        return None, kind
    cx = "iw/2-(iw/zoom/2)"
    cy = "ih/2-(ih/zoom/2)"
    if kind == "pan_left":
        x = f"(iw-iw/zoom)*(0.85+(0.15-0.85)*{u})"; y = cy
    elif kind == "pan_right":
        x = f"(iw-iw/zoom)*(0.15+(0.85-0.15)*{u})"; y = cy
    elif kind == "pan_up":
        x = cx; y = f"(ih-ih/zoom)*(0.85+(0.15-0.85)*{u})"
    elif kind == "pan_down":
        x = cx; y = f"(ih-ih/zoom)*(0.15+(0.85-0.15)*{u})"
    else:
        x, y = cx, cy
    return f"zoompan=z='{z}':x='{x}':y='{y}':d=1:s={out_w}x{out_h}:fps={FPS}", kind


def map_source_box(shot: dict, src_size: tuple[int, int], box: tuple[float, float, float, float],
                   u: float) -> list[float] | None:
    """Map a source-pixel box (x, y, w, h) to output-frame pixels at shot time u.

    Mirrors the zoompan graph: crop -> zoom window (win = crop / zoom, placed
    at pan fraction fx, fy) -> scaled to the card -> card offset in the frame.
    Returns the box clamped to the card, or None when it falls outside it.
    """
    crop = shot.get("crop")
    if crop:
        cx, cy, cw, ch = float(crop["x"]), float(crop["y"]), float(crop["w"]), float(crop["h"])
    else:
        cx, cy, cw, ch = 0.0, 0.0, float(src_size[0]), float(src_size[1])
    z, fx, fy = motion_state(shot, u)
    win_w, win_h = cw / z, ch / z
    X = (cw - win_w) * fx
    Y = (ch - win_h) * fy
    sx = MEDIA_CARD["w"] / win_w
    sy = MEDIA_CARD["h"] / win_h

    def mp(px: float, py: float) -> tuple[float, float]:
        return (MEDIA_CARD["x"] + (px - cx - X) * sx,
                MEDIA_CARD["y"] + (py - cy - Y) * sy)

    bx, by, bw, bh = box
    x0, y0 = mp(bx, by)
    x1, y1 = mp(bx + bw, by + bh)
    left, top = min(x0, x1), min(y0, y1)
    right, bottom = max(x0, x1), max(y0, y1)
    # Clip to the visible card (the card mask hides everything outside it).
    cl, ct = MEDIA_CARD["x"], MEDIA_CARD["y"]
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
    return src, kind


def build_video(timeline: dict, out_dir: Path) -> dict:
    """Render all shots and assemble the video-only MP4. Returns layout info."""
    work = out_dir / "work"
    work.mkdir(parents=True, exist_ok=True)
    shots = timeline["shots"]
    bg_png = T.render_background_png(work / "background.png")
    mask_png = T.render_card_mask_png(work / "card_mask.png")
    card = MEDIA_CARD

    inputs: list[str] = []
    filters: list[str] = []
    caption_layouts: dict[str, dict] = {}
    end_card_info = None
    idx = 0

    def add_loop_input(path: Path, dur: float) -> int:
        nonlocal idx
        # Small tail padding: overlay/alphamerge can drop the last frame of a
        # stream that ends exactly with the shot; the hard trim cuts to length.
        inputs.extend(["-loop", "1", "-framerate", str(FPS), "-t", f"{dur + 0.15:.4f}", "-i", str(path)])
        i = idx
        idx += 1
        return i

    for i, shot in enumerate(shots):
        src, kind = _source_for_shot(shot, timeline, work, i)
        dur = float(shot["duration"])
        if shot.get("end_card"):
            si = add_loop_input(src, dur)
            motion_filter, _ = _motion_filter(shot, WIDTH, HEIGHT)
            chain = [f"scale={END_MOTION_W}:{END_MOTION_H}:flags=lanczos"]
            if motion_filter:
                chain.append(motion_filter)
            else:
                chain.append(f"scale={WIDTH}:{HEIGHT}:flags=lanczos")
            chain += ["setsar=1", f"fps={FPS}", "format=yuv420p", f"trim=duration={dur:.4f}",
                      "setpts=PTS-STARTPTS", f"settb=1/{FPS}"]
            filters.append(f"[{si}:v]{','.join(chain)}[seg{i}]")
            continue

        # App shot: background -> rounded app card -> caption in the reserved band.
        bi = add_loop_input(bg_png, dur)
        mi = add_loop_input(mask_png, dur)
        if kind == "image":
            si = add_loop_input(src, dur)
            src_chain = []
        else:
            inputs += ["-i", str(src)]
            si = idx
            idx += 1
            in_pt = float(shot.get("in", 0.0))
            src_chain = [f"trim=start={in_pt:.4f}:duration={dur:.4f}", "setpts=PTS-STARTPTS", f"fps={FPS}"]
        crop = shot.get("crop")
        if crop:
            cw, ch, cx, cy = int(crop["w"]), int(crop["h"]), int(crop["x"]), int(crop["y"])
            src_chain.append(f"crop={cw}:{ch}:{cx}:{cy}")
        motion_filter, _ = _motion_filter(shot, card["w"], card["h"])
        src_chain.append(f"scale={CARD_MOTION_W}:{CARD_MOTION_H}:flags=lanczos")
        if motion_filter:
            src_chain.append(motion_filter)
        else:
            src_chain.append(f"scale={card['w']}:{card['h']}:flags=lanczos")
        src_chain += [f"fps={FPS}", "format=rgba", f"trim=duration={dur:.4f}", "setpts=PTS-STARTPTS"]
        filters.append(f"[{si}:v]{','.join(src_chain)}[cardpre{i}]")
        filters.append(f"[{mi}:v]format=rgba,alphaextract,fps={FPS},trim=duration={dur:.4f},setpts=PTS-STARTPTS[cmask{i}]")
        filters.append(f"[cardpre{i}][cmask{i}]alphamerge[card{i}]")
        filters.append(f"[{bi}:v]format=rgb24,fps={FPS},trim=duration={dur:.4f},setpts=PTS-STARTPTS[bg{i}]")
        filters.append(f"[bg{i}][card{i}]overlay=x={card['x']}:y={card['y']}:format=auto:shortest=1[comp{i}]")
        current = f"comp{i}"

        caption = shot.get("caption")
        if caption:
            size = int(shot.get("caption_size", timeline.get("caption", {}).get("size", 64)))
            layout = T.layout_caption(caption, size=size)
            caption_layouts[shot["id"]] = layout
            cpath = work / f"caption_{shot['id']}.png"
            T.render_caption_png(layout, cpath)
            ci = add_loop_input(cpath, dur)
            filters.append(f"[{ci}:v]format=rgba,fade=t=in:st=0:d=0.10:alpha=1,"
                           f"trim=duration={dur:.4f},setpts=PTS-STARTPTS[cap{i}]")
            filters.append(f"[{current}][cap{i}]overlay=0:0:format=auto:shortest=1[compc{i}]")
            current = f"compc{i}"

        # Hard trim after the last overlay: no caption or card pixel can spill
        # into the next shot.
        filters.append(f"[{current}]trim=duration={dur:.4f},setpts=PTS-STARTPTS,"
                       f"format=yuv420p,setsar=1,settb=1/{FPS}[seg{i}]")

    concat_in = "".join(f"[seg{i}]" for i in range(len(shots)))
    filters.append(f"{concat_in}concat=n={len(shots)}:v=1:a=0[vout]")
    video_only = work / "video_only.mp4"
    cmd = [ffmpeg(), "-y", "-v", "error", *inputs,
           "-filter_complex", ";".join(filters), "-map", "[vout]",
           "-r", str(FPS), "-c:v", "libx264", "-preset", "medium", "-crf", "19",
           "-profile:v", "high", "-level", "4.1", "-pix_fmt", "yuv420p",
           "-g", str(FPS * 2), "-keyint_min", str(FPS), "-sc_threshold", "0",
           "-movflags", "+faststart", "-an", str(video_only)]
    _run(cmd)

    # end card layout info is needed by the gate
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
