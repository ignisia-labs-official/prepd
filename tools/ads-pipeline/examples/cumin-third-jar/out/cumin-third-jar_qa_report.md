# QA report: No third jar of cumin

- Ad id: `cumin-third-jar`
- Timeline: `tools/ads-pipeline/examples/cumin-third-jar/timeline.json`
- Built: 2026-12-31T19:36:04+00:00
- Format: 1080x1920, 30 fps, 657 frames, 21.900 s
- Voice: `en-US-AndrewNeural` rate `+6%` (edge-tts, free)
- Music: generated:procedural-bed
- **VERDICT: PASS, safe to post**

Hard rule: an ad with any failed gate is never posted. A failed render is renamed `.REJECTED.mp4` and has no cover.

## Gates

| Gate | Result | Summary |
|---|---|---|
| Container and streams | PASS | 21.900s, 9.64 MB |
| Frame motion and glitch scan | PASS | 657 frames, 0 glitches, longest static hold 0.1s |
| Captions, end card and spelling | PASS | 8 captions checked with real font metrics |
| Claim checklist and real screen sources | PASS | 22 claims, 8 sources, 1 guest session(s) |
| Voiceover lines and word alignment | PASS | 9 lines, all trimmed and word-aligned |
| Loudness, peaks and music ducking | PASS | -14.0 LUFS integrated, true peak -1.4 dBFS, music 13.72 dB under voice |
| Cover image | PASS | cover exported next to the video |

## Files

- Final video: `cumin-third-jar.mp4` (9.64 MB)
- Cover: `cumin-third-jar_cover.jpg`
- Contact sheet: `cumin-third-jar_contact_sheet.jpg`
- Timeline: `timeline.json`
- Checklist: `checklist.json`

![Contact sheet](cumin-third-jar_contact_sheet.jpg)

## Gate details

### Container and streams (PASS)

| Check | Result | Detail |
|---|---|---|
| video_stream | PASS | present |
| audio_stream | PASS | present |
| resolution | PASS | 1080x1920 (need 1080x1920) |
| fps | PASS | 30.000 fps (need 30) |
| video_codec | PASS | h264 yuv420p |
| frame_count | PASS | 657 frames (timeline 657) |
| audio_codec | PASS | aac 48000 Hz 2 ch |
| duration | PASS | 21.900s (timeline 21.900s) |
| ad_length_rule | PASS | 21.90s (rule 17-30s) |

### Frame motion and glitch scan (PASS)

| Check | Result | Detail |
|---|---|---|
| decode | PASS | clean decode |
| frame_count | PASS | decoded 657 frames (timeline 657) |
| no_black_frames | PASS | none |
| no_blank_frames | PASS | none |
| no_duplicate_or_frozen_frames | PASS | duplicate runs over 0.10s: 0; duplicate frames total 2.47s |
| static_hold_limit | PASS | no hold over limit |
| no_single_frame_jumps | PASS | none |
| visible_cuts | PASS | all cuts visible |
| cut_cadence | PASS | every shot inside the cut and end-card limits |

### Captions, end card and spelling (PASS)

