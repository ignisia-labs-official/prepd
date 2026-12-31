#!/usr/bin/env python3
"""Self-test: prove the gates fail on bad input (not only pass on good input).

Run: python3 tools/ads-pipeline/selftest_gates.py
Uses only synthetic ffmpeg clips and copies of the example captures in a temp
folder. Fast (no TTS, no render of a full ad).
"""
from __future__ import annotations

import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from pipeline import checklist as C  # noqa: E402
from pipeline import gates as G  # noqa: E402
from pipeline import text as T  # noqa: E402
from pipeline import timeline as TL  # noqa: E402
from pipeline.config import FONT_DISPLAY, HEIGHT, WIDTH, ffmpeg  # noqa: E402

EXAMPLE = HERE / "examples" / "cumin-third-jar"
END_CARD = {"ask": "Plan your week free.", "cta": "Comment PLAN", "url": "go-prepd.vercel.app"}
FAILS: list[str] = []


def expect(cond: bool, label: str, detail: str = "") -> None:
    print(("PASS  " if cond else "FAIL  ") + label + (f"  [{detail}]" if detail else ""))
    if not cond:
        FAILS.append(label)


def fake_timeline(frames: int = 90) -> dict:
    return {
        "id": "selftest", "fps": 30, "width": WIDTH, "height": HEIGHT,
        "total_frames": frames, "total_duration": frames / 30.0, "cut_frames": [],
        "shots": [{"id": "a", "start_frame": 0, "end_frame": frames, "start": 0.0,
                   "end": frames / 30.0, "duration": frames / 30.0}],
    }


def make_clip(path: Path, frames: list[np.ndarray]) -> None:
    h, w = frames[0].shape[:2]
    raw = b"".join(f.astype(np.uint8).tobytes() for f in frames)
    p = subprocess.run([ffmpeg(), "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
                        "-s", f"{w}x{h}", "-r", "30", "-i", "pipe:0",
                        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "16", str(path)],
                       input=raw, capture_output=True, timeout=120)
    if p.returncode != 0:
        raise RuntimeError(p.stderr.decode("utf-8", "ignore")[-400:])


def moving_frames(n: int, w: int = 270, h: int = 480) -> list[np.ndarray]:
    out = []
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    for i in range(n):
        x = int((i * 4) % (w - 40))
        base = np.zeros((h, w, 3), dtype=np.float32)
        base[:, :, 0] = 70 + 30 * np.sin(yy / 40 + i / 9)
        base[:, :, 1] = 80 + 25 * np.cos(xx / 50 + i / 11)
        base[:, :, 2] = 90 + 20 * np.sin((xx + yy) / 60 + i / 7)
        base[:, x:x + 40, :] = 245
        out.append(np.clip(base, 0, 255))
    return out


def check_names(gate: dict) -> dict:
    return {c["name"]: c for c in gate["checks"]}


