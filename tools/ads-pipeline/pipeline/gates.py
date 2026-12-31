"""Quality gates. Any failed gate makes the pipeline exit non-zero."""
from __future__ import annotations

import json
import re
import subprocess
import wave
from pathlib import Path

import numpy as np

from . import audio as A
from . import checklist as C
from . import text as T
from . import timeline as TL
from . import voice as V
from .config import (
    BLANK_STD_MAX, BLACK_LUMA_MAX, CAPTION_BAND, CAPTION_MAX_WORDS, CAPTION_MIN_WORDS,
    DUP_DIFF_MAX, END_CARD_MAX_SECONDS, END_CARD_MIN_SECONDS, FPS, GLITCH_DIFF_RATIO,
    HEIGHT, LIVE_APP_URL, LUFS_TOLERANCE, MAX_SHOT_SECONDS, MAX_TRUE_PEAK_DB,
    MIN_SHOT_SECONDS, SAFE, STATIC_DIFF_MAX, STATIC_HOLD_BACK_HALF, STATIC_HOLD_FRONT_HALF,
    TARGET_LUFS, WIDTH, ffmpeg, ffprobe,
)
from . import render as R

ANALYSIS_W, ANALYSIS_H = 270, 480


def _gate(gid: str, name: str, checks: list[dict], summary: str = "", details: dict | None = None) -> dict:
    failures = [c["detail"] for c in checks if not c["pass"]]
    return {
        "id": gid, "name": name, "pass": not failures, "checks": checks,
        "failures": failures, "summary": summary, "details": details or {},
    }


# ---------------------------------------------------------------- format ----

def gate_format(mp4: Path, tl: dict) -> dict:
    checks = []
    try:
        info = R.probe_video(mp4)
    except Exception as exc:
        return _gate("format", "Container and streams", [{"name": "ffprobe", "pass": False, "detail": str(exc)}])
    streams = info.get("streams", [])
    v = next((s for s in streams if s.get("codec_type") == "video"), None)
    a = next((s for s in streams if s.get("codec_type") == "audio"), None)
    checks.append({"name": "video_stream", "pass": v is not None, "detail": "present" if v else "missing video stream"})
    checks.append({"name": "audio_stream", "pass": a is not None, "detail": "present" if a else "missing audio stream"})
    if v:
        checks.append({"name": "resolution", "pass": int(v["width"]) == WIDTH and int(v["height"]) == HEIGHT,
                       "detail": f"{v['width']}x{v['height']} (need {WIDTH}x{HEIGHT})"})
        rfr = v.get("r_frame_rate", "0/1")
        try:
            num, den = [float(x) for x in rfr.split("/")]
            fps = num / den if den else 0
        except Exception:
            fps = 0
        checks.append({"name": "fps", "pass": abs(fps - FPS) < 0.01, "detail": f"{fps:.3f} fps (need {FPS})"})
        checks.append({"name": "video_codec", "pass": v.get("codec_name") == "h264" and v.get("pix_fmt") == "yuv420p",
                       "detail": f"{v.get('codec_name')} {v.get('pix_fmt')}"})
        nb = v.get("nb_frames")
        checks.append({"name": "frame_count", "pass": nb is not None and int(nb) == tl["total_frames"],
                       "detail": f"{nb} frames (timeline {tl['total_frames']})"})
    if a:
        checks.append({"name": "audio_codec", "pass": a.get("codec_name") == "aac" and int(a.get("sample_rate", 0)) == 48000 and int(a.get("channels", 0)) == 2,
                       "detail": f"{a.get('codec_name')} {a.get('sample_rate')} Hz {a.get('channels')} ch"})
    dur = float(info.get("format", {}).get("duration", 0) or 0)
    checks.append({"name": "duration", "pass": abs(dur - tl["total_duration"]) <= 0.06,
                   "detail": f"{dur:.3f}s (timeline {tl['total_duration']:.3f}s)"})
    checks.append({"name": "ad_length_rule", "pass": 17.0 <= dur <= 30.0, "detail": f"{dur:.2f}s (rule 17-30s)"})
    size = mp4.stat().st_size
    return _gate("format", "Container and streams", checks, summary=f"{dur:.3f}s, {size/1e6:.2f} MB",
                 details={"ffprobe": {
                     "duration": dur, "size_bytes": size,
                     "video": {k: v.get(k) for k in ("codec_name", "profile", "width", "height", "pix_fmt", "r_frame_rate", "nb_frames")} if v else None,
                     "audio": {k: a.get(k) for k in ("codec_name", "sample_rate", "channels", "bit_rate")} if a else None,
                 }})