| Check | Result | Detail |
|---|---|---|
| s01_caption_word_count | PASS | 7 words: 'The recipe needs one teaspoon of cumin.' (rule 5-8) |
| s01_caption_fits_safe_area | PASS | fits |
| s01_no_missing_glyphs | PASS | all glyphs present |
| s01_no_banned_text | PASS | clean |
| s01_spelling | PASS | ok |
| s02_caption_word_count | PASS | 6 words: 'One teaspoon is all it needs.' (rule 5-8) |
| s02_caption_fits_safe_area | PASS | fits |
| s02_no_missing_glyphs | PASS | all glyphs present |
| s02_no_banned_text | PASS | clean |
| s02_spelling | PASS | ok |
| s03_caption_word_count | PASS | 7 words: 'Two jars of cumin in your pantry.' (rule 5-8) |
| s03_caption_fits_safe_area | PASS | fits |
| s03_no_missing_glyphs | PASS | all glyphs present |
| s03_no_banned_text | PASS | clean |
| s03_spelling | PASS | ok |
| s04_caption_word_count | PASS | 6 words: 'Two jars, already in your pantry.' (rule 5-8) |
| s04_caption_fits_safe_area | PASS | fits |
| s04_no_missing_glyphs | PASS | all glyphs present |
| s04_no_banned_text | PASS | clean |
| s04_spelling | PASS | ok |
| s05_caption_word_count | PASS | 8 words: 'No third jar of cumin on the list.' (rule 5-8) |
| s05_caption_fits_safe_area | PASS | fits |
| s05_no_missing_glyphs | PASS | all glyphs present |
| s05_no_banned_text | PASS | clean |
| s05_spelling | PASS | ok |
| s06_caption_word_count | PASS | 7 words: 'There is no cumin on your list.' (rule 5-8) |
| s06_caption_fits_safe_area | PASS | fits |
| s06_no_missing_glyphs | PASS | all glyphs present |
| s06_no_banned_text | PASS | clean |
| s06_spelling | PASS | ok |
| s07_caption_word_count | PASS | 6 words: 'One whole bag, not 185 grams.' (rule 5-8) |
| s07_caption_fits_safe_area | PASS | fits |
| s07_no_missing_glyphs | PASS | all glyphs present |
| s07_no_banned_text | PASS | clean |
| s07_spelling | PASS | ok |
| s08_caption_word_count | PASS | 7 words: 'One bottle of oil, not 15 milliliters.' (rule 5-8) |
| s08_caption_fits_safe_area | PASS | fits |
| s08_no_missing_glyphs | PASS | all glyphs present |
| s08_no_banned_text | PASS | clean |
| s08_spelling | PASS | ok |
| s01_voice_no_banned_text | PASS | clean |
| s01_voice_spelling | PASS | ok |
| s02_voice_no_banned_text | PASS | clean |
| s02_voice_spelling | PASS | ok |
| s03_voice_no_banned_text | PASS | clean |
| s03_voice_spelling | PASS | ok |
| s04_voice_no_banned_text | PASS | clean |
| s04_voice_spelling | PASS | ok |
| s05_voice_no_banned_text | PASS | clean |
| s05_voice_spelling | PASS | ok |
| s06_voice_no_banned_text | PASS | clean |
| s06_voice_spelling | PASS | ok |
| s07_voice_no_banned_text | PASS | clean |
| s07_voice_spelling | PASS | ok |
| s08_voice_no_banned_text | PASS | clean |
| s08_voice_spelling | PASS | ok |
| s09_voice_no_banned_text | PASS | clean |
| s09_voice_spelling | PASS | ok |
| end_card_text_in_safe | PASS | ok |
| end_card_no_missing_glyphs | PASS | ok |
| end_card_has_ask | PASS | ok |
| end_card_has_url | PASS | ok |
| end_card_has_cta | PASS | ok |
| end_card_no_banned_text | PASS | clean |
| end_card_spelling | PASS | ok |
| end_card_missing_glyphs | PASS | all glyphs present |
| one_comment_word | PASS | comment word(s): ['plan'] |
| comment_word_consistent | PASS | word 'plan' used in every call to action |

### Claim checklist and real screen sources (PASS)

| Check | Result | Detail |
|---|---|---|
| checklist_gate | PASS | every spoken line and caption maps to a real source |

### Voiceover lines and word alignment (PASS)

