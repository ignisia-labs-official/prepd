"""Timeline loading and validation."""
from __future__ import annotations

import json
from pathlib import Path

from .config import (
    CAPTION_MAX_WORDS, CAPTION_MIN_WORDS, END_CARD_MAX_SECONDS, END_CARD_MIN_SECONDS,
    FPS, HEIGHT, MAX_SHOT_SECONDS, MIN_SHOT_SECONDS, PIPELINE_DIR, REPO_ROOT, WIDTH,
)
from . import text as T


class TimelineError(ValueError):
    pass


def load_timeline(path: str | Path) -> dict:
    path = Path(path).resolve()
    if not path.exists():
        raise TimelineError(f"timeline not found: {path}")
    try:
        tl = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise TimelineError(f"timeline is not valid JSON: {exc}") from exc
    tl["_path"] = str(path)
    tl["_base_dir"] = str(path.parent)
    tl["_repo_root"] = str(REPO_ROOT)
    tl["_pipeline_dir"] = str(PIPELINE_DIR)
    validate_timeline(tl)
    return tl


def validate_timeline(tl: dict) -> None:
    errors: list[str] = []
    for key in ("id", "shots"):
        if key not in tl:
            errors.append(f"missing key: {key}")
    if errors:
        raise TimelineError("; ".join(errors))
    fps = int(tl.get("fps", FPS))
    if fps != 30:
        raise TimelineError(f"fps must be 30 (format rule), got {fps}")
    if int(tl.get("width", WIDTH)) != WIDTH or int(tl.get("height", HEIGHT)) != HEIGHT:
        raise TimelineError("width and height must be 1080x1920")
    shots = tl["shots"]
    if not isinstance(shots, list) or not shots:
        raise TimelineError("shots must be a non-empty list")
    seen = set()
    frame_cursor = 0
    for i, shot in enumerate(shots):
        sid = shot.get("id")
        if not sid:
            errors.append(f"shot #{i} has no id")
            continue
        if sid in seen:
            errors.append(f"duplicate shot id: {sid}")
        seen.add(sid)
        if "duration" not in shot and "frames" not in shot:
            errors.append(f"shot {sid}: needs duration or frames")
            continue
        frames = int(shot["frames"]) if "frames" in shot else int(round(float(shot["duration"]) * fps))
        if frames < 1:
            errors.append(f"shot {sid}: duration is zero")
            continue
        shot["frames"] = frames
        shot["start_frame"] = frame_cursor
        shot["start"] = round(frame_cursor / fps, 6)
        frame_cursor += frames
        shot["end_frame"] = frame_cursor
        shot["end"] = round(frame_cursor / fps, 6)
        shot["duration"] = round(frames / fps, 6)
        if shot.get("caption"):
            n = T.word_count(shot["caption"])
            if not (CAPTION_MIN_WORDS <= n <= CAPTION_MAX_WORDS):
                errors.append(f"shot {sid}: caption has {n} words; rule is {CAPTION_MIN_WORDS}-{CAPTION_MAX_WORDS}")
        if shot.get("voice"):
            if not isinstance(shot["voice"], str) or not shot["voice"].strip():
                errors.append(f"shot {sid}: voice must be a non-empty string (one line per shot)")
        crop = shot.get("crop")
        if crop:
            for k in ("x", "y", "w", "h"):
                if k not in crop:
                    errors.append(f"shot {sid}: crop needs x, y, w, h")
            if all(k in crop for k in ("x", "y", "w", "h")):
                cx, cy, cw, ch = float(crop["x"]), float(crop["y"]), float(crop["w"]), float(crop["h"])
                if cw <= 0 or ch <= 0:
                    errors.append(f"shot {sid}: crop size must be positive")
                if cx != 0:
                    errors.append(f"shot {sid}: crop cuts the left edge (x={cx}); the whole capture width must stay visible in the card")
                if shot.get("source") and not shot.get("end_card"):
                    try:
                        from PIL import Image
                        with Image.open(Path(tl["_base_dir"]) / shot["source"]) as im:
                            src_w, src_h = im.size
                        if cw != src_w:
                            errors.append(f"shot {sid}: crop width {cw} is not the full capture width {src_w}; never crop the left or right edge of the app")
                        if cy < 0 or cy + ch > src_h:
                            errors.append(f"shot {sid}: crop y={cy} h={ch} is outside the {src_h} px capture height")
                    except Exception:
                        pass
        if shot.get("type", "image") not in ("image", "video"):
            errors.append(f"shot {sid}: type must be image or video")
    tl["fps"] = fps
    tl["total_frames"] = frame_cursor
    tl["total_duration"] = round(frame_cursor / fps, 6)
    tl["cut_frames"] = [s["start_frame"] for s in shots if s.get("start_frame", 0) > 0]
    if errors:
        raise TimelineError("\n".join(errors))


def shot_timing_issues(tl: dict) -> list[str]:
    """Format-rule timing checks used by the gate."""
    issues = []
    total = tl["total_duration"]
    if not (17.0 <= total <= 30.0):
        issues.append(f"total duration {total:.2f}s is outside 17-30s")
    for i, s in enumerate(tl["shots"]):
        d = s["duration"]
        is_end = bool(s.get("end_card")) or i == len(tl["shots"]) - 1
        if is_end:
            if not (END_CARD_MIN_SECONDS <= d <= END_CARD_MAX_SECONDS):
                issues.append(f"shot {s['id']}: end card is {d:.2f}s; rule is {END_CARD_MIN_SECONDS}-{END_CARD_MAX_SECONDS}s")
        else:
            if d > MAX_SHOT_SECONDS:
                issues.append(f"shot {s['id']}: {d:.2f}s is longer than the {MAX_SHOT_SECONDS}s cut limit")
            if d < MIN_SHOT_SECONDS:
                issues.append(f"shot {s['id']}: {d:.2f}s is shorter than {MIN_SHOT_SECONDS}s")
    if not tl["shots"][-1].get("end_card"):
        issues.append("last shot must be the end card (end_card: true)")
    if len(tl["shots"]) < 4:
        issues.append("an ad needs at least 4 shots")
    return issues