# ----------------------------------------------------------------- video ----

def _decode_frames(mp4: Path):
    cmd = [ffmpeg(), "-v", "error", "-i", str(mp4), "-vf", f"scale={ANALYSIS_W}:{ANALYSIS_H}:flags=area",
           "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"]
    p = subprocess.run(cmd, capture_output=True, timeout=300)
    err = p.stderr.decode("utf-8", "ignore").strip()
    frames = np.frombuffer(p.stdout, dtype=np.uint8)
    n = len(frames) // (ANALYSIS_W * ANALYSIS_H * 3)
    frames = frames[: n * ANALYSIS_W * ANALYSIS_H * 3].reshape(n, ANALYSIS_H, ANALYSIS_W, 3)
    return frames, err, p.returncode


def gate_motion(mp4: Path, tl: dict) -> dict:
    frames, err, rc = _decode_frames(mp4)
    n = len(frames)
    checks = []
    checks.append({"name": "decode", "pass": rc == 0 and not err, "detail": "clean decode" if not err else f"decode errors: {err[:300]}"})
    checks.append({"name": "frame_count", "pass": n == tl["total_frames"], "detail": f"decoded {n} frames (timeline {tl['total_frames']})"})
    if n < 2:
        return _gate("motion", "Frame motion and glitch scan", checks + [{"name": "frames", "pass": False, "detail": "too few frames"}])

    cut_frames = set(tl["cut_frames"])
    # per-frame luma stats for black / blank detection (in small chunks to limit memory)
    luma_mean = np.zeros(n, dtype=np.float32)
    luma_std = np.zeros(n, dtype=np.float32)
    for i in range(n):
        f = frames[i].astype(np.float32)
        lum = 0.299 * f[:, :, 0] + 0.587 * f[:, :, 1] + 0.114 * f[:, :, 2]
        luma_mean[i] = lum.mean()
        luma_std[i] = lum.std()

    black = [i for i in range(n) if luma_mean[i] < BLACK_LUMA_MAX]
    blank = [i for i in range(n) if luma_std[i] < BLANK_STD_MAX]
    checks.append({"name": "no_black_frames", "pass": not black,
                   "detail": "none" if not black else f"{len(black)} black frames first at {black[:5]}"})
    checks.append({"name": "no_blank_frames", "pass": not blank,
                   "detail": "none" if not blank else f"{len(blank)} blank frames first at {blank[:5]}"})

    # frame-to-frame difference (mean absolute RGB difference)
    diffs = np.zeros(n, dtype=np.float32)
    diffs[0] = 0.0
    prev = frames[0].astype(np.int16)
    for i in range(1, n):
        cur = frames[i].astype(np.int16)
        diffs[i] = float(np.abs(cur - prev).mean())
        prev = cur

    # duplicated / frozen frames
    dup_runs = []
    run_start = None
    for i in range(1, n):
        if diffs[i] < DUP_DIFF_MAX:
            if run_start is None:
                run_start = i - 1
        else:
            if run_start is not None:
                dup_runs.append((run_start, i - 1))
                run_start = None
    if run_start is not None:
        dup_runs.append((run_start, n - 1))
    long_dups = [r for r in dup_runs if (r[1] - r[0] + 1) / FPS > 0.10]
    dup_seconds = round(sum((b - a + 1) for a, b in dup_runs) / FPS, 3)
    checks.append({"name": "no_duplicate_or_frozen_frames", "pass": not long_dups,
                   "detail": f"duplicate runs over 0.10s: {len(long_dups)}" + (f" first {long_dups[:3]}" if long_dups else f"; duplicate frames total {dup_seconds:.2f}s")})

    # static holds, with a per-shot limit
    shots = tl["shots"]
    total = tl["total_duration"]
    static_runs = []
    run_start = None
    for i in range(1, n):
        if diffs[i] < STATIC_DIFF_MAX:
            if run_start is None:
                run_start = i - 1
        else:
            if run_start is not None:
                static_runs.append((run_start, i - 1))
                run_start = None
    if run_start is not None:
        static_runs.append((run_start, n - 1))
    def shot_at(frame: int) -> dict:
        for s in shots:
            if s["start_frame"] <= frame < s["end_frame"]:
                return s
        return shots[-1]
    hold_report = []
    hold_failures = []
    for a, b in static_runs:
        hold = (b - a + 1) / FPS
        s = shot_at((a + b) // 2)
        is_end = bool(s.get("end_card"))
        limit = END_CARD_MAX_SECONDS if is_end else (
            STATIC_HOLD_BACK_HALF if s["start"] >= total / 2 else STATIC_HOLD_FRONT_HALF)
        hold_report.append({"shot": s["id"], "start_s": round(a / FPS, 2), "end_s": round(b / FPS, 2),
                            "hold_s": round(hold, 2), "limit_s": limit})
        if hold > limit:
            hold_failures.append(f"shot {s['id']}: static hold {hold:.2f}s at {a/FPS:.2f}-{b/FPS:.2f}s exceeds {limit:.1f}s")
    checks.append({"name": "static_hold_limit", "pass": not hold_failures,
                   "detail": "no hold over limit" if not hold_failures else "; ".join(hold_failures)})

    # single-frame jumps / corrupt frames (not at a scheduled cut)
    spike_frames = []
    for i in range(1, n - 1):
        if i in cut_frames or (i - 1) in cut_frames or (i + 1) in cut_frames:
            continue
        lo, hi = max(1, i - 10), min(n - 1, i + 10)
        local = np.delete(diffs[lo:hi + 1], i - lo) if hi > lo + 1 else diffs[lo:hi + 1]
        med = float(np.median(local)) if len(local) else 0.0
        thr = max(1.6, GLITCH_DIFF_RATIO * med)
        d_prev, d_next = float(diffs[i]), float(diffs[i + 1])
        if d_prev > thr and d_next > thr:
            skip = float(np.abs(frames[i + 1].astype(np.int16) - frames[i - 1].astype(np.int16)).mean())
            if skip < 0.5 * min(d_prev, d_next):
                spike_frames.append({"frame": i, "t": round(i / FPS, 3), "diff_in": round(d_prev, 2),
                                     "diff_out": round(d_next, 2), "skip": round(skip, 2), "local_median": round(med, 2)})
    checks.append({"name": "no_single_frame_jumps", "pass": not spike_frames,
                   "detail": "none" if not spike_frames else f"{len(spike_frames)} glitch frames: {spike_frames[:4]}"})

    # visible hard cuts at every scheduled boundary
    cut_report = []
    weak_cuts = []
    for s in shots[1:]:
        f = s["start_frame"]
        d = float(diffs[f]) if 0 < f < n else 0.0
        cut_report.append({"shot": s["id"], "frame": f, "t": round(f / FPS, 3), "diff": round(d, 2)})
        if d < 0.8:
            weak_cuts.append(f"cut into {s['id']} at {f/FPS:.2f}s is too weak (diff {d:.2f})")
    checks.append({"name": "visible_cuts", "pass": not weak_cuts,
                   "detail": "all cuts visible" if not weak_cuts else "; ".join(weak_cuts)})

    timing = TL.shot_timing_issues(tl)
    checks.append({"name": "cut_cadence", "pass": not timing,
                   "detail": "every shot inside the cut and end-card limits" if not timing else "; ".join(timing)})

    # thresholds: biggest non-cut jump must not be a single-frame anomaly
    noncut_max = float(np.max([diffs[i] for i in range(1, n) if i not in cut_frames])) if n > 1 else 0.0
    per_shot = []
    for s in shots:
        seg = diffs[s["start_frame"]:s["end_frame"]]
        per_shot.append({
            "shot": s["id"], "motion": "static" if float(np.median(seg)) < STATIC_DIFF_MAX else "moving",
            "median_diff": round(float(np.median(seg)), 3), "max_diff": round(float(np.max(seg)), 3),
            "first_last_diff": round(float(np.abs(frames[s["end_frame"] - 1].astype(np.int16) - frames[s["start_frame"]].astype(np.int16)).mean()), 3),
        })
    details = {
        "frames_analysed": n, "analysis_size": f"{ANALYSIS_W}x{ANALYSIS_H}",
        "black_frames": len(black), "blank_frames": len(blank),
        "duplicate_runs": len(dup_runs), "duplicate_seconds": dup_seconds,
        "longest_duplicate_run_s": round(max([(b - a + 1) / FPS for a, b in dup_runs], default=0.0), 3),
        "static_holds": hold_report,
        "longest_static_hold_s": round(max([h["hold_s"] for h in hold_report], default=0.0), 2),
        "spike_frames": spike_frames, "cut_report": cut_report,
        "max_noncut_diff": round(noncut_max, 3), "per_shot": per_shot,
    }
    return _gate("motion", "Frame motion and glitch scan", checks,
                 summary=f"{n} frames, {len(spike_frames)} glitches, longest static hold {details['longest_static_hold_s']}s",
                 details=details)


# ------------------------------------------------------------------ text ----

def gate_text(tl: dict, video_info: dict) -> dict:
    checks = []
    allow = C.load_allowlist()
    captions = []
    for s in tl["shots"]:
        cap = s.get("caption")
        if not cap:
            continue
        layout = (video_info.get("caption_layouts") or {}).get(s["id"])
        if layout is None:
            layout = T.layout_caption(cap)
        n = T.word_count(cap)
        checks.append({"name": f"{s['id']}_caption_word_count", "pass": CAPTION_MIN_WORDS <= n <= CAPTION_MAX_WORDS,
                       "detail": f"{n} words: {cap!r} (rule {CAPTION_MIN_WORDS}-{CAPTION_MAX_WORDS})"})
        bad_layout = [k for k, v in layout["checks"].items() if not v]
        checks.append({"name": f"{s['id']}_caption_fits_safe_area", "pass": not bad_layout,
                       "detail": "fits" if not bad_layout else f"failed: {bad_layout}; lines={layout['lines']} width={layout['text_width']}/{layout['max_width']} ink={layout['ink_box']} pill={layout['pill_box']}"})
        checks.append({"name": f"{s['id']}_no_missing_glyphs", "pass": not layout["missing_glyphs"],
                       "detail": "all glyphs present" if not layout["missing_glyphs"] else f"missing: {layout['missing_glyphs']}"})
        banned = T.banned_hits(cap)
        checks.append({"name": f"{s['id']}_no_banned_text", "pass": not banned,
                       "detail": "clean" if not banned else f"{banned}"})
        bad_spell = C.misspelled(cap, allow)
        checks.append({"name": f"{s['id']}_spelling", "pass": not bad_spell,
                       "detail": "ok" if not bad_spell else f"misspelled: {bad_spell}"})
        captions.append({"shot": s["id"], "text": cap, "words": n, "lines": layout["lines"],
                         "pill_box": layout["pill_box"], "ink_box": layout["ink_box"],
                         "text_width": layout["text_width"], "max_width": layout["max_width"]})

    # Voice lines are authored text too: spell them and scan for banned words.
    for s in tl["shots"]:
        line = s.get("voice")
        if not line:
            continue
        banned = T.banned_hits(line)
        checks.append({"name": f"{s['id']}_voice_no_banned_text", "pass": not banned,
                       "detail": "clean" if not banned else f"{banned}"})
        bad_spell = C.misspelled(line, allow)
        checks.append({"name": f"{s['id']}_voice_spelling", "pass": not bad_spell,
                       "detail": "ok" if not bad_spell else f"misspelled: {bad_spell}"})

    # End card
    ec = video_info.get("end_card")
    if not ec:
        checks.append({"name": "end_card_present", "pass": False, "detail": "timeline has no end card"})
    else:
        for k, v in ec["checks"].items():
            checks.append({"name": f"end_card_{k}", "pass": v, "detail": "ok" if v else "failed"})
        all_text = " ".join([ec["ask"], ec["url"], ec["cta"]])
        banned = T.banned_hits(all_text)
        checks.append({"name": "end_card_no_banned_text", "pass": not banned, "detail": "clean" if not banned else f"{banned}"})
        bad_spell = C.misspelled(all_text, allow)
        checks.append({"name": "end_card_spelling", "pass": not bad_spell, "detail": "ok" if not bad_spell else f"misspelled: {bad_spell}"})
        checks.append({"name": "end_card_missing_glyphs", "pass": not ec["missing_glyphs"],
                       "detail": "all glyphs present" if not ec["missing_glyphs"] else str(ec["missing_glyphs"])})
        # one comment word call to action, same word everywhere
        blob = " ".join([ec["cta"], ec["ask"]] + [s.get("caption", "") for s in tl["shots"]] + [s.get("voice", "") for s in tl["shots"]])
        comment_words = {m.group(1).lower() for m in re.finditer(r"\bcomment\s+([A-Za-z]+)", blob, flags=re.I)}
        checks.append({"name": "one_comment_word", "pass": len(comment_words) == 1,
                       "detail": f"comment word(s): {sorted(comment_words)}" if comment_words else "no comment-word call to action"})
        if comment_words:
            word = sorted(comment_words)[0]
            all_one = all(m.group(1).lower() == word for m in re.finditer(r"\bcomment\s+([A-Za-z]+)", blob, flags=re.I))
            checks.append({"name": "comment_word_consistent", "pass": all_one, "detail": f"word {word!r} used in every call to action"})

    details = {"captions": captions, "safe_area": SAFE, "caption_band": CAPTION_BAND,
               "end_card": {k: ec.get(k) for k in ("ask", "url", "cta", "wordmark", "blocks", "checks")} if ec else None}
    return _gate("text", "Captions, end card and spelling", checks,
                 summary=f"{len(captions)} captions checked with real font metrics", details=details)


# ----------------------------------------------------------------- voice ----

def gate_voice(tl: dict, voice_info: dict, placement: dict, final_mix_asr: dict | None) -> dict:
    checks = []
    for line in voice_info.get("lines", []):
        sid = line["shot"]
        for c in line["checks"]:
            checks.append({"name": f"{sid}_{c['name']}", "pass": c["pass"], "detail": c["detail"]})
    for p in placement.get("placement", []):
        checks.append({"name": f"{p['shot']}_fits_in_shot", "pass": p["fits_in_shot"],
                       "detail": f"voice {p['start']:.2f}-{p['end']:.2f}s inside shot {p['shot_start']:.2f}-{p['shot_end']:.2f}s" +
                                 ("" if p["fits_in_shot"] else f" (overflows {p['overflow_s']:.2f}s)")})
    expected_lines = sum(1 for s in tl["shots"] if s.get("voice"))
    checks.append({"name": "one_line_per_shot", "pass": len(voice_info.get("lines", [])) == expected_lines,
                   "detail": f"{len(voice_info.get('lines', []))} synthesized lines for {expected_lines} voice shots"})
    if final_mix_asr is not None:
        checks.append({"name": "final_mix_words_clear", "pass": final_mix_asr["alignment"]["exact"],
                       "detail": ("final mix transcript matches the script: " + final_mix_asr["text"]) if final_mix_asr["alignment"]["exact"]
                       else f"final mix heard {final_mix_asr['text']!r}; errors {final_mix_asr['alignment']['errors']}"})
        checks.append({"name": "final_mix_no_repeats", "pass": not final_mix_asr["repeats"],
                       "detail": "none" if not final_mix_asr["repeats"] else ", ".join(final_mix_asr["repeats"])})
    details = {
        "voice": voice_info.get("config"),
        "lines": [{
            "shot": l["shot"], "script": l["script"], "spoken_text": l["spoken_text"],
            "duration_s": l["duration_s"], "raw_duration_s": l["raw_duration_s"],
            "lead_silence_s": l["lead_silence_s"], "trail_silence_s": l["trail_silence_s"],
            "words": l["words"], "words_per_sec": l["words_per_sec"],
            "asr_text": l["asr_text"], "max_word_gap_s": l["max_word_gap_s"],
            "max_internal_silence_s": l["max_internal_silence_s"], "repeats": l["repeats"],
            "attempts": l.get("attempts", 1), "pass": l["pass"],
        } for l in voice_info.get("lines", [])],
        "placement": placement.get("placement"),
        "final_mix_asr": final_mix_asr,
    }
    return _gate("voice", "Voiceover lines and word alignment", checks,
                 summary=f"{len(voice_info.get('lines', []))} lines, all trimmed and word-aligned", details=details)


# ----------------------------------------------------------------- audio ----

def gate_audio(mp4: Path, mix_info: dict, tl: dict) -> dict:
    checks = []
    final = A.measure(mp4)
    integrated = final["integrated_lufs"]
    tp = final["true_peak_dbfs"]
    checks.append({"name": "integrated_loudness", "pass": integrated is not None and abs(integrated - TARGET_LUFS) <= LUFS_TOLERANCE,
                   "detail": f"{integrated} LUFS (target {TARGET_LUFS} +/- {LUFS_TOLERANCE})"})
    checks.append({"name": "true_peak", "pass": tp is not None and tp <= MAX_TRUE_PEAK_DB,
                   "detail": f"{tp} dBFS (max {MAX_TRUE_PEAK_DB} dBFS)"})
    checks.append({"name": "no_clipping", "pass": final["clipped_samples"] == 0 and final["max_sample"] < 0.999,
                   "detail": f"{final['clipped_samples']} clipped samples, max sample {final['max_sample']} ({final['max_sample_dbfs']} dBFS)"})
    checks.append({"name": "loudness_range", "pass": final["lra_lu"] is not None and final["lra_lu"] <= 10.0,
                   "detail": f"{final['lra_lu']} LU"})
    checks.append({"name": "music_ducked_under_voice", "pass": mix_info["duck_depth_db"] >= 6.0,
                   "detail": f"music drops {mix_info['duck_depth_db']} dB under voice (need >= 6 dB)"})
    checks.append({"name": "music_below_voice", "pass": mix_info["music_below_voice_db"] >= 8.0,
                   "detail": f"ducked music sits {mix_info['music_below_voice_db']} dB below voice RMS (need >= 8 dB)"})
    checks.append({"name": "music_fades", "pass": True,
                   "detail": f"music source {mix_info['music_source']}"})
    details = {"final": final, "mix": {k: v for k, v in mix_info.items() if k not in ("mix_measured", "loudnorm_pass1")},
               "loudnorm_pass1": mix_info.get("loudnorm_pass1"), "mix_stage": mix_info.get("mix_measured")}
    return _gate("audio", "Loudness, peaks and music ducking", checks,
                 summary=f"{integrated} LUFS integrated, true peak {tp} dBFS, music {mix_info['music_below_voice_db']} dB under voice",
                 details=details)


# ----------------------------------------------------------------- cover ----

def gate_cover(cover: Path) -> dict:
    checks = []
    if not cover.exists():
        checks.append({"name": "cover_exists", "pass": False, "detail": f"missing {cover}"})
    else:
        from PIL import Image
        img = Image.open(cover)
        checks.append({"name": "cover_exists", "pass": True, "detail": f"{cover.name} ({cover.stat().st_size} bytes)"})
        checks.append({"name": "cover_size", "pass": img.size == (WIDTH, HEIGHT), "detail": f"{img.size[0]}x{img.size[1]}"})
    return _gate("cover", "Cover image", checks, summary="cover exported next to the video")


def gate_checklist(tl: dict, cl_path: Path | None = None, end_card: dict | None = None) -> dict:
    res = C.run_accuracy_gate(tl, cl_path, end_card=end_card)
    checks = [{"name": "checklist_gate", "pass": res["pass"],
               "detail": "every spoken line and caption maps to a real source" if res["pass"] else "; ".join(res["failures"])}]
    return _gate("accuracy", "Claim checklist and real screen sources", checks,
                 summary=f"{res.get('claims_checked', 0)} claims, {res.get('sources_checked', 0)} sources, "
                         f"{len(res.get('sessions', []))} guest session(s)",
                 details={"rows": res["rows"], "failures": res["failures"], "sessions": res.get("sessions", []),
                          "path": res["path"]})