def main() -> int:
    print("== text gates ==")
    banned = T.banned_hits("Your jar is ~1/10ths full today.")
    expect(bool(banned), "broken app string ~1/10ths is rejected", str(banned))
    expect(not T.banned_hits("Two jars of cumin in your pantry."), "clean caption has no banned text")
    expect(bool(T.banned_hits("Prepd beats Mealime, free trial now.")), "competitor and free-trial claims rejected")
    expect(bool(T.banned_hits("Plan your week \u2014 free.")), "em dash rejected")
    long_layout = T.layout_caption(
        "This caption is far too long to fit inside the safe area because it keeps going and going without stopping at all", size=64)
    expect(not long_layout["pass"], "overlong caption fails the real-metrics layout", str({k: v for k, v in long_layout["checks"].items() if not v}))
    missing = T.missing_glyphs("Cumin \U0001F336 jar", FONT_DISPLAY)
    expect(bool(missing), "missing glyph box is detected", repr(missing))
    expect(bool(C.misspelled("Two jars of cuminn in your pantry.")), "misspelled word is detected", str(C.misspelled("Two jars of cuminn in your pantry.")))
    expect(not C.misspelled("One bottle of oil, not 15 milliliters."), "allowlisted food words pass spelling")

    with tempfile.TemporaryDirectory() as td:
        tmp = Path(td)
        print("== motion gates (synthetic clips) ==")
        n = 90
        clean = moving_frames(n)
        frozen = list(clean[:30]) + [clean[29].copy() for _ in range(30)] + list(clean[60:])
        black = list(clean)
        for i in (45,):
            black[i] = np.zeros_like(clean[i])
        glitch = list(clean)
        glitch[45] = np.full_like(clean[45], 255)
        blank = list(clean)
        blank[45] = np.full_like(clean[45], 250)
        tl = fake_timeline(n)

        v = tmp / "clean.mp4"; make_clip(v, clean)
        g = G.gate_motion(v, tl); cn = check_names(g)
        expect(cn["no_black_frames"]["pass"] and cn["no_blank_frames"]["pass"] and cn["no_duplicate_or_frozen_frames"]["pass"]
               and cn["no_single_frame_jumps"]["pass"], "clean moving clip passes motion checks")

        v = tmp / "frozen.mp4"; make_clip(v, frozen)
        g = G.gate_motion(v, tl); cn = check_names(g)
        expect(not cn["no_duplicate_or_frozen_frames"]["pass"], "frozen frame held 1s fails duplicate check", cn["no_duplicate_or_frozen_frames"]["detail"][:80])

        base_frames = moving_frames(30)
        hold_frames = base_frames + [base_frames[-1].copy() for _ in range(90)]  # 3.0 s still hold
        v = tmp / "hold.mp4"; make_clip(v, hold_frames)
        tl_hold = fake_timeline(len(hold_frames))
        g = G.gate_motion(v, tl_hold); cn = check_names(g)
        expect(not cn["static_hold_limit"]["pass"], "static hold over 2s fails", cn["static_hold_limit"]["detail"][:90])

        v = tmp / "black.mp4"; make_clip(v, black)
        g = G.gate_motion(v, tl); cn = check_names(g)
        expect(not cn["no_black_frames"]["pass"], "black frame fails")

        v = tmp / "blank.mp4"; make_clip(v, blank)
        g = G.gate_motion(v, tl); cn = check_names(g)
        expect(not cn["no_blank_frames"]["pass"], "blank frame fails")

        v = tmp / "glitch.mp4"; make_clip(v, glitch)
        g = G.gate_motion(v, tl); cn = check_names(g)
        expect(not cn["no_single_frame_jumps"]["pass"], "single-frame jump fails glitch check", cn["no_single_frame_jumps"]["detail"][:80])

        print("== checklist gates (example captures, tampered in temp) ==")
        base = tmp / "ad"
        shutil.copytree(EXAMPLE / "captures", base / "captures")
        for name in ("timeline.json", "checklist.json"):
            shutil.copy(EXAMPLE / name, base / name)
        tl_real = TL.load_timeline(base / "timeline.json")
        res = C.run_accuracy_gate(tl_real, end_card=END_CARD)
        expect(res["pass"], "untouched checklist passes", "; ".join(res["failures"])[:120])

        # 1. Claim a screen text that is not on the screen.
        cl = json.loads((base / "checklist.json").read_text())
        cl["claims"][0]["screen_text"] = ["33 to buy"]
        p = base / "bad1.json"; p.write_text(json.dumps(cl))
        res = C.run_accuracy_gate(tl_real, p, end_card=END_CARD)
        expect(not res["pass"] and any("not visible" in f for f in res["failures"]), "invented screen text fails", "; ".join(res["failures"])[:120])

        # 2. Two guest sessions cut together.
        sc = base / "captures" / "pantry_cumin.json"
        side = json.loads(sc.read_text()); side["session_id"] = "other-session"
        sc.write_text(json.dumps(side))
        res = C.run_accuracy_gate(tl_real, base / "checklist.json", end_card=END_CARD)
        expect(not res["pass"] and any("different guest sessions" in f for f in res["failures"]), "two guest sessions fail", "; ".join(res["failures"])[:120])

        # 3. Restore session, add a broken app string on screen inside the crop.
        side["session_id"] = json.loads((base / "captures" / "grocery_list.json").read_text())["session_id"]
        side["text_elements"].append({"text": "~1/10ths full", "tag": "div", "x": 300, "y": 600, "w": 150, "h": 30})
        sc.write_text(json.dumps(side))
        res = C.run_accuracy_gate(tl_real, base / "checklist.json", end_card=END_CARD)
        expect(not res["pass"] and any("broken app string" in f for f in res["failures"]), "broken app string on screen fails", "; ".join(res["failures"])[:120])

        # 4. Missing claim for a caption.
        cl = json.loads((EXAMPLE / "checklist.json").read_text())
        cl["claims"] = [c for c in cl["claims"] if c["id"] != "s03.caption"]
        p = tmp / "bad_missing.json"; p.write_text(json.dumps(cl))
        res = C.run_accuracy_gate(tl_real, p, end_card=END_CARD)
        expect(not res["pass"] and any("missing checklist claim" in f for f in res["failures"]), "caption without a claim fails", "; ".join(res["failures"])[:120])

        # 5. Orphan / invented claim text.
        cl = json.loads((EXAMPLE / "checklist.json").read_text())
        cl["claims"].append({"id": "extra", "type": "caption", "shot": "s03", "text": "You have 38 jars.", "source": "pantry_screen", "screen_text": ["cumin"]})
        p = tmp / "bad_orphan.json"; p.write_text(json.dumps(cl))
        res = C.run_accuracy_gate(tl_real, p, end_card=END_CARD)
        expect(not res["pass"] and any("does not match any shot" in f for f in res["failures"]), "invented caption claim fails", "; ".join(res["failures"])[:120])

        print("== timeline validation / exit code ==")
        bad_tl = json.loads((EXAMPLE / "timeline.json").read_text())
        bad_tl["shots"][0]["caption"] = "This caption has way too many words for the rule"
        bp = tmp / "bad_timeline.json"; bp.write_text(json.dumps(bad_tl))
        proc = subprocess.run([sys.executable, str(HERE / "ads_pipeline.py"), str(bp)], capture_output=True, text=True, timeout=60)
        expect(proc.returncode != 0, "bad timeline exits non-zero before any render", f"exit {proc.returncode}")

    print()
    if FAILS:
        print(f"SELFTEST FAILED: {len(FAILS)} checks: {FAILS}")
        return 1
    print("SELFTEST PASSED: every injected defect was caught")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
