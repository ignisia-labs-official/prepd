"""QA report (Markdown + JSON) and contact sheet."""
from __future__ import annotations

import json
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from .config import FONT_BODY, FPS, HEIGHT, INK, MILK, SHEET_TILE_DIFF_MAX, WIDTH, ffmpeg
from . import render as R

TILE_W, TILE_H = 270, 480
LABEL_H = 30
COLS = 4


def contact_sheet_samples(tl: dict) -> list[dict]:
    """Two frames per shot (25% and 75%), one midpoint frame for the end card."""
    samples = []
    for s in tl["shots"]:
        if s.get("end_card"):
            frames = [s["start_frame"] + s["frames"] // 2]
        else:
            frames = [s["start_frame"] + s["frames"] // 4,
                      s["start_frame"] + (3 * s["frames"]) // 4]
        for fr in frames:
            samples.append({"shot": s["id"], "frame": int(fr), "t": round(fr / FPS, 3)})
    return samples


def _label_for(smp: dict) -> str:
    return f"{smp['t']:.2f}s f{smp['frame']} {smp['shot']}"


def _label_font():
    try:
        return ImageFont.truetype(str(FONT_BODY), 16)
    except Exception:
        return ImageFont.load_default()


def _decode_selected_frames(mp4: Path, frames: list[int], w: int = TILE_W, h: int = TILE_H):
    """Decode exact frame numbers from the MP4 in one pass, in the given order."""
    sel = "+".join(f"eq(n\\,{int(f)})" for f in frames)
    cmd = [ffmpeg(), "-v", "error", "-i", str(mp4),
           "-vf", f"select='{sel}',scale={w}:{h}:flags=lanczos",
           "-fps_mode", "passthrough", "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"]
    p = subprocess.run(cmd, capture_output=True, timeout=300)
    arr = np.frombuffer(p.stdout, dtype=np.uint8)
    n = len(arr) // (w * h * 3)
    arr = arr[: n * w * h * 3].reshape(n, h, w, 3)
    return arr, p.stderr.decode("utf-8", "ignore").strip()


def build_contact_sheet(mp4: Path, tl: dict, out_jpg: Path, work_dir: Path) -> dict:
    """Build the contact sheet from decoded MP4 frames; labels come from frame numbers.

    Returns info for the sheet gate: the samples, how many frames were decoded,
    and where the decoded tile PNGs are kept for the match check.
    """
    samples = contact_sheet_samples(tl)
    tmp = Path(work_dir) / "contact_frames"
    tmp.mkdir(parents=True, exist_ok=True)
    for old in tmp.glob("frame_*.png"):
        old.unlink()
    info = {"samples": samples, "decoded": 0, "tiles_dir": str(tmp), "error": None,
            "labels": [_label_for(s) for s in samples]}
    arr, err = _decode_selected_frames(mp4, [s["frame"] for s in samples])
    info["decoded"] = int(len(arr))
    if err:
        info["error"] = err[:300]
    elif len(arr) != len(samples):
        info["error"] = f"decoded {len(arr)} of {len(samples)} frames"
    rows = (len(samples) + COLS - 1) // COLS
    sheet = Image.new("RGB", (COLS * TILE_W, rows * (TILE_H + LABEL_H)), INK)
    d = ImageDraw.Draw(sheet)
    font = _label_font()
    for i, smp in enumerate(samples):
        if i >= len(arr):
            break
        tile = Image.fromarray(arr[i], "RGB")
        tile.save(tmp / f"frame_{i:02d}.png")
        col, row = i % COLS, i // COLS
        x, y = col * TILE_W, row * (TILE_H + LABEL_H)
        sheet.paste(tile, (x, y))
        d.rectangle([x, y + TILE_H, x + TILE_W, y + TILE_H + LABEL_H], fill=INK)
        d.text((x + 8, y + TILE_H + 5), _label_for(smp), font=font, fill=MILK)
    out_jpg.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_jpg, quality=90, optimize=True, subsampling=0)
    return info


def verify_contact_sheet(sheet_jpg: Path, sheet_info: dict) -> dict:
    """Re-open the saved sheet and check every tile against its decoded source frame."""
    samples = sheet_info.get("samples", [])
    tmp = Path(sheet_info.get("tiles_dir") or "")
    res = {"ok": False, "tiles_compared": 0, "max_tile_diff": None, "tiles": [], "bad": []}
    if not sheet_jpg.exists():
        res["bad"] = ["sheet missing"]
        return res
    sheet = np.asarray(Image.open(sheet_jpg).convert("RGB"), dtype=np.float32)
    worst = 0.0
    for i, smp in enumerate(samples):
        col, row = i % COLS, i // COLS
        png = tmp / f"frame_{i:02d}.png"
        if not png.exists():
            res["bad"].append(f"tile {i}: no decoded frame")
            continue
        x, y = col * TILE_W, row * (TILE_H + LABEL_H)
        tile = sheet[y:y + TILE_H, x:x + TILE_W]
        src = np.asarray(Image.open(png).convert("RGB"), dtype=np.float32)
        if tile.shape != src.shape:
            res["bad"].append(f"tile {i}: shape {tile.shape} vs frame {src.shape}")
            continue
        diff = float(np.abs(tile - src).mean())
        res["tiles_compared"] += 1
        res["tiles"].append({"tile": i, "shot": smp["shot"], "frame": smp["frame"], "t": smp["t"],
                             "label": _label_for(smp), "tile_vs_frame_diff": round(diff, 2),
                             "tile_mean": round(float(tile.mean()), 1), "frame_mean": round(float(src.mean()), 1)})
        worst = max(worst, diff)
        if diff > SHEET_TILE_DIFF_MAX:
            res["bad"].append(f"tile {i} ({_label_for(smp)}): diff {diff:.2f} > {SHEET_TILE_DIFF_MAX}")
    res["max_tile_diff"] = round(worst, 2)
    res["ok"] = (not res["bad"]) and res["tiles_compared"] == len(samples) and len(samples) > 0
    return res


def _fmt_detail(detail) -> str:
    if isinstance(detail, str):
        s = detail.replace("\n", " ").replace("|", "\\|")
        return s if len(s) <= 240 else s[:237] + "..."
    s = json.dumps(detail, ensure_ascii=False).replace("|", "\\|")
    return s if len(s) <= 240 else s[:237] + "..."


def write_report(out_dir: Path, tl: dict, gates: list[dict], meta: dict) -> tuple[Path, Path]:
    passed = all(g["pass"] for g in gates)
    ad_id = tl["id"]
    md_path = out_dir / f"{ad_id}_qa_report.md"
    json_path = out_dir / f"{ad_id}_qa_report.json"
    lines = []
    lines.append(f"# QA report: {tl.get('title', ad_id)}")
    lines.append("")
    lines.append(f"- Ad id: `{ad_id}`")
    lines.append(f"- Timeline: `{tl['_path']}`")
    lines.append(f"- Built: {meta.get('built_at')}")
    lines.append(f"- Format: {WIDTH}x{HEIGHT}, {FPS} fps, {tl['total_frames']} frames, {tl['total_duration']:.3f} s")
    lines.append(f"- Voice: `{meta.get('voice', {}).get('voice')}` rate `{meta.get('voice', {}).get('rate')}` (edge-tts, free)")
    lines.append(f"- Music: {meta.get('music_source')}")
    lines.append(f"- **VERDICT: {'PASS, safe to post' if passed else 'FAIL, DO NOT POST'}**")
    lines.append("")
    lines.append("Hard rule: an ad with any failed gate is never posted. A failed render is renamed `.REJECTED.mp4` and has no cover.")
    lines.append("")
    lines.append("## Gates")
    lines.append("")
    lines.append("| Gate | Result | Summary |")
    lines.append("|---|---|---|")
    for g in gates:
        lines.append(f"| {g['name']} | {'PASS' if g['pass'] else 'FAIL'} | {_fmt_detail(g['summary'])} |")
    lines.append("")
    if not passed:
        lines.append("## Failures")
        lines.append("")
        for g in gates:
            if not g["pass"]:
                lines.append(f"### {g['name']}")
                for f in g["failures"]:
                    lines.append(f"- FAIL: {_fmt_detail(f)}")
                lines.append("")
    lines.append("## Files")
    lines.append("")
    lines.append(f"- Final video: `{meta.get('final_name')}` ({meta.get('final_size_mb')} MB)")
    if passed:
        lines.append(f"- Cover: `{meta.get('cover_name')}`")
    else:
        lines.append("- Cover: not exported (gate failure)")
    lines.append(f"- Contact sheet: `{ad_id}_contact_sheet.jpg`")
    lines.append(f"- Timeline: `{Path(tl['_path']).name}`")
    lines.append(f"- Checklist: `{Path(meta.get('accuracy', {}).get('path', '')).name}`")
    lines.append("")
    cs = out_dir / f"{ad_id}_contact_sheet.jpg"
    if cs.exists():
        lines.append(f"![Contact sheet]({cs.name})")
        lines.append("")
    lines.append("## Gate details")
    lines.append("")
    for g in gates:
        lines.append(f"### {g['name']} ({'PASS' if g['pass'] else 'FAIL'})")
        lines.append("")
        lines.append("| Check | Result | Detail |")
        lines.append("|---|---|---|")
        for c in g["checks"]:
            lines.append(f"| {c['name']} | {'PASS' if c['pass'] else 'FAIL'} | {_fmt_detail(c['detail'])} |")
        lines.append("")

    # Voice table
    vg = next((g for g in gates if g["id"] == "voice"), None)
    if vg:
        lines.append("## Voice lines (measured)")
        lines.append("")
        lines.append("| Shot | Script | Trimmed s | Words/s | Lead/Trail silence s | ASR heard | Pass |")
        lines.append("|---|---|---|---|---|---|---|")
        for l in vg["details"].get("lines", []):
            lines.append(f"| {l['shot']} | {l['script']} | {l['duration_s']:.2f} | {l['words_per_sec']} | "
                         f"{l['lead_silence_s']:.2f}/{l['trail_silence_s']:.2f} | {_fmt_detail(l['asr_text'])} | {'PASS' if l['pass'] else 'FAIL'} |")
        lines.append("")
        lines.append("Placement: " + "; ".join(
            f"{p['shot']} {p['start']:.2f}-{p['end']:.2f}s in {p['shot_start']:.2f}-{p['shot_end']:.2f}s" for p in vg["details"].get("placement", [])))
        lines.append("")

    # Captions table
    tg = next((g for g in gates if g["id"] == "text"), None)
    if tg:
        lines.append("## Captions (real font metrics)")
        lines.append("")
        band = tg["details"].get("caption_band", {})
        lines.append(f"- Layout: app card {band.get('media_card')}; caption band {dict((k, band.get(k)) for k in ('top', 'bottom'))}; max {band.get('max_lines')} lines")
        lines.append("")
        lines.append("| Shot | Caption | Words | Lines | Ink box (px) | Pill box (px) | App elements under caption |")
        lines.append("|---|---|---|---|---|---|---|")
        for c in tg["details"].get("captions", []):
            ov = c.get("overlap_text") or []
            oc = c.get("overlap_controls") or []
            under = "none" if not ov and not oc else f"{len(ov)} text, {len(oc)} controls"
            lines.append(f"| {c['shot']} | {c['text']} | {c['words']} | {' / '.join(c['lines'])} | {c['ink_box']} | {c['pill_box']} | {under} |")
        lines.append("")

    # Frame motion table
    mg = next((g for g in gates if g["id"] == "motion"), None)
    if mg:
        lines.append("## Frame motion scan")
        lines.append("")
        d = mg["details"]
        lines.append(f"- Frames analysed: {d.get('frames_analysed')} at {d.get('analysis_size')}")
        lines.append(f"- Black frames: {d.get('black_frames')}, blank frames: {d.get('blank_frames')}")
        lines.append(f"- Duplicate frames: {d.get('duplicate_seconds')} s total, longest run {d.get('longest_duplicate_run_s')} s")
        lines.append(f"- Single-frame glitches: {len(d.get('spike_frames', []))}")
        lines.append(f"- Longest static hold: {d.get('longest_static_hold_s')} s")
        lines.append("")
        lines.append("| Shot | Motion | Median diff | Max diff | First-last diff |")
        lines.append("|---|---|---|---|---|")
        for s in d.get("per_shot", []):
            lines.append(f"| {s['shot']} | {s['motion']} | {s['median_diff']} | {s['max_diff']} | {s['first_last_diff']} |")
        lines.append("")
        lines.append("Cuts: " + ", ".join(f"{c['t']:.2f}s (diff {c['diff']})" for c in d.get("cut_report", [])))
        lines.append("")

    # Contact sheet
    sg = next((g for g in gates if g["id"] == "sheet"), None)
    if sg:
        lines.append("## Contact sheet (built from decoded frames)")
        lines.append("")
        lines.append(f"- Worst tile-vs-frame diff: {sg['details'].get('max_tile_diff')} (max {sg['details'].get('threshold')})")
        lines.append("- Every tile is decoded from the MP4 at its exact frame number; the label is that frame's timestamp.")
        lines.append("")
        lines.append("| Tile | Shot | Frame | Time | Label | Tile vs frame diff | Tile mean luma | Frame mean luma |")
        lines.append("|---|---|---|---|---|---|---|---|")
        for t in sg["details"].get("samples", []):
            lines.append(f"| {t['tile']} | {t['shot']} | {t['frame']} | {t['t']:.2f}s | {t['label']} | {t['tile_vs_frame_diff']} | {t['tile_mean']} | {t['frame_mean']} |")
        lines.append("")

    # Audio
    ag = next((g for g in gates if g["id"] == "audio"), None)
    if ag:
        f = ag["details"]["final"]
        m = ag["details"]["mix"]
        lines.append("## Audio measurements (final MP4)")
        lines.append("")
        lines.append(f"- Integrated loudness: {f['integrated_lufs']} LUFS (target {meta.get('target_lufs')} LUFS)")
        lines.append(f"- True peak: {f['true_peak_dbfs']} dBFS (max -1.0 dBFS)")
        lines.append(f"- Loudness range: {f['lra_lu']} LU")
        lines.append(f"- Clipped samples: {f['clipped_samples']}; max sample {f['max_sample']} ({f['max_sample_dbfs']} dBFS)")
        lines.append(f"- Music ducking: {m.get('duck_depth_db')} dB drop under voice; ducked music is {m.get('music_below_voice_db')} dB below voice RMS")
        lines.append(f"- Music source: {m.get('music_source')}")
        lines.append("")

    # Accuracy
    cg = next((g for g in gates if g["id"] == "accuracy"), None)
    if cg:
        lines.append("## Claim checklist")
        lines.append("")
        lines.append(f"- Checklist: `{cg['details'].get('path')}`")
        lines.append(f"- Guest session ids on app captures: {', '.join(cg['details'].get('sessions', [])) or 'none'}")
        lines.append("")
        lines.append("| Shot | Type | Text | Source |")
        lines.append("|---|---|---|---|")
        for r in cg["details"].get("rows", []):
            lines.append(f"| {r['shot']} | {r['type']} | {r['text']} | {r['source']} |")
        lines.append("")

    md_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    json_path.write_text(json.dumps({
        "ad_id": ad_id, "pass": passed, "verdict": "PASS" if passed else "FAIL",
        "built_at": meta.get("built_at"), "timeline": tl["_path"], "format": {
            "width": WIDTH, "height": HEIGHT, "fps": FPS, "frames": tl["total_frames"], "duration_s": tl["total_duration"]},
        "gates": gates, "files": {k: v for k, v in meta.items() if k.endswith("_name")},
        "voice": meta.get("voice"), "music_source": meta.get("music_source"),
    }, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return md_path, json_path
