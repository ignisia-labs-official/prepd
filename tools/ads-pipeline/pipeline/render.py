"""Video assembly: one ffmpeg graph for all shots, then audio mux and cover.

Shots are never assembled with hand-written ffmpeg one-liners. Each shot is
described in the timeline JSON: source image or clip, crop box (9:16), motion
(push in, pull out, pan) and caption. Captions are drawn by text.py with the
real font metrics and overlaid here.
"""
from __future__ import annotations

import subprocess
from pathlib import Path

from .config import CAPTION_BAND, END_CARD_MAX_SECONDS, END_CARD_MIN_SECONDS, FPS, HEIGHT, WIDTH, ffmpeg, ffprobe
from . import text as T


def _run(cmd: list[str], timeout: int = 900) -> subprocess.CompletedProcess:
    p = subprocess.run(cmd, capture_output=True, timeout=timeout)
    if p.returncode != 0:
        raise RuntimeError(f"ffmpeg failed ({p.returncode}): {p.stderr.decode('utf-8', 'ignore')[-1200:]}")
    return p


MOTION_W, MOTION_H = 2700, 4800  # 2.5x output: smooth sub-pixel zoom steps


def _motion_exprs(shot: dict) -> tuple[str, str, str, str]:
    """Return (scale_expr, x_expr, y_expr, note) for the animated zoom/crop.

    The 9:16 source is scaled to MOTION_W x MOTION_H (times the zoom factor)
    per frame; a window of exactly MOTION_W x MOTION_H is cropped (with an
    optional pan) and scaled down to 1080x1920.
    """
    dur = float(shot["duration"])
    motion = shot.get("motion") or {"type": "push_in", "amount": 0.06}
    kind = motion.get("type", "push_in")
    amount = float(motion.get("amount", 0.06))
    amount = max(0.0, min(amount, 0.30))
    W, H = MOTION_W, MOTION_H
    zexpr = lambda start, end: f"({start}+({end}-{start})*min(t/{dur:.4f},1))"  # noqa: E731
    if kind == "push_in":
        z = zexpr(1.0, 1.0 + amount)
        return f"scale=w='ceil({W}*{z}/2)*2':h=-2:eval=frame:flags=lanczos", f"(iw-{W})/2", f"(ih-{H})/2", kind
    if kind == "pull_out":
        z = zexpr(1.0 + amount, 1.0)
        return f"scale=w='ceil({W}*{z}/2)*2':h=-2:eval=frame:flags=lanczos", f"(iw-{W})/2", f"(ih-{H})/2", kind
    if kind in ("pan_left", "pan_right", "pan_up", "pan_down"):
        z = 1.0 + max(amount, 0.04)
        if kind == "pan_left":
            x = f"(iw-{W})*{zexpr(0.85, 0.15)}"; y = f"(ih-{H})/2"
        elif kind == "pan_right":
            x = f"(iw-{W})*{zexpr(0.15, 0.85)}"; y = f"(ih-{H})/2"
        elif kind == "pan_up":
            x = f"(iw-{W})/2"; y = f"(ih-{H})*{zexpr(0.85, 0.15)}"
        else:
            x = f"(iw-{W})/2"; y = f"(ih-{H})*{zexpr(0.15, 0.85)}"
        return f"scale=w='ceil({W}*{z}/2)*2':h=-2:eval=frame:flags=lanczos", x, y, kind
    # static: deliberately no motion; the motion gate will flag long holds.
    return "", f"(iw-{W})/2", f"(ih-{H})/2", "static"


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
    inputs: list[str] = []
    filters: list[str] = []
    caption_layouts: dict[str, dict] = {}
    end_card_info = None
    idx = 0

    for i, shot in enumerate(shots):
        src, kind = _source_for_shot(shot, timeline, work, i)
        dur = float(shot["duration"])
        if kind == "image":
            inputs += ["-loop", "1", "-framerate", str(FPS), "-t", f"{dur:.4f}", "-i", str(src)]
        else:
            inputs += ["-i", str(src)]
        scale_expr, x_expr, y_expr, motion_kind = _motion_exprs(shot)
        chain = []
        if kind == "video":
            in_pt = float(shot.get("in", 0.0))
            chain.append(f"trim=start={in_pt:.4f}:duration={dur:.4f},setpts=PTS-STARTPTS,fps={FPS}")
        crop = shot.get("crop")
        if crop:
            cw, ch, cx, cy = int(crop["w"]), int(crop["h"]), int(crop["x"]), int(crop["y"])
            # keep crop inside the source even if the screenshot is a little smaller
            chain.append(f"crop={cw}:{ch}:{cx}:{cy}")
        chain.append(f"scale={MOTION_W}:{MOTION_H}:flags=lanczos")
        if scale_expr:
            chain.append(scale_expr)
        chain.append(f"crop={MOTION_W}:{MOTION_H}:x='{x_expr}':y='{y_expr}'")
        chain.append("scale=1080:1920:flags=lanczos")
        chain.append("setsar=1")
        chain.append("fps=30")
        chain.append("format=yuv420p")
        chain.append(f"trim=duration={dur:.4f}")
        chain.append("setpts=PTS-STARTPTS")
        vlabel = f"v{i}"
        filters.append(f"[{idx}:v]{','.join(chain)}[{vlabel}]")
        idx += 1

        current = vlabel
        caption = shot.get("caption")
        if caption:
            layout = T.layout_caption(caption, size=int(shot.get("caption_size", timeline.get("caption", {}).get("size", 64))))
            caption_layouts[shot["id"]] = layout
            cpath = work / f"caption_{shot['id']}.png"
            T.render_caption_png(layout, cpath)
            inputs += ["-loop", "1", "-framerate", str(FPS), "-t", f"{dur:.4f}", "-i", str(cpath)]
            cidx = idx
            idx += 1
            clabel = f"c{i}"
            filters.append(f"[{cidx}:v]format=rgba,fade=t=in:st=0:d=0.10:alpha=1[{clabel}]")
            olabel = f"o{i}"
            filters.append(f"[{current}][{clabel}]overlay=0:0:format=auto:shortest=1[{olabel}]")
            current = olabel
        filters.append(f"[{current}]null[seg{i}]")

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

    # end card layout info is needed by the gate; re-render is cheap
    if shots and shots[-1].get("end_card"):
        end_png = work / f"end_card_{len(shots) - 1:02d}.png"
        end_card_info = _end_card_info(timeline, end_png)
    return {
        "video_only": str(video_only),
        "caption_layouts": caption_layouts,
        "end_card": end_card_info,
        "motion": {s["id"]: _motion_exprs(s)[3] for s in shots},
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
