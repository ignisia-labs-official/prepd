"""Music bed, ducking, mix and loudness normalisation.

The music bed is generated from code (no licence, no download). Any track the
timeline names is used instead. The music is ducked under the voice, the mix is
normalised to about -14 LUFS with a true peak of -1 dBFS or lower.
"""
from __future__ import annotations

import json
import re
import subprocess
from pathlib import Path

import numpy as np

from .config import MAX_TRUE_PEAK_DB, TARGET_LUFS, ffmpeg
from . import voice as V

SR = 48000


def _run(cmd: list[str], timeout: int = 180) -> subprocess.CompletedProcess:
    p = subprocess.run(cmd, capture_output=True, timeout=timeout)
    if p.returncode != 0:
        raise RuntimeError(f"ffmpeg failed ({p.returncode}): {p.stderr.decode('utf-8', 'ignore')[-500:]}")
    return p


def _note(midi: float, dur: float, amp: float, harmonics=(1.0, 0.35, 0.15), attack=0.012, decay=0.25) -> np.ndarray:
    t = np.arange(int(SR * dur)) / SR
    freq = 440.0 * 2 ** ((midi - 69) / 12)
    wave = np.zeros_like(t)
    for k, h in enumerate(harmonics, start=1):
        wave += h * np.sin(2 * np.pi * freq * k * t)
    env = np.minimum(1.0, t / max(attack, 1e-4)) * np.exp(-t / decay)
    # release at the end so notes never click
    rel = int(SR * 0.02)
    if len(env) > rel:
        env[-rel:] *= np.linspace(1, 0, rel)
    return (amp * wave * env).astype(np.float32)


def _pad(midi: float, dur: float, amp: float) -> np.ndarray:
    t = np.arange(int(SR * dur)) / SR
    freq = 440.0 * 2 ** ((midi - 69) / 12)
    wave = np.zeros_like(t)
    for k, h in enumerate((1.0, 0.25, 0.08, 0.04), start=1):
        wave += h * np.sin(2 * np.pi * freq * k * t + 0.15 * k)
    attack = np.minimum(1.0, t / 0.35)
    release = np.minimum(1.0, (dur - t) / 0.35)
    trem = 1.0 + 0.08 * np.sin(2 * np.pi * 0.5 * t)
    return (amp * wave * attack * release * trem).astype(np.float32)


