# QA report: No third jar of cumin

- Ad id: `cumin-third-jar`
- Timeline: `tools/ads-pipeline/examples/cumin-third-jar/timeline.json`
- Built: 2026-12-31T20:24:19+00:00
- Format: 1080x1920, 30 fps, 657 frames, 21.900 s
- Voice: `en-US-AndrewNeural` rate `+6%` (edge-tts, free)
- Music: generated:procedural-bed
- **VERDICT: PASS, safe to post**

Hard rule: an ad with any failed gate is never posted. A failed render is renamed `.REJECTED.mp4` and has no cover.

## Gates

| Gate | Result | Summary |
|---|---|---|
| Container and streams | PASS | 21.900s, 2.56 MB |
| Frame motion and glitch scan | PASS | 657 frames, 0 glitches, longest static hold 1.9s |
| Captions, end card and spelling | PASS | 8 captions checked with real font metrics |
| Claim checklist and real screen sources | PASS | 22 claims, 8 sources, 1 guest session(s) |
| Voiceover lines and word alignment | PASS | 9 lines, all trimmed and word-aligned |
| Loudness, peaks and music ducking | PASS | -14.0 LUFS integrated, true peak -1.3 dBFS, music 13.72 dB under voice |
| Cover image | PASS | cover exported next to the video |
| End card: opaque, on a cut, no caption | PASS | opaque, starts on a cut, no caption pixels |
| Contact sheet matches the video | PASS | 17 tiles rebuilt from decoded frames, worst diff 0.85 |

## Files

