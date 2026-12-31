#!/usr/bin/env python3
"""Voice bakeoff: compare free edge-tts voices on the lines that broke before.

Run:  python3 tools/ads-pipeline/voice_bakeoff.py [--runs 2] [--out FILE]

Each candidate speaks the same tricky lines (brand name, numbers, plurals,
food words). Every line is trimmed, transcribed locally with faster-whisper and
scored. The voice with the fewest failed lines wins. Results go to VOICE.md.
"""
from __future__ import annotations

import argparse
import json
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pipeline import voice as V  # noqa: E402

TRICKY_LINES = [
    "Prepd plans your week for free.",
    "Two jars of cumin in your pantry.",
    "One whole bag, not 185 grams.",
    "One bottle of oil, not 15 milliliters.",
    "Add three tomatoes, two onions, and a pinch of salt.",
    "The recipe needs one teaspoon of cumin.",
    "No third jar of cumin on the list.",
    "Plan your week free. Comment PLAN.",
]

CANDIDATES = [
    ("en-US-AndrewNeural", "current voice that faltered"),
    ("en-US-BrianNeural", "alternative"),
    ("en-US-ChristopherNeural", "alternative"),
    ("en-US-EricNeural", "alternative"),
    ("en-US-GuyNeural", "alternative"),
    ("en-US-RogerNeural", "alternative"),
    ("en-GB-RyanNeural", "alternative (UK)"),
    ("en-US-AvaNeural", "alternative (female)"),
    ("en-US-EmmaNeural", "alternative (female)"),
]

PRONOUNCE = {"Prepd": "Prepped"}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--runs", type=int, default=2)
    ap.add_argument("--out", default=str(Path(__file__).resolve().parent / "VOICE_BAKEOFF.md"))
    ap.add_argument("--voices", default="")
    ap.add_argument("--lines", default="")
    args = ap.parse_args()

    cands = CANDIDATES
    if args.voices:
        wanted = set(args.voices.split(","))
        cands = [c for c in CANDIDATES if c[0] in wanted]
    lines = TRICKY_LINES
    if args.lines:
        lines = [l for l in TRICKY_LINES if any(k in l for k in args.lines.split(","))]

    results = []
    with tempfile.TemporaryDirectory() as td:
        work = Path(td)
        for voice_name, note in cands:
            runs = []
            for run in range(args.runs):
                line_results = []
                for li, text in enumerate(lines):
                    tag = f"{voice_name}_{run}_{li}"
                    try:
                        info = V.synth_and_check(text, voice_name, "+0%", "+0Hz", "+0%", PRONOUNCE, work, tag)
                        line_results.append({
                            "line": text, "pass": info["pass"], "duration_s": info["duration_s"],
                            "words_per_sec": info["words_per_sec"], "asr_text": info["asr_text"],
                            "max_word_gap_s": info["max_word_gap_s"], "repeats": info["repeats"],
                            "failed_checks": [c["name"] + ": " + c["detail"] for c in info["checks"] if not c["pass"]],
                        })
                    except Exception as exc:
                        line_results.append({"line": text, "pass": False, "duration_s": 0.0,
                                             "words_per_sec": 0.0, "asr_text": "", "max_word_gap_s": 0.0,
                                             "repeats": [], "failed_checks": [f"error: {type(exc).__name__}: {exc}"]})
                runs.append(line_results)
            flat = [lr for r in runs for lr in r]
            failed = [lr for lr in flat if not lr["pass"]]
            results.append({
                "voice": voice_name, "note": note, "runs": args.runs,
                "lines_total": len(flat), "lines_failed": len(failed),
                "pass_rate": round(1 - len(failed) / max(1, len(flat)), 3),
                "mean_wps": round(sum(lr["words_per_sec"] for lr in flat if lr["words_per_sec"]) / max(1, len([lr for lr in flat if lr["words_per_sec"]])), 2),
                "failures": failed[:7],
            })
            print(f"{voice_name:24s} failed {len(failed)}/{len(flat)}  mean {results[-1]['mean_wps']} w/s", flush=True)

    results.sort(key=lambda r: (r["lines_failed"], -r["pass_rate"], r["voice"]))
    best = results[0]
    md = ["# Voice bakeoff (edge-tts, free, no API key)", ""]
    md.append(f"Date: 2026-12-31. Model: `input/output` not used. Lines: {len(lines)} per run, {args.runs} run(s) per voice.")
    md.append("Scoring: each trimmed line is transcribed locally with faster-whisper `base.en` (word timestamps) and must pass duration-for-word-count, speaking rate, exact word alignment, no repeats and no internal gap.")
    md.append(f"Pronunciation fix applied during the test: " + ", ".join(f"`{k}` -> `{v}`" for k, v in PRONOUNCE.items()) + ".")
    md.append("")
    md.append("| Voice | Failed lines | Pass rate | Mean words/s | Note |")
    md.append("|---|---|---|---|---|")
    for r in results:
        md.append(f"| `{r['voice']}` | {r['lines_failed']}/{r['lines_total']} | {r['pass_rate']*100:.1f}% | {r['mean_wps']} | {r['note']} |")
    md.append("")
    md.append(f"**Winner: `{best['voice']}`** ({best['lines_failed']} failed lines).")
    md.append("")
    md.append("## Failures by voice")
    for r in results:
        md.append(f"### `{r['voice']}`")
        if not r["failures"]:
            md.append("No failures.")
        for f in r["failures"]:
            md.append(f"- FAIL: {f['line']} -> heard {f['asr_text']!r}; " + "; ".join(f["failed_checks"]))
        md.append("")
    Path(args.out).write_text("\n".join(md) + "\n", encoding="utf-8")
    Path(args.out).with_suffix(".json").write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding="utf-8")
    print("winner:", best["voice"], "->", args.out)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
