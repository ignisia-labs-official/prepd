"""QA report (Markdown + JSON) and contact sheet."""
from __future__ import annotations

import json
import subprocess
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

from .config import FONT_BODY, FPS, HEIGHT, INK, MILK, WIDTH, ffmpeg
from . import render as R

TILE_W, TILE_H = 270, 480
LABEL_H = 30
COLS = 4


def _extract(mp4: Path, t: float, out_png: Path) -> bool:
    cmd = [ffmpeg(), "-y", "-v", "error", "-ss", f"{max(0.0, t):.4f}", "-i", str(mp4),
           "-frames:v", "1", "-vf", f"scale={TILE_W}:{TILE_H}:flags=lanczos", str(out_png)]
    p = subprocess.run(cmd, capture_output=True, timeout=120)
    return p.returncode == 0 and out_png.exists()


def build_contact_sheet(mp4: Path, tl: dict, out_jpg: Path, work_dir: Path) -> list[dict]:
    """Sample 2 frames per shot (25% and 75% of each shot) plus the end card midpoint."""
    samples = []
    for s in tl["shots"]:
        fracs = [0.5] if s.get("end_card") else [0.25, 0.75]
        for fr in fracs:
            samples.append({"shot": s["id"], "t": round(s["start"] + s["duration"] * fr, 3)})
    # add evenly spaced frames in case a shot has an issue in the middle
    tmp = Path(work_dir) / "contact_frames"
    tmp.mkdir(parents=True, exist_ok=True)
    tiles = []
    for i, smp in enumerate(samples):
        png = tmp / f"frame_{i:02d}.png"
        if _extract(mp4, smp["t"], png):
            tiles.append((png, f"{smp['t']:.2f}s {smp['shot']}"))
        smp["file"] = png.name
    if not tiles:
        return samples
    rows = (len(tiles) + COLS - 1) // COLS
    sheet = Image.new("RGB", (COLS * TILE_W, rows * (TILE_H + LABEL_H)), INK)
    d = ImageDraw.Draw(sheet)
    try:
        font = ImageFont.truetype(str(FONT_BODY), 17)
    except Exception:
        font = ImageFont.load_default()
    for i, (png, label) in enumerate(tiles):
        col, row = i % COLS, i // COLS
        x, y = col * TILE_W, row * (TILE_H + LABEL_H)
        try:
            img = Image.open(png).convert("RGB").resize((TILE_W, TILE_H), Image.LANCZOS)
            sheet.paste(img, (x, y))
        except Exception:
            pass
        d.rectangle([x, y + TILE_H, x + TILE_W, y + TILE_H + LABEL_H], fill="#211012")
        d.text((x + 8, y + TILE_H + 5), label, font=font, fill=MILK)
    out_jpg.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_jpg, quality=86, optimize=True)
    return samples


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
        lines.append("| Shot | Caption | Words | Lines | Ink box (px) | Pill box (px) | Fits |")
        lines.append("|---|---|---|---|---|---|---|")
        for c in tg["details"].get("captions", []):
            lines.append(f"| {c['shot']} | {c['text']} | {c['words']} | {' / '.join(c['lines'])} | {c['ink_box']} | {c['pill_box']} | yes |")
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