def generate_music(total_s: float, bpm: float = 96.0, seed: int = 7, fade_in: float = 0.25,
                   fade_out: float = 0.9) -> np.ndarray:
    """Warm, simple, royalty-free background bed. Returns stereo float32."""
    rng = np.random.default_rng(seed)
    n = int(round(total_s * SR))
    left = np.zeros(n, dtype=np.float32)
    right = np.zeros(n, dtype=np.float32)

    beat = 60.0 / bpm
    bar = 4 * beat
    # C major: C - Am - F - G, one chord per bar, open voicings.
    chords = [[48, 55, 60, 64, 67], [45, 52, 57, 60, 64], [41, 48, 53, 57, 60], [43, 50, 55, 59, 62]]
    roots = [36, 33, 29, 31]

    def add(buf, start_s, clip, pan=0.0, gain=1.0):
        i0 = int(round(start_s * SR))
        if i0 >= n or i0 < 0:
            return
        i1 = min(n, i0 + len(clip))
        seg = clip[: i1 - i0] * gain
        # equal-power pan
        angle = (pan + 1) * np.pi / 4
        buf[0][i0:i1] += seg * np.cos(angle)
        buf[1][i0:i1] += seg * np.sin(angle)

    buf = [left, right]
    bars = int(np.ceil(total_s / bar)) + 1
    for b in range(bars):
        t0 = b * bar
        chord = chords[b % 4]
        root = roots[b % 4]
        # pad
        for k, m in enumerate(chord):
            add(buf, t0, _pad(m, bar * 0.98, 0.038), pan=(-0.35 + 0.18 * k))
        # bass
        for beat_i, off in ((0, 0.0), (1, 1.5), (2, 2.0), (3, 3.5)):
            add(buf, t0 + off * beat, _note(root + (12 if beat_i == 2 else 0), beat * 0.9, 0.16,
                                           harmonics=(1.0, 0.2), attack=0.01, decay=0.22))
        # plucked arpeggio, 8ths, gentle
        pattern = [0, 2, 1, 3, 2, 4, 3, 1]
        for e in range(8):
            m = chord[pattern[e] % len(chord)] + 12
            vel = 0.055 * (1.0 if e % 2 == 0 else 0.72)
            add(buf, t0 + e * beat * 0.5, _note(m, beat * 0.48, vel, harmonics=(1.0, 0.5, 0.12), decay=0.12),
                pan=0.25 * np.sin(e * 1.3))
        # kick on 1 and 3, soft
        for off in (0.0, 2.0):
            add(buf, t0 + off * beat, _note(31, 0.22, 0.20, harmonics=(1.0, 0.05), attack=0.003, decay=0.09))
        # rim / shaker on 2 and 4 and off-beats
        for beat_i in range(4):
            for sub in (0.0, 0.5):
                ts = t0 + (beat_i + sub) * beat
                if ts > total_s - 0.2:
                    continue
                length = 0.035 if sub == 0.5 else 0.06
                noise = rng.standard_normal(int(SR * length)).astype(np.float32)
                env = np.exp(-np.arange(len(noise)) / (SR * length * 0.35)).astype(np.float32)
                # cheap high-pass
                noise = np.diff(noise, prepend=0.0).astype(np.float32)
                clip = noise * env
                amp = 0.028 if sub == 0.5 else (0.05 if beat_i in (1, 3) else 0.012)
                add(buf, ts, clip, pan=0.18 if beat_i in (1, 3) else -0.15, gain=amp)

    # light stereo glue and fades
    mix = np.stack(buf, axis=1)
    # tiny delay on the right for width
    d = int(SR * 0.011)
    right_d = np.concatenate([np.zeros(d, dtype=np.float32), mix[:-d, 0]])
    mix[:, 1] = 0.85 * mix[:, 1] + 0.15 * right_d
    fi = int(SR * fade_in)
    fo = int(SR * fade_out)
    if fi > 0:
        mix[:fi] *= np.linspace(0, 1, fi, dtype=np.float32)[:, None]
    if fo > 0:
        mix[-fo:] *= np.linspace(1, 0, fo, dtype=np.float32)[:, None]
    peak = float(np.max(np.abs(mix))) or 1.0
    mix *= 0.85 / peak
    return mix.astype(np.float32)


def load_music(timeline: dict, total_s: float, work_dir: Path) -> tuple[np.ndarray, str]:
    cfg = timeline.get("music") or {}
    track = cfg.get("track")
    if track:
        path = (Path(timeline["_base_dir"]) / track).resolve()
        if not path.exists():
            raise RuntimeError(f"music track not found: {path}")
        data = V.decode_f32(path, SR, 2)
        n = int(round(total_s * SR))
        if len(data) < n:
            reps = int(np.ceil(n / len(data)))
            data = np.tile(data, (reps, 1))
        data = data[:n].copy()
        fo = int(SR * float(cfg.get("fade_out", 0.8)))
        fi = int(SR * float(cfg.get("fade_in", 0.1)))
        if fi > 0:
            data[:fi] *= np.linspace(0, 1, fi, dtype=np.float32)[:, None]
        if fo > 0:
            data[-fo:] *= np.linspace(1, 0, fo, dtype=np.float32)[:, None]
        return data, f"file:{path.name}"
    data = generate_music(
        total_s, bpm=float(cfg.get("bpm", 96)), seed=int(cfg.get("seed", 7)),
        fade_in=float(cfg.get("fade_in", 0.25)), fade_out=float(cfg.get("fade_out", 0.9)),
    )
    return data, "generated:procedural-bed"


