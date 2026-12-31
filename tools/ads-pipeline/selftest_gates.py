#!/usr/bin/env python3
"""Self-test: prove the gates fail on bad input (not only pass on good input).

Run: python3 tools/ads-pipeline/selftest_gates.py
Uses only synthetic ffmpeg clips and copies of the example captures in a temp
folder. Fast (no TTS, no render of a full ad).
"""
from __future__ import annotations

import copy
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from pipeline import checklist as C  # noqa: E402
from pipeline import gates as G  # noqa: E402
from pipeline import render as R  # noqa: E402
from pipeline import report as RP  # noqa: E402
from pipeline import text as T  # noqa: E402
from pipeline import timeline as TL  # noqa: E402
from pipeline.config import FONT_DISPLAY, HEIGHT, WIDTH, ffmpeg  # noqa: E402
from pipeline.report import TILE_H, TILE_W  # noqa: E402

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
                   "end": frames / 30.0, "duration": frames / 30.0, "frames": frames}],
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

        print("== caption band gates (reserved band, real element boxes) ==")
        lay = T.layout_caption("The recipe needs one teaspoon of cumin.")
        s01 = tl_real["shots"][0]
        ov_ok = G.caption_element_overlaps(tl_real, s01, lay["pill_box"])
        expect(ov_ok["has_sidecar"] and not ov_ok["text"] and not ov_ok["controls"],
               "caption in the reserved band covers no app text and no control",
               f"{ov_ok['elements_checked']} real boxes mapped; pill {lay['pill_box']}")
        # Same caption moved onto the "Add to meal plan" button: caught by element name.
        side01 = json.loads((EXAMPLE / "captures" / "recipe_cumin_rice.json").read_text())
        btn = next(c for c in side01["controls"] if c["label"] == "Add to meal plan")
        bad_pill = R.map_source_box(s01, (780, 1688), (btn["x"], btn["y"], btn["w"], btn["h"]), 0.5)
        ov_bad = G.caption_element_overlaps(tl_real, s01, bad_pill)
        names = [o["element"] for o in ov_bad["text"] + ov_bad["controls"]]
        expect(bool(ov_bad["text"]), "caption moved over the app screen is caught as app-text overlap", str(names[:6]))
        expect(any("Add to meal plan" in n for n in [o["element"] for o in ov_bad["controls"]]),
               "caption over a button is caught as a control overlap", str([o["element"] for o in ov_bad["controls"]][:4]))
        expect(any("Add to meal plan" in n for n in [o["element"] for o in ov_bad["text"]]),
               "the overlapped element names come from the real capture sidecar", str([o["element"] for o in ov_bad["text"]][:4]))
        long3 = T.layout_caption("Two jars of cumin in your pantry.", size=110)
        expect(not long3["pass"] and len(long3["lines"]) > 2 and not long3["checks"]["line_count_ok"],
               "caption that needs more than two lines fails the line cap", f"{len(long3['lines'])} lines at size 110")
        expect(lay["checks"]["pill_below_media_card"], "normal caption sits below the media card")
        expect(not T.layout_caption("Two jars of cumin in your pantry.", size=64)["checks"]["pill_below_media_card"] is False,
               "reserved-band check is active")

        print("== app card clipping gates (no app text or control cut by the card) ==")
        good = G.element_card_clips(tl_real, tl_real["shots"][5])
        expect(good["has_sidecar"] and not good["text"] and not good["controls"],
               "whole-capture shot keeps every app text box and control inside the card",
               f"{good['elements_checked']} real boxes mapped")
        # Injected fault: the old side crop (x=40, w=700) cut "Dry goods" on the
        # left and the Settings tab on the right.
        bad = copy.deepcopy(tl_real["shots"][5])
        bad["crop"] = {"x": 40, "y": 444, "w": 700, "h": 1244}
        cl = G.element_card_clips(tl_real, bad)
        bad_names = [o["element"] for o in cl["text"]] + [o["element"] for o in cl["controls"]]
        expect(bool(cl["text"]) and any(o["cut_px"].get("left") for o in cl["text"]),
               "side-cropped shot is flagged: app text cut at the card edge", str(bad_names[:6]))
        expect(any("Dry goods" in n for n in [o["element"] for o in cl["text"]]),
               "clipped element is named from the real sidecar (Dry goods)", str([o["element"] for o in cl["text"]][:5]))
        expect(bool(cl["controls"]) and any(o["cut_px"].get("right") for o in cl["controls"]),
               "control cut at the right edge is flagged and named", str([o["element"] for o in cl["controls"]][:5]))
        tl_bad = copy.deepcopy(tl_real)
        tl_bad["shots"][5] = bad
        g = G.gate_text(tl_bad, {"end_card": None})
        cn = check_names(g)
        expect(not cn["s06_app_text_not_clipped_by_card"]["pass"], "gate_text fails on clipped app text",
               cn["s06_app_text_not_clipped_by_card"]["detail"][:120])
        expect(not cn["s06_app_controls_not_clipped_by_card"]["pass"], "gate_text fails on clipped controls",
               cn["s06_app_controls_not_clipped_by_card"]["detail"][:120])
        g_good = G.gate_text(tl_real, {"end_card": None})
        cn = check_names(g_good)
        expect(all(cn[f"s0{i}_app_text_not_clipped_by_card"]["pass"] and cn[f"s0{i}_app_controls_not_clipped_by_card"]["pass"] for i in range(1, 9)),
               "all eight app shots keep their text and controls inside the card")

        print("== end card gates (opaque, on a cut, no caption pixels) ==")
        end_png = tmp / "end_card.png"
        T.render_end_card(tl_real, end_png)
        n_pre, n_end = 20, 30
        total = n_pre + n_end
        tl_ec = {"id": "selftest-ec", "fps": 30, "width": WIDTH, "height": HEIGHT, "total_frames": total,
                 "total_duration": total / 30.0, "cut_frames": [n_pre],
                 "shots": [{"id": "pre", "start_frame": 0, "end_frame": n_pre, "start": 0.0, "end": n_pre / 30.0,
                            "duration": n_pre / 30.0, "frames": n_pre},
                           {"id": "s09", "start_frame": n_pre, "end_frame": total, "start": n_pre / 30.0,
                            "end": total / 30.0, "duration": n_end / 30.0, "frames": n_end,
                            "end_card": True, "motion": {"type": "push_in", "amount": 0.05}}]}
        ec_shot = tl_ec["shots"][-1]
        end_exp = [R.expected_end_card_frame(end_png, ec_shot, i / (n_end - 1)) for i in range(n_end)]
        pre_frames = moving_frames(n_pre)
        vi = {"end_card": {"image": str(end_png)}}

        v = tmp / "ec_clean.mp4"; make_clip(v, pre_frames + [f for f in end_exp])
        g = G.gate_end_card(v, tl_ec, vi); cn = check_names(g)
        expect(cn["end_card_starts_on_cut"]["pass"] and cn["end_card_opaque"]["pass"] and cn["no_caption_on_end_card"]["pass"],
               "clean opaque end card on a real cut passes", g["summary"])

        # previous caption still on screen during the end card (ghost caption layer)
        T.render_caption_png(lay, tmp / "caption_s01.png")
        cap_img = Image.open(tmp / "caption_s01.png").convert("RGBA").resize((270, 480), Image.LANCZOS)
        ghost = []
        for f in end_exp:
            base = Image.fromarray(f.astype(np.uint8), "RGB").convert("RGBA")
            ghost.append(np.asarray(Image.alpha_composite(base, cap_img).convert("RGB"), dtype=np.float32))
        v = tmp / "ec_caption.mp4"; make_clip(v, pre_frames + ghost)
        g = G.gate_end_card(v, tl_ec, vi); cn = check_names(g)
        expect(not cn["no_caption_on_end_card"]["pass"], "caption pixels on end-card frames fail", cn["no_caption_on_end_card"]["detail"][:110])

        # transparent end card: grocery screen showing through
        groc = Image.open(EXAMPLE / "captures" / "recipe_cumin_rice.png").convert("RGB")
        gw = groc.crop((0, 330, 780, 1717)).resize((270, 480), Image.LANCZOS)
        ga = np.asarray(gw, dtype=np.float32)
        blend = [0.5 * f + 0.5 * ga for f in end_exp]
        v = tmp / "ec_alpha.mp4"; make_clip(v, pre_frames + blend)
        g = G.gate_end_card(v, tl_ec, vi); cn = check_names(g)
        expect(not cn["end_card_opaque"]["pass"], "semi-transparent end card with screen bleed fails", cn["end_card_opaque"]["detail"][:110])

        # no real cut into the end card (previous frames almost identical to it)
        v = tmp / "ec_nocut.mp4"; make_clip(v, [end_exp[0].copy() for _ in range(n_pre)] + [f for f in end_exp])
        g = G.gate_end_card(v, tl_ec, vi); cn = check_names(g)
        expect(not cn["end_card_starts_on_cut"]["pass"], "end card that does not start on a real cut fails", cn["end_card_starts_on_cut"]["detail"])

        print("== contact sheet gates (built from decoded frames) ==")
        sheet_mp4 = tmp / "sheet_src.mp4"; make_clip(sheet_mp4, moving_frames(90))
        tl_sheet = fake_timeline(90)
        sheet = tmp / "sheet.jpg"
        info = RP.build_contact_sheet(sheet_mp4, tl_sheet, sheet, tmp / "sheetwork")
        ver = RP.verify_contact_sheet(sheet, info)
        g = G.gate_contact_sheet(sheet, info, ver); cn = check_names(g)
        expect(all(c["pass"] for c in g["checks"]), "contact sheet built from decoded frames passes its match check", g["summary"])
        expect(info["decoded"] == len(info["samples"]) == 2 and all(s["t"] == round(s["frame"] / 30, 3) for s in info["samples"]),
               "sheet labels come from the decoded frame numbers", str([(s["frame"], s["t"]) for s in info["samples"]]))
        # Corrupt one tile to black, exactly the reported fault.
        img = Image.open(sheet).convert("RGB")
        x0, y0 = TILE_W, 0
        for yy in range(y0, y0 + 480):
            for xx in range(x0, x0 + TILE_W):
                img.putpixel((xx, yy), (0, 0, 0))
        bad_sheet = tmp / "sheet_bad.jpg"; img.save(bad_sheet, quality=90, subsampling=0)
        ver2 = RP.verify_contact_sheet(bad_sheet, info)
        g2 = G.gate_contact_sheet(bad_sheet, info, ver2); cn2 = check_names(g2)
        expect(not cn2["every_tile_matches_source_frame"]["pass"], "black tile that does not match its source frame fails",
               cn2["every_tile_matches_source_frame"]["detail"][:110])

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