| Check | Result | Detail |
|---|---|---|
| s01_duration_for_word_count | PASS | 2.01s for 7 words (allowed 1.33-4.15s) |
| s01_speaking_rate | PASS | 3.48 words/s (allowed 2.0-5.6) |
| s01_word_alignment | PASS | heard: The recipe needs one teaspoon of cumin. |
| s01_no_repeats | PASS | none |
| s01_no_internal_falter | PASS | max word gap 0.00s, max silent run 0.00s (allowed 0.65s / 0.7s) |
| s02_duration_for_word_count | PASS | 1.57s for 6 words (allowed 1.15-3.65s) |
| s02_speaking_rate | PASS | 3.82 words/s (allowed 2.0-5.6) |
| s02_word_alignment | PASS | heard: 1 teaspoon is all it needs. |
| s02_no_repeats | PASS | none |
| s02_no_internal_falter | PASS | max word gap 0.00s, max silent run 0.00s (allowed 0.65s / 0.7s) |
| s03_duration_for_word_count | PASS | 1.57s for 7 words (allowed 1.33-4.15s) |
| s03_speaking_rate | PASS | 4.46 words/s (allowed 2.0-5.6) |
| s03_word_alignment | PASS | heard: Two jars of cumin in your pantry. |
| s03_no_repeats | PASS | none |
| s03_no_internal_falter | PASS | max word gap 0.00s, max silent run 0.00s (allowed 0.65s / 0.7s) |
| s04_duration_for_word_count | PASS | 1.91s for 6 words (allowed 1.15-3.65s) |
| s04_speaking_rate | PASS | 3.14 words/s (allowed 2.0-5.6) |
| s04_word_alignment | PASS | heard: Two jars already in your pantry. |
| s04_no_repeats | PASS | none |
| s04_no_internal_falter | PASS | max word gap 0.00s, max silent run 0.00s (allowed 0.65s / 0.7s) |
| s05_duration_for_word_count | PASS | 1.65s for 8 words (allowed 1.51-4.65s) |
| s05_speaking_rate | PASS | 4.85 words/s (allowed 2.0-5.6) |
| s05_word_alignment | PASS | heard: No third jar of cumin on the list. |
| s05_no_repeats | PASS | none |
| s05_no_internal_falter | PASS | max word gap 0.00s, max silent run 0.00s (allowed 0.65s / 0.7s) |
| s06_duration_for_word_count | PASS | 1.43s for 7 words (allowed 1.33-4.15s) |
| s06_speaking_rate | PASS | 4.90 words/s (allowed 2.0-5.6) |
| s06_word_alignment | PASS | heard: There is no cumin on your list. |
| s06_no_repeats | PASS | none |
| s06_no_internal_falter | PASS | max word gap 0.00s, max silent run 0.00s (allowed 0.65s / 0.7s) |
| s07_duration_for_word_count | PASS | 2.67s for 6 words (allowed 1.15-3.65s) |
| s07_speaking_rate | PASS | 2.25 words/s (allowed 2.0-5.6) |
| s07_word_alignment | PASS | heard: One whole bag, not 185 grams. |
| s07_no_repeats | PASS | none |
| s07_no_internal_falter | PASS | max word gap 0.30s, max silent run 0.00s (allowed 0.65s / 0.7s) |
| s08_duration_for_word_count | PASS | 2.45s for 7 words (allowed 1.33-4.15s) |
| s08_speaking_rate | PASS | 2.86 words/s (allowed 2.0-5.6) |
| s08_word_alignment | PASS | heard: One bottle of oil, not 15 milliliters. |
| s08_no_repeats | PASS | none |
| s08_no_internal_falter | PASS | max word gap 0.32s, max silent run 0.00s (allowed 0.65s / 0.7s) |
| s09_duration_for_word_count | PASS | 1.99s for 6 words (allowed 1.15-3.65s) |
| s09_speaking_rate | PASS | 3.02 words/s (allowed 2.0-5.6) |
| s09_word_alignment | PASS | heard: Plan your week free. Comment plan. |
| s09_no_repeats | PASS | none |
| s09_no_internal_falter | PASS | max word gap 0.50s, max silent run 0.40s (allowed 0.65s / 0.7s) |
| s01_fits_in_shot | PASS | voice 0.18-2.19s inside shot 0.00-2.40s |
| s02_fits_in_shot | PASS | voice 2.58-4.15s inside shot 2.40-4.30s |
| s03_fits_in_shot | PASS | voice 4.48-6.05s inside shot 4.30-6.30s |
| s04_fits_in_shot | PASS | voice 6.48-8.39s inside shot 6.30-8.60s |
| s05_fits_in_shot | PASS | voice 8.78-10.43s inside shot 8.60-10.70s |
| s06_fits_in_shot | PASS | voice 10.88-12.31s inside shot 10.70-12.60s |
| s07_fits_in_shot | PASS | voice 12.78-15.45s inside shot 12.60-15.60s |
| s08_fits_in_shot | PASS | voice 15.78-18.23s inside shot 15.60-18.40s |
| s09_fits_in_shot | PASS | voice 18.58-20.57s inside shot 18.40-21.90s |
| one_line_per_shot | PASS | 9 synthesized lines for 9 voice shots |
| final_mix_words_clear | PASS | final mix transcript matches the script: The recipe needs one teaspoon of cumin. One teaspoon is all it needs. Two jars of cumin in your pantry. Two jars already in your pantry. No third jar of cumin on the list. There is no cumin on you... |
| final_mix_no_repeats | PASS | none |