def _envelope(x: np.ndarray, attack_s: float = 0.05, release_s: float = 0.30, thresh_db: float = -42.0) -> np.ndarray:
    """Voice activity envelope (0 in gaps, 1 during speech), worked in 5 ms blocks."""
    mono = np.abs(x).astype(np.float32)
    hop = int(SR * 0.005)
    n = len(mono) // hop
    if n == 0:
        return np.zeros(len(mono), dtype=np.float32)
    blocks = mono[: n * hop].reshape(n, hop)
    rms = np.sqrt(np.mean(blocks.astype(np.float64) ** 2, axis=1))
    active = (rms > 10 ** (thresh_db / 20.0)).astype(np.float32)
    a_att = np.exp(-hop / (attack_s * SR))
    a_rel = np.exp(-hop / (release_s * SR))
    level = 0.0
    out_b = np.zeros(n, dtype=np.float32)
    for i in range(n):
        target = float(active[i])
        coeff = a_att if target > level else a_rel
        level = target + (level - target) * coeff
        out_b[i] = level
    out = np.repeat(out_b, hop)
    if len(out) < len(mono):
        out = np.pad(out, (0, len(mono) - len(out)))
    return out[: len(mono)]


def duck_music(music: np.ndarray, voice_track: np.ndarray, duck_db: float) -> tuple[np.ndarray, np.ndarray]:
    """Return (ducked_music, activity 0..1)."""
    act = _envelope(voice_track)
    gain_db = -duck_db * act
    gain = 10 ** (gain_db / 20.0)
    return music * gain[:, None].astype(np.float32), act


def measure(final_audio: Path) -> dict:
    """Measure integrated loudness, true peak, LRA and sample peaks."""
    p = _run([ffmpeg(), "-hide_banner", "-nostats", "-i", str(final_audio),
              "-af", "ebur128=peak=true", "-f", "null", "-"])
    err = p.stderr.decode("utf-8", "ignore")
    summary = err[err.rfind("Summary:"):] if "Summary:" in err else err
    def grab(pat, cast=float):
        m = re.search(pat, summary)
        return cast(m.group(1)) if m else None
    integrated = grab(r"I:\s*(-?[\d.]+)\s*LUFS")
    lra = grab(r"LRA:\s*(-?[\d.]+)\s*LU")
    true_peak = grab(r"Peak:\s*(-?[\d.]+)\s*dBFS")
    samples = V.decode_f32(final_audio, SR, 2)
    max_sample = float(np.max(np.abs(samples))) if len(samples) else 0.0
    clipped = int(np.sum(np.abs(samples) >= 0.999))
    return {
        "integrated_lufs": integrated,
        "lra_lu": lra,
        "true_peak_dbfs": true_peak,
        "max_sample": round(max_sample, 5),
        "max_sample_dbfs": round(20 * np.log10(max(max_sample, 1e-9)), 2),
        "clipped_samples": clipped,
    }


def loudnorm_two_pass(premix: Path, out_wav: Path, target_lufs: float = TARGET_LUFS,
                      true_peak: float = -1.4, lra: float = 7.0) -> dict:
    """Two-pass EBU R128 loudness normalisation."""
    p = _run([ffmpeg(), "-hide_banner", "-nostats", "-i", str(premix),
              "-af", f"loudnorm=I={target_lufs}:TP={true_peak}:LRA={lra}:print_format=json", "-f", "null", "-"])
    err = p.stderr.decode("utf-8", "ignore")
    m = re.search(r"\{[^{}]*\"input_i\"[^{}]*\}", err, re.S)
    if not m:
        raise RuntimeError("could not read loudnorm pass 1 output")
    data = json.loads(m.group(0))
    af = (f"loudnorm=I={target_lufs}:TP={true_peak}:LRA={lra}:"
          f"measured_I={data['input_i']}:measured_TP={data['input_tp']}:measured_LRA={data['input_lra']}:"
          f"measured_thresh={data['input_thresh']}:offset={data['target_offset']}:linear=true")
    _run([ffmpeg(), "-y", "-i", str(premix), "-af", af, "-ar", str(SR), "-ac", "2", "-c:a", "pcm_s16le", str(out_wav)])
    return data


