# Voice choice and pronunciation fixes

Everything here is free: edge-tts (Microsoft neural voices, no API key) and
faster-whisper `base.en` locally for word alignment.

## Bakeoff

`voice_bakeoff.py` speaks the same 8 tricky lines with every candidate, trims
each line, transcribes it locally and scores it with the same checks the
pipeline gate uses (duration vs word count, speaking rate, exact word
alignment, no repeated words, no internal gap). Full failure list:
`VOICE_BAKEOFF.md` and `VOICE_BAKEOFF.json` (1 run per voice, 8 lines each).

| Voice | Failed lines | Mean words/s |
|---|---|---|
| `en-US-AndrewNeural` (previous voice) | 1/8 | 3.38 |
| `en-US-AvaNeural` | 2/8 | 2.98 |
| `en-US-BrianNeural` | 2/8 | 3.46 |
| `en-US-EmmaNeural` | 2/8 | 3.26 |
| `en-US-GuyNeural` | 2/8 | 3.00 |
| `en-US-ChristopherNeural` | 4/8 | 2.83 |
| `en-US-EricNeural` | 4/8 | 2.77 |
| `en-US-RogerNeural` | 4/8 | 2.77 |
| `en-GB-RyanNeural` | 5/8 | 3.04 |

Winner: `en-US-AndrewNeural`, rate `+6%`, pitch `+0Hz`, volume `+0%`.

The one failure on Andrew was the brand line "Prepd plans your week for free."
(heard as "Prep plans are week for free."). That is why the pipeline does not
put the brand name in voice lines; "Prepd" is shown on screen on the end card.
Pronunciation tests for the brand: `Prepd -> Prepped` (Andrew, Ava, Brian),
`Prepd -> Prep D` (Andrew, Brian) all failed alignment, so the workaround is to
keep it out of the spoken script.

The old faltering was not only the voice: synthesising a whole script as one
blob with no per-line check lets one bad word hide in the mix. The pipeline
now generates one line per shot, trims leading and trailing silence, checks
every line, and retries a failed line up to 2 extra times before failing.

## Pronunciation fixes found by the gate

| Script | Problem heard by ASR | Fix kept |
|---|---|---|
| `Prepd` | "Prep" / "Propped" / "Prept" | Not spoken; brand is on screen only |
| `Comment PLAN.` | "come and plan" (Guy, Christopher, Eric) | `pronounce: {"PLAN": "plan"}`; Andrew then reads clean |
| `Cumin is not on the list.` | "Human is not on the list." (Andrew; respellings `Cue min`, `Kuh min`, `Cummin` did not help) | Line rewritten to `There is no cumin on your list.` (clean with default pronunciation) |
| `One whole bag, not 185 grams.` | Brian/Emma/Eric: "1-hole bag" / "One hold back" | Andrew reads it clean at `+6%`; number normalisation makes ASR "185" match script "185" |
| `One bottle of oil, not 15 milliliters.` | UK voice read "millilitres"; normaliser accepts both spellings | American voice + spelling normaliser |

Do not silence a failure by loosening a threshold. If a line fails, change the
wording, add a pronunciation, or choose a voice that reads it cleanly, then
re-run the gate.

## Measured thresholds (trimmed lines, 48 kHz)

- Speaking rate allowed: 2.0 - 5.6 words/s (measured 2.25 - 4.90 on the example).
- Duration allowed for N words: `max(0.40, N/5.6 + 0.08)` to `N/2.0 + 0.65` s.
- Max gap between two recognised words inside a line: 0.65 s.
- Max silent run inside a trimmed line: 0.70 s.
- Repeated words or repeated 2-3 word phrases: fail.
- ASR alignment: exact token match after normalising numbers, contractions and
  the pronunciation map. Any dropped, extra or mangled word fails.
