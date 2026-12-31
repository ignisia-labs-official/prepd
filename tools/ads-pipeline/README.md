# Prepd ad pipeline

One repeatable pipeline for Prepd vertical ads (1080x1920, 30 fps, 17-30 s).
You describe the ad in a timeline JSON and a checklist JSON. The pipeline makes
the voice lines, the music bed, the video, the cover and a QA report, and it
refuses to pass an ad that breaks a rule.

**Hard rule: an ad with any failed gate is never posted.** A failed run exits
non-zero, renames the export to `<id>.REJECTED.mp4` and writes no cover. Fix
the timeline, checklist or captures and run again until the report says PASS.

Do not build an ad with hand-written ffmpeg commands. Do not edit the Prepd app
code to make an ad work. App screens must be real guest-mode captures of the
live app at https://go-prepd.vercel.app.

## 1. Install

```bash
pip install -r tools/ads-pipeline/requirements.txt
# only for fresh captures of the live app:
python3 -m playwright install chromium
```

The pipeline needs `ffmpeg` and `ffprobe` (static builds are fine; set
`ADS_FFMPEG` / `ADS_FFPROBE` if they are not on `PATH`). Everything is free:
edge-tts for the voice (no API key), faster-whisper `base.en` for local word
checks, the built-in procedural music bed, Pillow and fontTools.

Caption/end-card fonts are committed in `assets/fonts/` as small ASCII-subset
TTFs (Bricolage Grotesque 700/800, Instrument Sans 500/600, SIL OFL). The 10k
English word list and `allowlist.txt` are in `assets/`. To restore the full
Latin fonts or rebuild the assets (free, no key):

```bash
python3 tools/ads-pipeline/fetch_assets.py
```

Run it if a caption needs a character outside plain ASCII.

For live app captures, Chromium also needs fonts for emoji and symbols that the
app uses on screen (`✕`, `⋯`, row icons). In Freebuff cloud the fonts and shared
libraries live outside the repo:

```bash
mkdir -p /tmp/adp-fonts/{emoji,symbols,math}
curl -sSL -o /tmp/adp-fonts/emoji/NotoEmoji.ttf \
  "https://raw.githubusercontent.com/google/fonts/main/ofl/notoemoji/NotoEmoji%5Bwght%5D.ttf"
curl -sSL -o /tmp/adp-fonts/symbols/NotoSansSymbols2-Regular.ttf \
  "https://raw.githubusercontent.com/google/fonts/main/ofl/notosanssymbols2/NotoSansSymbols2-Regular.ttf"
curl -sSL -o /tmp/adp-fonts/math/NotoSansMath-Regular.ttf \
  "https://raw.githubusercontent.com/google/fonts/main/ofl/notosansmath/NotoSansMath-Regular.ttf"
export FONTCONFIG_FILE="$PWD/tools/ads-pipeline/assets/fonts.conf"
export LD_LIBRARY_PATH=/tmp/sysroot/usr/lib/x86_64-linux-gnu   # only if Chromium needs it
```

On a desktop with normal system fonts you can skip that block.

## 2. Capture real guest-mode screens

`capture_prepd.py` drives the live app in a fresh browser context, never makes
an account, taps the real controls and saves each screen as PNG plus a JSON
sidecar. The sidecar holds the exact text boxes and control names that were on
screen, plus the guest `session_id`.

```bash
python3 tools/ads-pipeline/capture_prepd.py --scenario cumin-third-jar \
  --out tools/ads-pipeline/examples/cumin-third-jar/captures
```

Add a new scenario function to `capture_prepd.py` when an ad needs different
screens. It must use the real UI (for example the `Add to pantry` sheet, the
`Add meal` sheet, `Open recipe`, `Add to meal plan`). Never photoshop numbers
into a capture. Take every app screen for one ad in the same run so all
captures share one session.

## 3. Write the timeline (`timeline.json`)

Top level:

| Key | Meaning |
|---|---|
| `id`, `title` | Ad id (also the file name) and title |
| `output_dir` | Output folder next to the timeline (default `out`) |
| `voice` | `voice` (edge-tts name), `rate`, `pitch`, `volume`, `pronounce` map |
| `music` | `track` (`null` = generated bed), `bpm`, `seed`, `gain_db` (music below voice), `duck_db`, `fade_out` |
| `caption.size` | Caption font size (default 64) |
| `voice_offset` | Seconds after a cut when its voice line starts (default 0.18) |
| `cover_at` | Seconds into the video used for the cover frame |
| `checklist` | Path to `checklist.json` (required) |
| `end_card` | `line`, `cta`, `url` shown on the last shot |
| `shots` | Ordered list; the last shot must have `"end_card": true` |

Each shot:

| Key | Meaning |
|---|---|
| `id` | Short id (`s01`, `s02`, ...) used by the checklist |
| `source` | Path (relative to the timeline) to a capture PNG or a clip |
| `type` | `image` or `video` (video also takes `in` seconds) |
| `duration` or `frames` | Length; non-end-card shots are 0.7-3.0 s, end card 3.0-4.2 s |
| `crop` | `{x, y, w, h}` in source pixels; must be 9:16 (e.g. 780x1387 on a 2x phone capture). The crop is shown inside a 720x1280 rounded app card at the top of the frame. Keep real text inside the crop: no cut dish names or cut control labels |
| `motion` | `push_in`, `pull_out`, `pan_left`, `pan_right`, `pan_up`, `pan_down` (with `amount`) or `static`; every non-end-card shot needs visible motion |
| `caption` | On-screen caption, 5-8 words, no em dash, no broken app strings |
| `voice` | Spoken line for this shot (one line per shot, never a blob) |

Total length must be 17-30 s.

Frame layout (fixed, from `pipeline/config.py`): the app capture sits in a
720x1280 card at (180, 110). Below it is a reserved caption band (y 1424-1680)
on a plain dark background that holds no app content. Captions are at most two
lines and must stay in that band, so they can never cover app text, a button or
the bottom tab bar. The end card is a full-frame opaque shot (no caption, no
background card) and must start on a visible cut.

## 4. Write the checklist (`checklist.json`)

Every caption and every voice line needs a claim with the same text, pointing
at a source that proves it. A caption with no source fails the gate.

Sources:

| `kind` | What the gate checks |
|---|---|
| `app_screen` | Capture PNG exists, sidecar says guest mode + live URL, `screen_text` entries are visible inside the shot's crop, `screen_absent` entries are not, and no broken app string (`~1/10ths` style) is in the crop |
| `app_control` | The real control name (`Add to meal plan`, `Scan receipt`) is in the sidecar controls |
| `app_fact` | `repo_file` exists in the repo and contains the quoted code/text (`contains`, `contains_all` on one line) |
| `footage` | Clip path exists and has a `license` note |
| `brand` | Brand/URL source exists in a repo file |

Rules:
- All `app_screen` / `app_control` captures for one ad must share one
  `session_id`. Two sessions cut together fail the gate.
- Claims can add their own `screen_text` / `screen_absent` for the shot crop.
- Every `type: "end_card"` claim must match text that is really on the end card.
- All `type: "caption"` / `"voice"` / `"end_card"` text is spell-checked.

## 5. Run

```bash
python3 tools/ads-pipeline/ads_pipeline.py \
  tools/ads-pipeline/examples/cumin-third-jar/timeline.json
echo "exit: $?"      # 0 only if every gate passed
```

The run takes about 3-5 minutes (TTS + local ASR + encode + frame scan). In
Freebuff cloud single commands are cut at 5 minutes, so run it in a terminal
or background with a log (`... > /tmp/ad.log 2>&1`) and read the log.

Outputs next to the timeline in `out/` (render outputs are for checking and
are not committed to git; keep only the QA reports and other small files):
- `<id>.mp4` (or `<id>.REJECTED.mp4` on failure)
- `<id>_cover.jpg` (only on PASS)
- `<id>_qa_report.md` and `<id>_qa_report.json`
- `<id>_contact_sheet.jpg` (sampled frames from every shot)
- `work/` (intermediate stems, caption PNGs, per-line voice wavs; not committed)

## 6. Read the QA report

Open `<id>_qa_report.md`. It has one row per gate: PASS or FAIL, plus the
measured numbers. If anything is FAIL, read the failures and the contact sheet,
fix the cause, and run again. Never post while any gate fails.

Gates:
1. **Container and streams**: 1080x1920, 30 fps, frames match the timeline,
   H.264 yuv420p, AAC 48 kHz stereo, 17-30 s, both streams present.