def build_mix(timeline: dict, voice_track_wav: Path, work_dir: Path) -> dict:
    """Duck music, mix with voice, normalise loudness. Returns stems and metrics."""
    work_dir.mkdir(parents=True, exist_ok=True)
    total = float(timeline["total_duration"])
    n = int(round(total * SR))
    voice_track = V.decode_f32(voice_track_wav, SR, 1)[:, 0]
    if len(voice_track) < n:
        voice_track = np.pad(voice_track, (0, n - len(voice_track)))
    voice_track = voice_track[:n]

    music, music_source = load_music(timeline, total, work_dir)
    if len(music) < n:
        music = np.pad(music, ((0, n - len(music)), (0, 0)))
    music = music[:n]

    mcfg = timeline.get("music") or {}
    duck_db = float(mcfg.get("duck_db", 10.0))
    music_gain_db = float(mcfg.get("gain_db", -4.0))

    # Measure voice speech level and put the music bed a fixed level below it.
    act = _envelope(voice_track)
    # "under voice" means the music is fully ducked (steady speech), not the
    # release tail between lines.
    active_mask = act >= 0.85
    voice_speech_rms = float(np.sqrt(np.mean(np.square(voice_track[active_mask].astype(np.float64))))) if active_mask.any() else 0.0
    voice_db = 20 * np.log10(max(voice_speech_rms, 1e-9))
    music_rms = float(np.sqrt(np.mean(np.square(music.astype(np.float64)))))
    music_db = 20 * np.log10(max(music_rms, 1e-9))
    music_target_db = voice_db + music_gain_db   # e.g. voice - 4 dB
    music_scale = 10 ** ((music_target_db - music_db) / 20.0)
    music = music * music_scale

    ducked, act = duck_music(music, voice_track, duck_db)

    stem_dir = work_dir / "stems"
    stem_dir.mkdir(exist_ok=True)
    V.write_wav(stem_dir / "voice_track.wav", np.stack([voice_track, voice_track], axis=1), SR)
    V.write_wav(stem_dir / "music_bed.wav", music, SR)
    V.write_wav(stem_dir / "music_ducked.wav", ducked, SR)

    premix = voice_track[:, None] + ducked
    premix = np.clip(premix, -1.0, 1.0).astype(np.float32)
    premix_wav = stem_dir / "premix.wav"
    V.write_wav(premix_wav, premix, SR)

    mix_wav = work_dir / "mix.wav"
    l1 = loudnorm_two_pass(premix_wav, mix_wav)
    measured = measure(mix_wav)

    # Music-under-voice measurements (dB below voice, and ducking depth).
    def rms_db(arr: np.ndarray) -> float:
        if len(arr) == 0:
            return -120.0
        return float(20 * np.log10(max(np.sqrt(np.mean(np.square(arr.astype(np.float64)))), 1e-9)))

    music_under = rms_db(music[active_mask]) if active_mask.any() else -120.0
    ducked_under = rms_db(ducked[active_mask]) if active_mask.any() else -120.0
    voice_active = rms_db(voice_track[active_mask]) if active_mask.any() else -120.0
    return {
        "music_source": music_source,
        "duck_db_requested": duck_db,
        "duck_depth_db": round(music_under - ducked_under, 2),
        "music_below_voice_db": round(voice_active - ducked_under, 2),
        "voice_active_rms_db": round(voice_active, 2),
        "music_bed_rms_db": round(rms_db(music), 2),
        "music_ducked_rms_db": round(ducked_under, 2),
        "loudnorm_pass1": l1,
        "mix_wav": str(mix_wav),
        "mix_measured": measured,
        "voice_activity_seconds": round(float(act.sum() * 0.005), 2),
    }


def remux_audio(video_only: Path, audio_wav: Path, out_mp4: Path) -> None:
    _run([ffmpeg(), "-y", "-i", str(video_only), "-i", str(audio_wav),
          "-map", "0:v:0", "-map", "1:a:0",
          "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
          "-t", f"{float(get_total(video_only)):.3f}",
          "-movflags", "+faststart", str(out_mp4)])


def get_total(video_path: Path) -> float:
    p = subprocess.run(
        [__import__("pipeline.config", fromlist=["ffprobe"]).ffprobe(), "-v", "error", "-show_entries", "format=duration",
         "-of", "csv=p=0", str(video_path)], capture_output=True, text=True)
    try:
        return float(p.stdout.strip())
    except ValueError:
        return 0.0