- Final video: `cumin-third-jar.mp4` (2.56 MB)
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
| no_duplicate_or_frozen_frames | PASS | duplicate runs over 0.10s: 0; duplicate frames total 0.00s |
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
| s01_caption_max_two_lines | PASS | 2 line(s): The recipe needs one / teaspoon of cumin. (max 2) |
| s01_caption_below_media_card | PASS | pill top 1453 px, app card ends at 1390 px |
| s01_caption_no_app_text_overlap | PASS | none; 26 real element boxes mapped through crop+motion, caption sits in the reserved band below the app card |
| s01_caption_no_control_overlap | PASS | none; caption clear of every button and the bottom tab bar |
| s02_caption_word_count | PASS | 6 words: 'One teaspoon is all it needs.' (rule 5-8) |
| s02_caption_fits_safe_area | PASS | fits |
| s02_no_missing_glyphs | PASS | all glyphs present |
| s02_no_banned_text | PASS | clean |
| s02_spelling | PASS | ok |
| s02_caption_max_two_lines | PASS | 1 line(s): One teaspoon is all it needs. (max 2) |
| s02_caption_below_media_card | PASS | pill top 1490 px, app card ends at 1390 px |
| s02_caption_no_app_text_overlap | PASS | none; 26 real element boxes mapped through crop+motion, caption sits in the reserved band below the app card |
| s02_caption_no_control_overlap | PASS | none; caption clear of every button and the bottom tab bar |
| s03_caption_word_count | PASS | 7 words: 'Two jars of cumin in your pantry.' (rule 5-8) |
| s03_caption_fits_safe_area | PASS | fits |
| s03_no_missing_glyphs | PASS | all glyphs present |
| s03_no_banned_text | PASS | clean |
| s03_spelling | PASS | ok |
| s03_caption_max_two_lines | PASS | 2 line(s): Two jars of cumin in / your pantry. (max 2) |
| s03_caption_below_media_card | PASS | pill top 1453 px, app card ends at 1390 px |
| s03_caption_no_app_text_overlap | PASS | none; 28 real element boxes mapped through crop+motion, caption sits in the reserved band below the app card |
| s03_caption_no_control_overlap | PASS | none; caption clear of every button and the bottom tab bar |
| s04_caption_word_count | PASS | 6 words: 'Two jars, already in your pantry.' (rule 5-8) |
| s04_caption_fits_safe_area | PASS | fits |
| s04_no_missing_glyphs | PASS | all glyphs present |
| s04_no_banned_text | PASS | clean |
| s04_spelling | PASS | ok |
| s04_caption_max_two_lines | PASS | 2 line(s): Two jars, already in / your pantry. (max 2) |
| s04_caption_below_media_card | PASS | pill top 1453 px, app card ends at 1390 px |
| s04_caption_no_app_text_overlap | PASS | none; 28 real element boxes mapped through crop+motion, caption sits in the reserved band below the app card |
| s04_caption_no_control_overlap | PASS | none; caption clear of every button and the bottom tab bar |
| s05_caption_word_count | PASS | 8 words: 'No third jar of cumin on the list.' (rule 5-8) |
| s05_caption_fits_safe_area | PASS | fits |
| s05_no_missing_glyphs | PASS | all glyphs present |
| s05_no_banned_text | PASS | clean |
| s05_spelling | PASS | ok |
| s05_caption_max_two_lines | PASS | 2 line(s): No third jar of cumin on / the list. (max 2) |
| s05_caption_below_media_card | PASS | pill top 1453 px, app card ends at 1390 px |
| s05_caption_no_app_text_overlap | PASS | none; 45 real element boxes mapped through crop+motion, caption sits in the reserved band below the app card |
| s05_caption_no_control_overlap | PASS | none; caption clear of every button and the bottom tab bar |
| s06_caption_word_count | PASS | 7 words: 'There is no cumin on your list.' (rule 5-8) |
| s06_caption_fits_safe_area | PASS | fits |
| s06_no_missing_glyphs | PASS | all glyphs present |
| s06_no_banned_text | PASS | clean |
| s06_spelling | PASS | ok |
| s06_caption_max_two_lines | PASS | 2 line(s): There is no cumin on / your list. (max 2) |
| s06_caption_below_media_card | PASS | pill top 1453 px, app card ends at 1390 px |
| s06_caption_no_app_text_overlap | PASS | none; 45 real element boxes mapped through crop+motion, caption sits in the reserved band below the app card |
| s06_caption_no_control_overlap | PASS | none; caption clear of every button and the bottom tab bar |
| s07_caption_word_count | PASS | 6 words: 'One whole bag, not 185 grams.' (rule 5-8) |
| s07_caption_fits_safe_area | PASS | fits |
| s07_no_missing_glyphs | PASS | all glyphs present |
| s07_no_banned_text | PASS | clean |
| s07_spelling | PASS | ok |
| s07_caption_max_two_lines | PASS | 2 line(s): One whole bag, not / 185 grams. (max 2) |
| s07_caption_below_media_card | PASS | pill top 1453 px, app card ends at 1390 px |
| s07_caption_no_app_text_overlap | PASS | none; 45 real element boxes mapped through crop+motion, caption sits in the reserved band below the app card |
| s07_caption_no_control_overlap | PASS | none; caption clear of every button and the bottom tab bar |
| s08_caption_word_count | PASS | 7 words: 'One bottle of oil, not 15 milliliters.' (rule 5-8) |
| s08_caption_fits_safe_area | PASS | fits |
| s08_no_missing_glyphs | PASS | all glyphs present |
| s08_no_banned_text | PASS | clean |
| s08_spelling | PASS | ok |
| s08_caption_max_two_lines | PASS | 2 line(s): One bottle of oil, not / 15 milliliters. (max 2) |
| s08_caption_below_media_card | PASS | pill top 1453 px, app card ends at 1390 px |
| s08_caption_no_app_text_overlap | PASS | none; 45 real element boxes mapped through crop+motion, caption sits in the reserved band below the app card |
| s08_caption_no_control_overlap | PASS | none; caption clear of every button and the bottom tab bar |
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
| s07_no_internal_falter | PASS | max word gap 0.28s, max silent run 0.00s (allowed 0.65s / 0.7s) |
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
| true_peak | PASS | -1.3 dBFS (max -1.0 dBFS) |
| no_clipping | PASS | 0 clipped samples, max sample 0.86339 (-1.28 dBFS) |
| loudness_range | PASS | 2.0 LU |
| music_ducked_under_voice | PASS | music drops 9.81 dB under voice (need >= 6 dB) |
| music_below_voice | PASS | ducked music sits 13.72 dB below voice RMS (need >= 8 dB) |
| music_fades | PASS | music source generated:procedural-bed |

