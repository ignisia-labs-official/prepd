# Voice bakeoff (edge-tts, free, no API key)

Date: 2026-12-31. Model: `input/output` not used. Lines: 8 per run, 1 run(s) per voice.
Scoring: each trimmed line is transcribed locally with faster-whisper `base.en` (word timestamps) and must pass duration-for-word-count, speaking rate, exact word alignment, no repeats and no internal gap.
Pronunciation fix applied during the test: `Prepd` -> `Prepped`.

| Voice | Failed lines | Pass rate | Mean words/s | Note |
|---|---|---|---|---|
| `en-US-AndrewNeural` | 1/8 | 87.5% | 3.38 | current voice that faltered |
| `en-US-AvaNeural` | 2/8 | 75.0% | 2.98 | alternative (female) |
| `en-US-BrianNeural` | 2/8 | 75.0% | 3.46 | alternative |
| `en-US-EmmaNeural` | 2/8 | 75.0% | 3.26 | alternative (female) |
| `en-US-GuyNeural` | 2/8 | 75.0% | 3.0 | alternative |
| `en-US-ChristopherNeural` | 4/8 | 50.0% | 2.83 | alternative |
| `en-US-EricNeural` | 4/8 | 50.0% | 2.77 | alternative |
| `en-US-RogerNeural` | 4/8 | 50.0% | 2.77 | alternative |
| `en-GB-RyanNeural` | 5/8 | 37.5% | 3.04 | alternative (UK) |

**Winner: `en-US-AndrewNeural`** (1 failed lines).

## Failures by voice
### `en-US-AndrewNeural`
- FAIL: Prepd plans your week for free. -> heard 'Prep plans are week for free.'; word_alignment: [{"op": "mangled", "script": "prepd", "heard": "prep"}, {"op": "mangled", "script": "your", "heard": "are"}]

### `en-US-AvaNeural`
- FAIL: Prepd plans your week for free. -> heard 'Propped plans your week for free.'; word_alignment: [{"op": "mangled", "script": "prepd", "heard": "propped"}]
- FAIL: One whole bag, not 185 grams. -> heard 'One whole bag, not 185 grams.'; speaking_rate: 1.80 words/s (allowed 2.0-5.2)

### `en-US-BrianNeural`
- FAIL: Prepd plans your week for free. -> heard 'Prep plans your week for free.'; word_alignment: [{"op": "mangled", "script": "prepd", "heard": "prep"}]
- FAIL: One whole bag, not 185 grams. -> heard '1-hole bag, not 185 grams.'; word_alignment: [{"op": "mangled", "script": "whole", "heard": "hole"}]

### `en-US-EmmaNeural`
- FAIL: Prepd plans your week for free. -> heard 'Prep plans your week for free.'; word_alignment: [{"op": "mangled", "script": "prepd", "heard": "prep"}]
- FAIL: One whole bag, not 185 grams. -> heard 'One hold back, not 185 grams.'; word_alignment: [{"op": "mangled", "script": "whole bag", "heard": "hold back"}]

### `en-US-GuyNeural`
- FAIL: Prepd plans your week for free. -> heard 'Prep plans your week for free.'; word_alignment: [{"op": "mangled", "script": "prepd", "heard": "prep"}]
- FAIL: Plan your week free. Comment PLAN. -> heard 'Plan your week free. Come and plan.'; speaking_rate: 1.93 words/s (allowed 2.0-5.2); word_alignment: [{"op": "mangled", "script": "comment", "heard": "come and"}]; no_internal_falter: max word gap 0.72s, max silent run 0.98s (allowed 0.65s / 0.7s)

### `en-US-ChristopherNeural`
- FAIL: Prepd plans your week for free. -> heard 'Prep plans your week for free'; word_alignment: [{"op": "mangled", "script": "prepd", "heard": "prep"}]
- FAIL: One whole bag, not 185 grams. -> heard '1 whole bag, not 185 grams.'; speaking_rate: 1.87 words/s (allowed 2.0-5.2)
- FAIL: Add three tomatoes, two onions, and a pinch of salt. -> heard 'Add 3 tomatoes, 2 onions, and a pinch of salt.'; no_internal_falter: max word gap 0.66s, max silent run 0.00s (allowed 0.65s / 0.7s)
- FAIL: Plan your week free. Comment PLAN. -> heard 'Plan your week free. Come and plan.'; word_alignment: [{"op": "mangled", "script": "comment", "heard": "come and"}]; no_internal_falter: max word gap 0.72s, max silent run 0.94s (allowed 0.65s / 0.7s)

### `en-US-EricNeural`
- FAIL: Prepd plans your week for free. -> heard 'Prep plans your week for free.'; word_alignment: [{"op": "mangled", "script": "prepd", "heard": "prep"}]
- FAIL: One whole bag, not 185 grams. -> heard '1 hole bag, not 185 grams'; speaking_rate: 1.88 words/s (allowed 2.0-5.2); word_alignment: [{"op": "mangled", "script": "whole", "heard": "hole"}]
- FAIL: Add three tomatoes, two onions, and a pinch of salt. -> heard 'Add 3 tomatoes, 2 onions, and a pinch of salt.'; no_internal_falter: max word gap 0.70s, max silent run 0.00s (allowed 0.65s / 0.7s)
- FAIL: Plan your week free. Comment PLAN. -> heard 'Plan your week free. Comment plan.'; speaking_rate: 1.98 words/s (allowed 2.0-5.2); no_internal_falter: max word gap 0.74s, max silent run 0.94s (allowed 0.65s / 0.7s)

### `en-US-RogerNeural`
- FAIL: Prepd plans your week for free. -> heard 'PrEP planned your week for free.'; word_alignment: [{"op": "mangled", "script": "prepd plans", "heard": "prep planned"}]
- FAIL: One whole bag, not 185 grams. -> heard 'One whole bag, not 185 grams.'; speaking_rate: 1.65 words/s (allowed 2.0-5.2)
- FAIL: Add three tomatoes, two onions, and a pinch of salt. -> heard 'Add 3 tomatoes, 2 onions, and a pinch of salt.'; no_internal_falter: max word gap 0.72s, max silent run 0.38s (allowed 0.65s / 0.7s)
- FAIL: Plan your week free. Comment PLAN. -> heard 'Plan your week free. Comment plan.'; no_internal_falter: max word gap 0.76s, max silent run 0.70s (allowed 0.65s / 0.7s)

### `en-GB-RyanNeural`
- FAIL: Two jars of cumin in your pantry. -> heard 'Two jars have come in in your pantry.'; word_alignment: [{"op": "mangled", "script": "of cumin", "heard": "have come in"}]; no_repeats: in in
- FAIL: One whole bag, not 185 grams. -> heard 'One whole bag, not 185 grams.'; speaking_rate: 1.98 words/s (allowed 2.0-5.2)
- FAIL: The recipe needs one teaspoon of cumin. -> heard 'The recipe needs 1 teaspoon of come in.'; word_alignment: [{"op": "mangled", "script": "cumin", "heard": "come in"}]
- FAIL: No third jar of cumin on the list. -> heard 'No third jar of coming on the list.'; word_alignment: [{"op": "mangled", "script": "cumin", "heard": "coming"}]
- FAIL: Plan your week free. Comment PLAN. -> heard 'Plan your week 3. Comment plan'; word_alignment: [{"op": "mangled", "script": "free", "heard": "3"}]; no_internal_falter: max word gap 0.60s, max silent run 0.98s (allowed 0.65s / 0.7s)

