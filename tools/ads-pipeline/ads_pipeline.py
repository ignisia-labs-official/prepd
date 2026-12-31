#!/usr/bin/env python3
"""Prepd ad pipeline: timeline JSON in, gated 1080x1920 MP4 + cover + QA report out.

Usage:
  python3 tools/ads-pipeline/ads_pipeline.py tools/ads-pipeline/examples/cumin-third-jar/timeline.json

Exit code is 0 only when every gate passes. Any failed gate exits non-zero, the
export is renamed .REJECTED.mp4 and no cover is written.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import shutil
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from pipeline import audio as A  # noqa: E402
from pipeline import gates as G  # noqa: E402
from pipeline import render as R  # noqa: E402
from pipeline import report as RP  # noqa: E402
from pipeline import text as T  # noqa: E402
from pipeline import timeline as TL  # noqa: E402
from pipeline import voice as V  # noqa: E402
from pipeline.config import FPS, TARGET_LUFS  # noqa: E402


def log(msg: str) -> None:
    print(msg, flush=True)


def run_voice(tl: dict, work_dir: Path, rerolls: int) -> dict:
    vcfg = tl.get("voice") or {}
    voice = vcfg.get("voice", "en-US-AndrewNeural")
    rate = vcfg.get("rate", "+0%")
    pitch = vcfg.get("pitch", "+0Hz")
    volume = vcfg.get("volume", "+0%")
    pronounce = vcfg.get("pronounce") or {}
    vdir = work_dir / "voice"
    vdir.mkdir(parents=True, exist_ok=True)
    lines = []
    for s in tl["shots"]:
        line = s.get("voice")
        if not line:
            continue
        best = None
        attempts = 0
        for attempt in range(1, rerolls + 2):
            attempts = attempt
            try:
                info = V.synth_and_check(line, voice, rate, pitch, volume, pronounce, vdir, f"{s['id']}_try{attempt}")
            except Exception as exc:
                log(f"  voice {s['id']} try {attempt}: error {exc}")
                continue
            fails = sum(1 for c in info["checks"] if not c["pass"])
            info["attempts"] = attempt
            info["shot"] = s["id"]
            if best is None or fails < best[0]:
                best = (fails, info)
            if fails == 0:
                break
            log(f"  voice {s['id']} try {attempt}: {fails} check(s) failed, retrying")
        if best is None:
            raise V.VoiceError(f"voice synthesis failed for shot {s['id']}: {line!r}")
        info = best[1]
        # keep the winning wav under a stable name
        stable = vdir / f"{s['id']}.wav"
        shutil.copyfile(info["wav"], stable)
        info["wav"] = str(stable)
        lines.append(info)
        p = "PASS" if info["pass"] else "FAIL"
        log(f"  voice {s['id']}: {info['duration_s']:.2f}s {info['words_per_sec']} w/s [{p}] {info['asr_text']!r}")
    placement = V.place_lines(lines, tl, work_dir / "voice_track.wav")
    return {"config": {"engine": "edge-tts", "voice": voice, "rate": rate, "pitch": pitch, "volume": volume,
                       "pronounce": pronounce},
            "lines": lines, "placement": placement, "track_wav": str(work_dir / "voice_track.wav")}


def mux_with_remaster(video_only: Path, premix: Path, mix_wav: Path, final_mp4: Path, tp_target: float = -1.5) -> dict:
    """Mux audio, measure the real MP4, and remaster once if AAC moved the peak."""
    A.remux_audio(video_only, mix_wav, final_mp4)
    m = A.measure(final_mp4)
    attempts = 1
    while attempts < 4:
        lufs_ok = m["integrated_lufs"] is not None and abs(m["integrated_lufs"] - TARGET_LUFS) <= 0.3
        tp_ok = m["true_peak_dbfs"] is not None and m["true_peak_dbfs"] <= -1.1
        clip_ok = m["clipped_samples"] == 0
        if lufs_ok and tp_ok and clip_ok:
            break
        if not tp_ok:
            tp_target -= 0.4
        A.loudnorm_two_pass(premix, mix_wav, target_lufs=TARGET_LUFS, true_peak=tp_target)
        A.remux_audio(video_only, mix_wav, final_mp4)
        m = A.measure(final_mp4)
        attempts += 1
    return m


def main() -> int:
    ap = argparse.ArgumentParser(description="Prepd ad pipeline")
    ap.add_argument("timeline", help="Path to the ad timeline JSON")
    ap.add_argument("--voice-rerolls", type=int, default=2, help="Extra synthesis tries for a line that fails a voice check")
    ap.add_argument("--keep-work", action="store_true", help="Keep intermediate files (work/ is always kept for audit)")
    args = ap.parse_args()

    t_start = time.time()
    try:
        tl = TL.load_timeline(args.timeline)
    except TL.TimelineError as exc:
        log(f"TIMELINE ERROR:\n{exc}")
        return 2

    base = Path(tl["_base_dir"])
    out_dir = (base / (tl.get("output_dir") or "out")).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    work = out_dir / "work"
    work.mkdir(parents=True, exist_ok=True)
    ad_id = tl["id"]
    final_mp4 = out_dir / f"{ad_id}.mp4"
    rejected_mp4 = out_dir / f"{ad_id}.REJECTED.mp4"
    cover_jpg = out_dir / f"{ad_id}_cover.jpg"
    for stale in (final_mp4, rejected_mp4, cover_jpg):
        if stale.exists():
            stale.unlink()

    log(f"== {ad_id}: {len(tl['shots'])} shots, {tl['total_frames']} frames, {tl['total_duration']:.3f}s ==")

    # 1+2. Voice line by line, music ducking and mix. A TTS take can still
    # fault only when it sits under the music (the solo line passes), so the
    # mixed track is transcribed here and the whole voice take is re-rolled
    # (up to 2 extra takes) until every word in the premix matches the script.
    scripts = [s["voice"] for s in tl["shots"] if s.get("voice")]
    pronounce = (tl.get("voice") or {}).get("pronounce") or {}
    voice_info = None
    mix_info = None
    premix_asr = None
    for take in range(1, 4):
        log(f"[1/7] voice lines (edge-tts, one line per shot), take {take}")
        voice_info = run_voice(tl, work, max(0, args.voice_rerolls))
        log("[2/7] music, ducking and loudness mix")
        mix_info = A.build_mix(tl, Path(voice_info["track_wav"]), work)
        premix_asr = V.final_mix_check(Path(mix_info["mix_wav"]), scripts, pronounce, work / "premix_check")
        ok = premix_asr["alignment"]["exact"] and not premix_asr["repeats"]
        if ok:
            break
        log(f"  take {take}: premix transcript does not match the script: {premix_asr['text']!r}; re-rolling voice lines")
    log(f"  mix: {mix_info['mix_measured']['integrated_lufs']} LUFS, TP {mix_info['mix_measured']['true_peak_dbfs']} dBFS, "
        f"music {mix_info['music_below_voice_db']} dB under voice (duck {mix_info['duck_depth_db']} dB)")

    # 3. Video
    log("[3/7] rendering shots and captions")
    video_info = R.build_video(tl, out_dir)

    # 4. Mux with the real final audio measurement loop
    log("[4/7] muxing audio and video")
    final_audio = mux_with_remaster(Path(video_info["video_only"]), Path(mix_info["mix_wav"]), Path(mix_info["mix_wav"]),
                                    final_mp4, tp_target=-1.5)

    # 5. Cover frame
    cover_at = float(tl.get("cover_at", 0.6))
    cover_frame = work / "cover_frame.png"
    R.extract_frame(final_mp4, cover_at, cover_frame)
    T.render_cover_png(cover_frame, cover_jpg)

    # 6. Listen to the final mix (whole track ASR against the full script)
    log("[5/7] final mix speech check")
    scripts = [s["voice"] for s in tl["shots"] if s.get("voice")]
    pronounce = (tl.get("voice") or {}).get("pronounce") or {}
    mixed_asr = V.final_mix_check(final_mp4, scripts, pronounce, work)
    log(f"  final mix heard: {mixed_asr['text']!r} (exact={mixed_asr['alignment']['exact']})")

    # 7. Gates
    log("[6/7] quality gates")
    gates = []
    gates.append(G.gate_format(final_mp4, tl))
    gates.append(G.gate_motion(final_mp4, tl))
    gates.append(G.gate_text(tl, video_info))
    gates.append(G.gate_checklist(tl, end_card=video_info.get("end_card")))
    gates.append(G.gate_voice(tl, voice_info, voice_info["placement"], mixed_asr))
    gates.append(G.gate_audio(final_mp4, mix_info, tl))
    gates.append(G.gate_cover(cover_jpg))
    gates.append(G.gate_end_card(final_mp4, tl, video_info))

    # Contact sheet is written for both pass and fail so a reviewer can look.
    log("[7/7] contact sheet and QA report")
    cs = out_dir / f"{ad_id}_contact_sheet.jpg"
    sheet_info = RP.build_contact_sheet(final_mp4, tl, cs, work)
    sheet_verify = RP.verify_contact_sheet(cs, sheet_info)
    gates.append(G.gate_contact_sheet(cs, sheet_info, sheet_verify))

    passed = all(g["pass"] for g in gates)

    if not passed:
        # Loud failure: no shippable-looking export.
        if final_mp4.exists():
            final_mp4.replace(rejected_mp4)
        if cover_jpg.exists():
            cover_jpg.unlink()

    meta = {
        "built_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "voice": voice_info["config"],
        "music_source": mix_info["music_source"],
        "target_lufs": TARGET_LUFS,
        "final_name": rejected_mp4.name if not passed else final_mp4.name,
        "final_size_mb": round((rejected_mp4 if not passed else final_mp4).stat().st_size / 1e6, 2),
        "cover_name": cover_jpg.name if passed else None,
        "contact_sheet_name": cs.name,
        "accuracy": {"path": str((base / (tl.get("checklist") or "checklist.json")).resolve())},
        "final_audio_measured": final_audio,
        "elapsed_s": round(time.time() - t_start, 1),
    }
    md, js = RP.write_report(out_dir, tl, gates, meta)

    log("")
    log("GATE RESULTS")
    for g in gates:
        log(f"  [{'PASS' if g['pass'] else 'FAIL'}] {g['name']}: {g['summary']}")
        for f in g["failures"]:
            log(f"         - {f}")
    log("")
    if passed:
        log(f"PASS: {final_mp4}")
        log(f"cover: {cover_jpg}")
        log(f"report: {md}")
        return 0
    log(f"FAIL: ad rejected, do not post. Export moved to {rejected_mp4.name}")
    log(f"report: {md}")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
