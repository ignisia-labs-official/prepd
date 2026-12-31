"""Voiceover: line-by-line TTS, silence trimming, duration and word alignment checks.

Every voice line is synthesised on its own. A line is rejected by the gate when
it is too long, too short, has a long internal gap, repeats words, or when the
speech recogniser hears different words than the script.
"""
from __future__ import annotations

import asyncio
import json
import re
import subprocess
import time
import unicodedata
import wave
from difflib import SequenceMatcher
from pathlib import Path

import numpy as np

from .config import ffmpeg

SR = 48000
SR_ASR = 16000

# Words per second (measured on trimmed lines, after the leading and trailing
# silence is removed). Calibrated in VOICE.md.
MIN_WORDS_PER_SEC = 2.00
MAX_WORDS_PER_SEC = 5.60
MAX_INTERWORD_GAP_S = 0.65     # gap between two recognised words inside a line
MAX_INTERNAL_SILENCE_S = 0.70  # silent run inside a trimmed line
MAX_LINE_RETRIES = 4

CONTRACTIONS = {
    "don't": "do not", "can't": "can not", "cannot": "can not", "won't": "will not",
    "it's": "it is", "that's": "that is", "there's": "there is", "what's": "what is",
    "you're": "you are", "we're": "we are", "they're": "they are", "i'm": "i am",
    "isn't": "is not", "aren't": "are not", "doesn't": "does not", "didn't": "did not",
    "wasn't": "was not", "weren't": "were not", "hasn't": "has not", "haven't": "have not",
    "couldn't": "could not", "shouldn't": "should not", "wouldn't": "would not",
    "let's": "let us", "i've": "i have", "you've": "you have", "we've": "we have",
    "i'll": "i will", "you'll": "you will", "it'll": "it will", "we'll": "we will",
}

SPELLING_FIXES = {
    "millilitres": "milliliters", "millilitre": "milliliter", "litres": "liters",
    "litre": "liter", "grams": "grams", "grammes": "grams", "gramme": "gram",
    "kilogrammes": "kilograms", "kilogramme": "kilogram", "centre": "center",
    "colour": "color", "flavour": "flavor", "tablespoons": "tablespoons",
    "tablespoonfuls": "tablespoons", "teaspoonfuls": "teaspoons",
}

UNITS = {
    "zero": 0, "oh": 0, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5,
    "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10, "eleven": 11,
    "twelve": 12, "thirteen": 13, "fourteen": 14, "fifteen": 15, "sixteen": 16,
    "seventeen": 17, "eighteen": 18, "nineteen": 19,
}
TENS = {"twenty": 20, "thirty": 30, "forty": 40, "fifty": 50, "sixty": 60,
        "seventy": 70, "eighty": 80, "ninety": 90}
SCALES = {"hundred": 100, "thousand": 1000, "million": 1000000}
NUMBER_WORDS = set(UNITS) | set(TENS) | set(SCALES)


class VoiceError(RuntimeError):
    pass


# --------------------------------------------------------------------------
# Text normalisation and word alignment
# --------------------------------------------------------------------------

def _number_run_to_int(tokens):
    """Convert a run of number words (e.g. one hundred eighty five) to an int."""
    total = 0
    current = 0
    ok = False
    for tok in tokens:
        if tok in UNITS:
            current += UNITS[tok]
            ok = True
        elif tok in TENS:
            current += TENS[tok]
            ok = True
        elif tok == "and":
            continue
        elif tok in SCALES:
            if current == 0:
                current = 1
            if tok == "hundred":
                current *= 100
            else:
                total += current * SCALES[tok]
                current = 0
            ok = True
        else:
            return None
    if not ok:
        return None
    return total + current