### Cover image (PASS)

| Check | Result | Detail |
|---|---|---|
| cover_exists | PASS | cumin-third-jar_cover.jpg (118209 bytes) |
| cover_size | PASS | 1080x1920 |

### End card: opaque, on a cut, no caption (PASS)

| Check | Result | Detail |
|---|---|---|
| decode_end_card_frames | PASS | decoded 657 frames, end card 552-656 |
| end_card_starts_on_cut | PASS | cut diff 123.21 at frame 552 (18.40s), need >= 0.8 |
| end_card_opaque | PASS | worst frame mean diff 2.16 (max 4.0), off pixels 0.01833 (max 0.03); matches the opaque end card, nothing shows through |
| no_caption_on_end_card | PASS | caption band off pixels 0.00000 of the band (max 0.0005); no caption pixels on any end-card frame |

### Contact sheet matches the video (PASS)

| Check | Result | Detail |
|---|---|---|
| contact_sheet_exists | PASS | cumin-third-jar_contact_sheet.jpg (373564 bytes) |
| tiles_decoded_in_order | PASS | 17 frames decoded from the MP4 for 17 samples, in frame order |
| labels_from_frame_numbers | PASS | every tile label is the timestamp of the decoded frame it shows |
| every_tile_matches_source_frame | PASS | 17 tiles re-opened from the sheet and compared with their decoded frames; worst diff 0.85 (max 10.0) |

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

- Layout: app card {'x': 180, 'y': 110, 'w': 720, 'h': 1280, 'radius': 52}; caption band {'top': 1424, 'bottom': 1680}; max 2 lines

| Shot | Caption | Words | Lines | Ink box (px) | Pill box (px) | App elements under caption |
|---|---|---|---|---|---|---|
| s01 | The recipe needs one teaspoon of cumin. | 7 | The recipe needs one / teaspoon of cumin. | [217, 1492, 863, 1623] | [183, 1453, 897, 1651] | none |
| s02 | One teaspoon is all it needs. | 6 | One teaspoon is all it needs. | [120, 1529, 961, 1587] | [86, 1490, 995, 1615] | none |
| s03 | Two jars of cumin in your pantry. | 7 | Two jars of cumin in / your pantry. | [237, 1492, 843, 1624] | [203, 1453, 877, 1651] | none |
| s04 | Two jars, already in your pantry. | 6 | Two jars, already in / your pantry. | [248, 1492, 831, 1624] | [214, 1453, 865, 1651] | none |
| s05 | No third jar of cumin on the list. | 8 | No third jar of cumin on / the list. | [182, 1492, 897, 1614] | [148, 1453, 931, 1651] | none |
| s06 | There is no cumin on your list. | 7 | There is no cumin on / your list. | [228, 1492, 852, 1624] | [194, 1453, 886, 1651] | none |
| s07 | One whole bag, not 185 grams. | 6 | One whole bag, not / 185 grams. | [252, 1494, 827, 1624] | [218, 1453, 861, 1651] | none |
| s08 | One bottle of oil, not 15 milliliters. | 7 | One bottle of oil, not / 15 milliliters. | [237, 1492, 843, 1614] | [203, 1453, 877, 1651] | none |

## Frame motion scan

- Frames analysed: 657 at 270x480
- Black frames: 0, blank frames: 0
- Duplicate frames: 0.0 s total, longest run 0.0 s
- Single-frame glitches: 0
- Longest static hold: 1.9 s

