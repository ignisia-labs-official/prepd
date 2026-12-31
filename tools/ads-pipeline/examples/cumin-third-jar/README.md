# Example ad: "No third jar of cumin"

Concept: the recipe `Cumin rice` needs `Cumin 1 tsp`. The pantry already has
`cumin 100 g`, which is two 50 g jars. The grocery list shows `3 to buy`
(rice, vegetable oil, salt) and no cumin. So there is no third jar to buy.

- `timeline.json` — 9 shots, 21.9 s, 657 frames, voice `en-US-AndrewNeural`
  at `+6%`, end card "Plan your week free." / "Comment PLAN" /
  go-prepd.vercel.app. Every app shot pans left or right; the whole app
  capture is fitted inside a 720x1280 card (no edge is cropped, zoom is
  clamped by the fit) and the caption sits in a reserved band below it.
- `checklist.json` — 22 claims mapped to 8 sources: the real guest-mode
  captures and their sidecars, the recipe and pantry controls, the cumin jar
  size in `ingredient-engine.js`, the free claim in `landing/index.html`, and
  the live URL.
- `captures/` — real guest-mode screens from one session
  (`8ac6d65ce07b48b0bbdd07376c10ef0a`) with text/control sidecars. PNGs are
  64-colour optimized copies of the full screenshots.
- `out/` — what is committed: `cumin-third-jar_qa_report.md` and
  `cumin-third-jar_qa_report.json`. The render outputs
  (`cumin-third-jar.mp4` 2.02 MB, `cumin-third-jar_cover.jpg`,
  `cumin-third-jar_contact_sheet.jpg`) are produced by running the pipeline
  and are not committed: renders are for checking, not for the repo.

Reproduce from the repo root:

```bash
python3 tools/ads-pipeline/fetch_assets.py        # optional: full fonts
python3 tools/ads-pipeline/capture_prepd.py --scenario cumin-third-jar \
  --out tools/ads-pipeline/examples/cumin-third-jar/captures   # fresh live screens
python3 tools/ads-pipeline/ads_pipeline.py \
  tools/ads-pipeline/examples/cumin-third-jar/timeline.json
```

Last PASS run (2026-12-31): 21.900 s, 657 frames, 2.02 MB.
All 9 gates PASS. See `out/cumin-third-jar_qa_report.md` for the numbers.