def normalize_tokens(text: str, canon: dict | None = None) -> list[str]:
    """Turn text into comparable spoken-word tokens.

    Handles curly quotes, contractions, number words (one hundred eighty five
    becomes 185 so script and ASR agree), and pronunciation respellings.
    """
    t = unicodedata.normalize("NFKD", str(text)).encode("ascii", "ignore").decode("ascii")
    t = t.lower().replace("’", "'").replace("‘", "'")
    t = re.sub(r"[-–—/]", " ", t)
    raw = re.findall(r"[a-z0-9']+", t)
    expanded: list[str] = []
    for tok in raw:
        tok = tok.strip("'")
        if not tok:
            continue
        if tok in CONTRACTIONS:
            expanded.extend(CONTRACTIONS[tok].split())
        else:
            expanded.extend(tok.split())
    tokens: list[str] = []
    i = 0
    while i < len(expanded):
        tok = expanded[i]
        if tok in NUMBER_WORDS:
            j = i
            run = []
            while j < len(expanded) and (expanded[j] in NUMBER_WORDS or expanded[j] == "and"):
                # "and" only belongs to a number when followed by a number word
                if expanded[j] == "and":
                    if j + 1 < len(expanded) and expanded[j + 1] in NUMBER_WORDS and run:
                        run.append(expanded[j])
                        j += 1
                        continue
                    break
                run.append(expanded[j])
                j += 1
            while run and run[-1] == "and":
                run.pop()
            val = _number_run_to_int(run) if run else None
            if val is not None:
                tokens.append(str(val))
                i = j
                continue
        tokens.append(tok)
        i += 1
    out = []
    for tok in tokens:
        tok = SPELLING_FIXES.get(tok, tok)
        if canon:
            tok = canon.get(tok, tok)
        out.append(tok)
    return out


def make_canon(pronounce: dict | None) -> dict:
    """Map respelled TTS output back to the script spelling for comparison."""
    canon = {}
    for src, dst in (pronounce or {}).items():
        for tok in normalize_tokens(dst, None):
            canon[tok] = normalize_tokens(src, None)[0]
    return canon


def align_tokens(script: list[str], heard: list[str]) -> dict:
    sm = SequenceMatcher(a=script, b=heard, autojunk=False)
    errors = []
    matched = 0
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag == "equal":
            matched += i2 - i1
            continue
        if tag == "delete":
            errors.append({"op": "dropped", "script": " ".join(script[i1:i2]), "heard": ""})
        elif tag == "insert":
            errors.append({"op": "extra", "script": "", "heard": " ".join(heard[j1:j2])})
        else:
            errors.append({"op": "mangled", "script": " ".join(script[i1:i2]), "heard": " ".join(heard[j1:j2])})
    return {
        "script_tokens": script,
        "heard_tokens": heard,
        "matched": matched,
        "errors": errors,
        "cer_token": round(1 - matched / max(1, len(script)), 4),
        "exact": not errors,
    }


def find_repeats(tokens: list[str]) -> list[str]:
    """Return repeated tokens or repeated 2-3 word phrases (TTS stutters)."""
    repeats = []
    for i in range(1, len(tokens)):
        if tokens[i] == tokens[i - 1]:
            repeats.append(f"{tokens[i]} {tokens[i]}")
    for n in (2, 3):
        for i in range(0, len(tokens) - 2 * n + 1):
            a = tokens[i:i + n]
            b = tokens[i + n:i + 2 * n]
            if a == b:
                repeats.append(" ".join(a * 2))
    return sorted(set(repeats))


# --------------------------------------------------------------------------
# Audio helpers
# --------------------------------------------------------------------------

def _run(cmd: list[str], timeout: int = 120) -> bytes:
    p = subprocess.run(cmd, capture_output=True, timeout=timeout)
    if p.returncode != 0:
        raise VoiceError(f"command failed ({p.returncode}): {' '.join(cmd[:4])}...: {p.stderr.decode('utf-8', 'ignore')[-400:]}")
    return p.stdout


def decode_f32(path: Path, sr: int, channels: int) -> np.ndarray:
    raw = _run([ffmpeg(), "-v", "error", "-i", str(path), "-f", "f32le", "-ac", str(channels), "-ar", str(sr), "pipe:1"])
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, channels)


def write_wav(path: Path, data: np.ndarray, sr: int) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    pcm = np.clip(data, -1.0, 1.0)
    pcm = (pcm * 32767.0).astype("<i2")
    ch = 1 if pcm.ndim == 1 else pcm.shape[1]
    with wave.open(str(path), "wb") as w:
        w.setnchannels(ch)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(pcm.tobytes())


def rms_db(x: np.ndarray) -> float:
    if len(x) == 0:
        return -120.0
    r = float(np.sqrt(np.mean(np.square(x.astype(np.float64)))))
    return 20.0 * np.log10(max(r, 1e-9))