### Loudness, peaks and music ducking (PASS)

| Check | Result | Detail |
|---|---|---|
| integrated_loudness | PASS | -14.0 LUFS (target -14.0 +/- 0.7) |
| true_peak | PASS | -1.4 dBFS (max -1.0 dBFS) |
| no_clipping | PASS | 0 clipped samples, max sample 0.85335 (-1.38 dBFS) |
| loudness_range | PASS | 2.0 LU |
| music_ducked_under_voice | PASS | music drops 9.81 dB under voice (need >= 6 dB) |
| music_below_voice | PASS | ducked music sits 13.72 dB below voice RMS (need >= 8 dB) |
| music_fades | PASS | music source generated:procedural-bed |

### Cover image (PASS)

| Check | Result | Detail |
|---|---|---|
| cover_exists | PASS | cumin-third-jar_cover.jpg (191338 bytes) |
| cover_size | PASS | 1080x1920 |

## Voice lines (measured)

| Shot | Script | Trimmed s | Words/s | Lead/Trail silence s | ASR heard | Pass |
|---|---|---|---|---|---|---|
| s01 | The recipe needs one teaspoon of cumin. | 2.01 | 3.48 | 0.17/0.26 | The recipe needs one teaspoon of cumin. | PASS |
| s02 | One teaspoon is all it needs. | 1.57 | 3.82 | 0.17/0.25 | 1 teaspoon is all it needs. | PASS |
| s03 | Two jars of cumin in your pantry. | 1.57 | 4.46 | 0.17/0.27 | Two jars of cumin in your pantry. | PASS |
| s04 | Two jars, already in your pantry. | 1.91 | 3.14 | 0.17/0.27 | Two jars already in your pantry. | PASS |
| s05 | No third jar of cumin on the list. | 1.65 | 4.85 | 0.17/0.29 | No third jar of cumin on the list. | PASS |
| s06 | There is no cumin on your list. | 1.43 | 4.9 | 0.17/0.29 | There is no cumin on your list. | PASS |
| s07 | One whole bag, not 185 grams. | 2.67 | 2.25 | 0.17/0.28 | One whole bag, not 185 grams. | PASS |
| s08 | One bottle of oil, not 15 milliliters. | 2.45 | 2.86 | 0.17/0.26 | One bottle of oil, not 15 milliliters. | PASS |
| s09 | Plan your week free. Comment PLAN. | 1.99 | 3.02 | 0.17/0.26 | Plan your week free. Comment plan. | PASS |

Placement: s01 0.18-2.19s in 0.00-2.40s; s02 2.58-4.15s in 2.40-4.30s; s03 4.48-6.05s in 4.30-6.30s; s04 6.48-8.39s in 6.30-8.60s; s05 8.78-10.43s in 8.60-10.70s; s06 10.88-12.31s in 10.70-12.60s; s07 12.78-15.45s in 12.60-15.60s; s08 15.78-18.23s in 15.60-18.40s; s09 18.58-20.57s in 18.40-21.90s

## Captions (real font metrics)