2. **Frame motion and glitch scan**: decodes every frame; flags black frames,
   blank frames, duplicate/frozen frames held over 0.10 s, static holds over
   2.0 s in the back half (2.5 s in the front half; end card capped at 4.2 s),
   single-frame jumps/glitch frames, weak cuts, and cut cadence.
3. **Captions, end card and spelling**: 5-8 words, real Pillow font metrics,
   safe area, at most two lines, pill below the app card, no missing glyph
   boxes, no em dash, no broken app strings, no competitor or paid/signup
   claim, dictionary spelling, end card layout, one comment word call to
   action. Every caption rectangle is also tested against the real capture
   sidecar: each text element and control box is mapped through the shot crop
   and zoom/pan into output pixels, and the gate fails if the caption
   overlaps any of them (it names the element, e.g. `Salt` or `Add to meal
   plan`).
4. **Claim checklist and real screen sources**: every caption/voice line and
   end-card claim maps to a real source; screen text visible in the crop; one
   guest session; no broken app strings on screen; spelling of authored text.
5. **Voiceover lines and word alignment**: each trimmed line has its real
   duration vs word count, speaking rate, internal gaps, no repeats, and exact
   word alignment against a local faster-whisper transcript; every line fits
   inside its shot. The final muxed audio is transcribed again and must match
   the full script. If the mixed track does not match the script, the whole
   voice take is re-rolled (up to 3 takes).
6. **Loudness, peaks and music ducking**: final MP4 is -14 LUFS +/- 0.7, true
   peak <= -1.0 dBFS, zero clipped samples, LRA <= 10 LU, music drops at least
   6 dB under voice and sits at least 8 dB below voice RMS.
7. **Cover image**: 1080x1920 JPEG written next to the export.
8. **End card**: every end-card frame is compared with the expected opaque
   end-card artwork at that moment. The gate fails if the end card is
   transparent or the previous screen bleeds through, if it does not start on
   a visible cut, or if any caption pixels appear in the caption band on an
   end-card frame.
9. **Contact sheet**: built from the MP4 frames decoded at the exact sample
   frame numbers (one ffmpeg pass), labelled with those frame timestamps, then
   re-opened and compared tile by tile with the decoded source frame. A tile
   that does not match its frame (for example a black tile) fails the gate.

## 7. Voice

Chosen voice: `en-US-AndrewNeural` at `+6%` (edge-tts, free). This was picked
by measuring 9 free edge-tts voices on the same tricky lines; see
`VOICE_BAKEOFF.md` and `VOICE.md`. The faltering the owner heard came from
synthesising a whole script in one go and never checking it. The pipeline now
synthesises one line per shot, trims silence, re-rolls a line that fails
(up to 2 extra tries), checks every word with local ASR, and fails on dropped,
repeated or mangled words.

Pronunciation fixes live in `voice.pronounce` (for example `{"PLAN": "plan"}`).
The brand name "Prepd" is not spoken in voice lines because no free voice/ASR
pair rendered it cleanly; the brand and URL are on the end card instead.

## 8. Files

```
tools/ads-pipeline/
  ads_pipeline.py          run this
  capture_prepd.py         real guest-mode captures + sidecars
  fetch_assets.py          (re)fetch fonts + dictionary; --capture-fonts for Noto
  voice_bakeoff.py         voice comparison script
  selftest_gates.py        proves the gates fail on bad input
  VOICE.md, VOICE_BAKEOFF.md
  requirements.txt
  assets/                  fonts, dictionary, allowlist, fonts.conf
  pipeline/
    timeline.py            timeline load + format rules
    voice.py               line TTS, trim, ASR alignment
    audio.py               procedural music, ducking, loudnorm, mix
    text.py                caption layout with real metrics, app-card background
                           and mask, end card, cover
    render.py              one ffmpeg graph for all shots; card + caption band
                           layout; source-box mapping for the overlap gate
    checklist.py           accuracy gate (claims -> real screens/facts)
    gates.py               all gate implementations
    report.py              QA report + contact sheet
  examples/cumin-third-jar/
    README.md, timeline.json, checklist.json, captures/, out/ (QA reports only;
    the MP4, cover and contact sheet are render outputs and are not committed)
```