| Shot | Motion | Median diff | Max diff | First-last diff |
|---|---|---|---|---|
| s01 | static | 0.475 | 4.601 | 14.914 |
| s02 | static | 0.505 | 12.135 | 12.734 |
| s03 | moving | 0.624 | 18.097 | 16.292 |
| s04 | moving | 0.593 | 16.025 | 16.107 |
| s05 | moving | 1.107 | 16.863 | 19.831 |
| s06 | moving | 0.567 | 19.561 | 15.775 |
| s07 | moving | 0.725 | 16.974 | 16.866 |
| s08 | moving | 0.645 | 16.835 | 17.019 |
| s09 | static | 0.442 | 123.206 | 6.092 |

Cuts: 2.40s (diff 12.13), 4.30s (diff 18.1), 6.30s (diff 16.03), 8.60s (diff 16.86), 10.70s (diff 19.56), 12.60s (diff 16.97), 15.60s (diff 16.83), 18.40s (diff 123.21)

## Contact sheet (built from decoded frames)

- Worst tile-vs-frame diff: 0.85 (max 10.0)
- Every tile is decoded from the MP4 at its exact frame number; the label is that frame's timestamp.

| Tile | Shot | Frame | Time | Label | Tile vs frame diff | Tile mean luma | Frame mean luma |
|---|---|---|---|---|---|---|---|
| 0 | s01 | 18 | 0.60s | 0.60s f18 s01 | 0.84 | 130.6 | 130.6 |
| 1 | s01 | 54 | 1.80s | 1.80s f54 s01 | 0.85 | 130.7 | 130.6 |
| 2 | s02 | 86 | 2.87s | 2.87s f86 s02 | 0.82 | 128.5 | 128.4 |
| 3 | s02 | 114 | 3.80s | 3.80s f114 s02 | 0.83 | 128.5 | 128.4 |
| 4 | s03 | 144 | 4.80s | 4.80s f144 s03 | 0.69 | 133.9 | 133.9 |
| 5 | s03 | 174 | 5.80s | 5.80s f174 s03 | 0.69 | 134.2 | 134.2 |
| 6 | s04 | 206 | 6.87s | 6.87s f206 s04 | 0.66 | 133.4 | 133.4 |
| 7 | s04 | 240 | 8.00s | 8.00s f240 s04 | 0.69 | 133.4 | 133.4 |
| 8 | s05 | 273 | 9.10s | 9.10s f273 s05 | 0.85 | 135.7 | 135.7 |
| 9 | s05 | 305 | 10.17s | 10.17s f305 s05 | 0.85 | 135.7 | 135.7 |
| 10 | s06 | 335 | 11.17s | 11.17s f335 s06 | 0.81 | 133.8 | 133.8 |
| 11 | s06 | 363 | 12.10s | 12.10s f363 s06 | 0.82 | 134.0 | 134.0 |
| 12 | s07 | 400 | 13.33s | 13.33s f400 s07 | 0.79 | 132.9 | 132.9 |
| 13 | s07 | 445 | 14.83s | 14.83s f445 s07 | 0.8 | 132.5 | 132.5 |
| 14 | s08 | 489 | 16.30s | 16.30s f489 s08 | 0.81 | 133.3 | 133.3 |
| 15 | s08 | 531 | 17.70s | 17.70s f531 s08 | 0.77 | 133.5 | 133.4 |
| 16 | s09 | 604 | 20.13s | 20.13s f604 s09 | 0.71 | 240.0 | 240.4 |

## Audio measurements (final MP4)

- Integrated loudness: -14.0 LUFS (target -14.0 LUFS)
- True peak: -1.3 dBFS (max -1.0 dBFS)
- Loudness range: 2.0 LU
- Clipped samples: 0; max sample 0.86339 (-1.28 dBFS)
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