def trim_silence(x: np.ndarray, sr: int = SR, thresh_db: float = -42.0, pad_ms: int = 45):
    """Strip leading and trailing silence. Returns (trimmed, lead_s, trail_s)."""
    mono = x if x.ndim == 1 else x.mean(axis=1)
    frame = max(1, int(sr * 0.02))
    n = len(mono) // frame
    if n == 0:
        return x, 0.0, 0.0
    frames = mono[: n * frame].reshape(n, frame)
    rms = np.sqrt(np.mean(frames.astype(np.float64) ** 2, axis=1))
    peak = float(rms.max()) if len(rms) else 0.0
    abs_floor = 10 ** (-55.0 / 20.0)
    thr = max(abs_floor, peak * 10 ** (thresh_db / 20.0))
    active = np.where(rms > thr)[0]
    if len(active) == 0:
        return x[:0], len(mono) / sr, 0.0
    pad = int(sr * pad_ms / 1000.0)
    start = max(0, active[0] * frame - pad)
    end = min(len(x), (active[-1] + 1) * frame + pad)
    return x[start:end], start / sr, (len(x) - end) / sr


def find_internal_silences(x: np.ndarray, sr: int = SR, thresh_db: float = -42.0) -> list[tuple[float, float]]:
    mono = x if x.ndim == 1 else x.mean(axis=1)
    frame = max(1, int(sr * 0.02))
    n = len(mono) // frame
    if n == 0:
        return []
    rms = np.sqrt(np.mean(mono[: n * frame].reshape(n, frame).astype(np.float64) ** 2, axis=1))
    peak = float(rms.max())
    thr = max(10 ** (-55.0 / 20.0), peak * 10 ** (thresh_db / 20.0))
    silent = rms <= thr
    runs = []
    start = None
    for i, s in enumerate(silent):
        if s and start is None:
            start = i
        elif not s and start is not None:
            dur = (i - start) * frame / sr
            if dur >= 0.25:
                runs.append((start * frame / sr, i * frame / sr))
            start = None
    if start is not None:
        dur = (n - start) * frame / sr
        if dur >= 0.25:
            runs.append((start * frame / sr, n * frame / sr))
    return runs


# --------------------------------------------------------------------------
# ASR (faster-whisper, local, free)
# --------------------------------------------------------------------------

_WHISPER = None


def _whisper():
    global _WHISPER
    if _WHISPER is None:
        from faster_whisper import WhisperModel
        model_name = __import__("os").environ.get("ADS_WHISPER_MODEL", "base.en")
        _WHISPER = WhisperModel(model_name, device="cpu", compute_type="int8")
    return _WHISPER


def transcribe(words_path_16k: Path, sr: int = SR_ASR) -> dict:
    """Run local speech recognition and return words with timestamps."""
    with wave.open(str(words_path_16k), "rb") as w:
        assert w.getframerate() == sr and w.getnchannels() == 1 and w.getsampwidth() == 2
        pcm = np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").astype(np.float32) / 32768.0
    segments, _info = _whisper().transcribe(
        pcm, language="en", beam_size=5, word_timestamps=True,
        vad_filter=False, condition_on_previous_text=False,
    )
    words = []
    text_parts = []
    for seg in segments:
        text_parts.append(seg.text.strip())
        for w in seg.words or []:
            words.append({
                "word": w.word.strip(),
                "start": round(float(w.start), 3),
                "end": round(float(w.end), 3),
                "prob": round(float(w.probability), 3),
            })
    return {"text": " ".join(text_parts).strip(), "words": words}


# --------------------------------------------------------------------------
# TTS (edge-tts, free, no API key)
# --------------------------------------------------------------------------

async def _edge_save(text: str, voice: str, out: Path, rate: str, pitch: str, volume: str) -> None:
    import edge_tts
    comm = edge_tts.Communicate(text, voice, rate=rate, pitch=pitch, volume=volume)
    await comm.save(str(out))


def synthesize_line(text: str, out_mp3: Path, voice: str, rate: str = "+0%", pitch: str = "+0Hz",
                    volume: str = "+0%", retries: int = MAX_LINE_RETRIES) -> None:
    """Synthesise one line. Raises VoiceError when edge-tts keeps failing."""
    out_mp3.parent.mkdir(parents=True, exist_ok=True)
    last = None
    for attempt in range(retries):
        try:
            if out_mp3.exists():
                out_mp3.unlink()
            asyncio.run(_edge_save(text, voice, out_mp3, rate, pitch, volume))
            if out_mp3.exists() and out_mp3.stat().st_size > 1200:
                data = decode_f32(out_mp3, SR, 1)
                if len(data) / SR > 0.25:
                    return
            last = f"empty audio ({out_mp3.stat().st_size if out_mp3.exists() else 0} bytes)"
        except Exception as exc:  # network errors, service hiccups
            last = f"{type(exc).__name__}: {exc}"
        time.sleep(0.6 + 0.5 * attempt)
    raise VoiceError(f"TTS failed for line {text!r} after {retries} tries: {last}")