| Shot | Caption | Words | Lines | Ink box (px) | Pill box (px) | Fits |
|---|---|---|---|---|---|---|
| s01 | The recipe needs one teaspoon of cumin. | 7 | The recipe needs one / teaspoon of cumin. | [217, 1235, 863, 1366] | [183, 1196, 897, 1394] | yes |
| s02 | One teaspoon is all it needs. | 6 | One teaspoon is all it needs. | [120, 1271, 961, 1329] | [86, 1232, 995, 1357] | yes |
| s03 | Two jars of cumin in your pantry. | 7 | Two jars of cumin in / your pantry. | [237, 1235, 843, 1367] | [203, 1196, 877, 1394] | yes |
| s04 | Two jars, already in your pantry. | 6 | Two jars, already in / your pantry. | [248, 1235, 831, 1367] | [214, 1196, 865, 1394] | yes |
| s05 | No third jar of cumin on the list. | 8 | No third jar of cumin on / the list. | [182, 1235, 897, 1357] | [148, 1196, 931, 1394] | yes |
| s06 | There is no cumin on your list. | 7 | There is no cumin on / your list. | [228, 1235, 852, 1367] | [194, 1196, 886, 1394] | yes |
| s07 | One whole bag, not 185 grams. | 6 | One whole bag, not / 185 grams. | [252, 1237, 827, 1367] | [218, 1196, 861, 1394] | yes |
| s08 | One bottle of oil, not 15 milliliters. | 7 | One bottle of oil, not / 15 milliliters. | [237, 1235, 843, 1357] | [203, 1196, 877, 1394] | yes |

## Frame motion scan

- Frames analysed: 657 at 270x480
- Black frames: 0, blank frames: 0
- Duplicate frames: 2.467 s total, longest run 0.067 s
- Single-frame glitches: 0
- Longest static hold: 0.1 s

| Shot | Motion | Median diff | Max diff | First-last diff |
|---|---|---|---|---|
| s01 | moving | 1.087 | 3.005 | 17.871 |
| s02 | moving | 1.771 | 17.766 | 21.74 |
| s03 | moving | 0.722 | 22.597 | 10.903 |
| s04 | moving | 0.858 | 12.387 | 10.647 |
| s05 | moving | 1.701 | 13.816 | 13.785 |
| s06 | moving | 1.308 | 15.088 | 13.931 |
| s07 | moving | 1.028 | 13.672 | 13.451 |
| s08 | moving | 1.218 | 14.833 | 14.33 |
| s09 | moving | 0.668 | 17.669 | 11.884 |

Cuts: 2.40s (diff 17.77), 4.30s (diff 22.6), 6.30s (diff 12.39), 8.60s (diff 13.82), 10.70s (diff 15.09), 12.60s (diff 13.67), 15.60s (diff 14.83), 18.40s (diff 17.67)

## Audio measurements (final MP4)

- Integrated loudness: -14.0 LUFS (target -14.0 LUFS)
- True peak: -1.4 dBFS (max -1.0 dBFS)
- Loudness range: 2.0 LU
- Clipped samples: 0; max sample 0.85335 (-1.38 dBFS)
- Music ducking: 9.81 dB drop under voice; ducked music is 13.72 dB below voice RMS
- Music source: generated:procedural-bed

## Claim checklist

- Checklist: `tools/ads-pipeline/examples/cumin-third-jar/checklist.json`
- Guest session ids on app captures: 8ac6d65ce07b48b0bbdd07376c10ef0a

| Shot | Type | Text | Source |
|---|---|---|---|
| s01 | caption | The recipe needs one teaspoon of cumin. | recipe_screen |
| s01 | voice | The recipe needs one teaspoon of cumin. | recipe_screen |
| s02 | caption | One teaspoon is all it needs. | recipe_screen |
| s02 | voice | One teaspoon is all it needs. | recipe_screen |
| s03 | caption | Two jars of cumin in your pantry. | pantry_screen |
| s03 | voice | Two jars of cumin in your pantry. | cumin_jar_fact |
| s04 | caption | Two jars, already in your pantry. | cumin_jar_fact |
| s04 | voice | Two jars, already in your pantry. | pantry_screen |
| s05 | caption | No third jar of cumin on the list. | grocery_screen |
| s05 | voice | No third jar of cumin on the list. | grocery_screen |
| s06 | caption | There is no cumin on your list. | grocery_screen |
| s06 | voice | There is no cumin on your list. | grocery_screen |
| s07 | caption | One whole bag, not 185 grams. | grocery_screen |
| s07 | voice | One whole bag, not 185 grams. | grocery_screen |
| s08 | caption | One bottle of oil, not 15 milliliters. | grocery_screen |
| s08 | voice | One bottle of oil, not 15 milliliters. | grocery_screen |
| s09 | voice | Plan your week free. Comment PLAN. | free_fact |