def apply_pronunciation(text: str, pronounce: dict | None) -> str:
    if not pronounce:
        return text
    out = text
    for src in sorted(pronounce, key=len, reverse=True):
        out = re.sub(rf"(?<![A-Za-z]){re.escape(src)}(?![A-Za-z])", pronounce[src], out)
    return out


def analyze_line(script_text: str, mp3_path: Path, out_wav: Path, work_dir: Path,
                 pronounce: dict | None = None, voice: str = "", rate: str = "+0%") -> dict:
    """Trim, measure, transcribe and align one synthesized line."""
    canon = make_canon(pronounce)
    audio48 = decode_f32(mp3_path, SR, 1)
    raw_dur = len(audio48) / SR
    trimmed, lead, trail = trim_silence(audio48, SR)
    if len(trimmed) < SR * 0.25:
        raise VoiceError(f"line is silent after trimming: {script_text!r}")
    write_wav(out_wav, trimmed[:, 0], SR)
    dur = len(trimmed) / SR
    script_tokens = normalize_tokens(script_text, canon)
    n_words = len(script_tokens)
    wps = round(n_words / dur, 2) if dur > 0 else 0.0

    # 16k mono copy for the recogniser
    wav16 = work_dir / (out_wav.stem + "_16k.wav")
    raw16 = _run([ffmpeg(), "-v", "error", "-i", str(out_wav), "-f", "f32le", "-ac", "1", "-ar", str(SR_ASR), "pipe:1"])
    write_wav(wav16, np.frombuffer(raw16, dtype=np.float32), SR_ASR)
    asr = transcribe(wav16)
    heard_tokens = normalize_tokens(asr["text"], canon)
    alignment = align_tokens(script_tokens, heard_tokens)
    repeats = find_repeats(heard_tokens)

    # internal gaps between recognised words and silent runs in the audio
    word_gaps = []
    ws = asr["words"]
    for a, b in zip(ws, ws[1:]):
        word_gaps.append(round(max(0.0, b["start"] - a["end"]), 3))
    max_word_gap = max(word_gaps) if word_gaps else 0.0
    silences = find_internal_silences(trimmed, SR)
    max_silence = round(max([b - a for a, b in silences], default=0.0), 3)

    checks = []
    # Duration vs word count. Too long or too short for the word count is a falter.
    min_dur = max(0.40, n_words / MAX_WORDS_PER_SEC + 0.08)
    max_dur = n_words / MIN_WORDS_PER_SEC + 0.65
    checks.append({
        "name": "duration_for_word_count", "pass": min_dur <= dur <= max_dur,
        "detail": f"{dur:.2f}s for {n_words} words (allowed {min_dur:.2f}-{max_dur:.2f}s)",
    })
    checks.append({
        "name": "speaking_rate", "pass": MIN_WORDS_PER_SEC <= wps <= MAX_WORDS_PER_SEC,
        "detail": f"{wps:.2f} words/s (allowed {MIN_WORDS_PER_SEC}-{MAX_WORDS_PER_SEC})",
    })
    checks.append({
        "name": "word_alignment", "pass": alignment["exact"],
        "detail": ("heard: " + asr["text"]) if alignment["exact"] else json.dumps(alignment["errors"], ensure_ascii=False),
    })
    checks.append({
        "name": "no_repeats", "pass": not repeats,
        "detail": "none" if not repeats else ", ".join(repeats),
    })
    checks.append({
        "name": "no_internal_falter", "pass": max_word_gap <= MAX_INTERWORD_GAP_S and max_silence <= MAX_INTERNAL_SILENCE_S,
        "detail": f"max word gap {max_word_gap:.2f}s, max silent run {max_silence:.2f}s "
                  f"(allowed {MAX_INTERWORD_GAP_S}s / {MAX_INTERNAL_SILENCE_S}s)",
    })
    return {
        "script": script_text,
        "spoken_text": apply_pronunciation(script_text, pronounce),
        "voice": voice, "rate": rate,
        "raw_duration_s": round(raw_dur, 3),
        "lead_silence_s": round(lead, 3),
        "trail_silence_s": round(trail, 3),
        "duration_s": round(dur, 3),
        "words": n_words,
        "words_per_sec": wps,
        "rms_db": round(rms_db(trimmed), 2),
        "asr_text": asr["text"],
        "asr_words": ws,
        "alignment": alignment,
        "max_word_gap_s": max_word_gap,
        "max_internal_silence_s": max_silence,
        "internal_silences": [[round(a, 2), round(b, 2)] for a, b in silences],
        "repeats": repeats,
        "checks": checks,
        "pass": all(c["pass"] for c in checks),
        "wav": str(out_wav),
    }


def synth_and_check(script_text: str, voice: str, rate: str, pitch: str, volume: str,
                    pronounce: dict | None, work_dir: Path, tag: str) -> dict:
    """Synthesize one line and analyze it. Returns the analysis dict."""
    work_dir.mkdir(parents=True, exist_ok=True)
    mp3 = work_dir / f"{tag}.mp3"
    wav = work_dir / f"{tag}.wav"
    spoken = apply_pronunciation(script_text, pronounce)
    synthesize_line(spoken, mp3, voice, rate, pitch, volume)
    info = analyze_line(script_text, mp3, wav, work_dir, pronounce, voice, rate)
    info["mp3"] = str(mp3)
    return info


def final_mix_check(final_mp4: Path, scripts: list[str], pronounce: dict | None, work_dir: Path) -> dict:
    """Listen to the final muxed audio and align every word against the script.

    This catches a bad mux, a masked voice line or a wrong placement that the
    per-line checks cannot see.
    """
    work_dir.mkdir(parents=True, exist_ok=True)
    raw = _run([ffmpeg(), "-v", "error", "-i", str(final_mp4), "-f", "f32le", "-ac", "1", "-ar", str(SR_ASR), "pipe:1"])
    wav16 = work_dir / "final_mix_16k.wav"
    write_wav(wav16, np.frombuffer(raw, dtype=np.float32), SR_ASR)
    asr = transcribe(wav16)
    canon = make_canon(pronounce)
    script_tokens: list[str] = []
    for s in scripts:
        script_tokens.extend(normalize_tokens(s, canon))
    heard = normalize_tokens(asr["text"], canon)
    alignment = align_tokens(script_tokens, heard)
    return {
        "text": asr["text"], "words": asr["words"], "script_tokens": script_tokens,
        "heard_tokens": heard, "alignment": alignment, "repeats": find_repeats(heard),
    }


def place_lines(lines: list[dict], timeline: dict, out_wav: Path) -> dict:
    """Lay the trimmed voice lines into one 48 kHz stereo track at shot starts."""
    total = float(timeline["total_duration"])
    n_samples = int(round(total * SR))
    track = np.zeros(n_samples, dtype=np.float32)
    placement = []
    for line, shot in zip(lines, timeline["shots"]):
        start = shot["start"] + float(shot.get("voice_offset", timeline.get("voice_offset", 0.20)))
        data = decode_f32(Path(line["wav"]), SR, 1)[:, 0].copy()
        # short fades to avoid clicks
        fade = int(SR * 0.008)
        if len(data) > 2 * fade:
            data[:fade] *= np.linspace(0, 1, fade, dtype=np.float32)
            data[-fade:] *= np.linspace(1, 0, fade, dtype=np.float32)
        i0 = int(round(start * SR))
        i1 = min(n_samples, i0 + len(data))
        if i0 >= n_samples:
            raise VoiceError(f"voice line starts after the end of the video: {line['script']!r}")
        track[i0:i1] += data[: i1 - i0]
        end = start + line["duration_s"]
        placement.append({
            "shot": shot["id"], "script": line["script"],
            "start": round(start, 3), "end": round(end, 3),
            "shot_start": shot["start"], "shot_end": shot["end"],
            "fits_in_shot": end <= shot["end"] - 0.08,
            "overflow_s": round(max(0.0, end - (shot["end"] - 0.08)), 3),
        })
    stereo = np.stack([track, track], axis=1)
    write_wav(out_wav, stereo, SR)
    return {
        "track_wav": str(out_wav),
        "total_s": round(total, 3),
        "placement": placement,
        "all_fit": all(p["fits_in_shot"] for p in placement),
    }
