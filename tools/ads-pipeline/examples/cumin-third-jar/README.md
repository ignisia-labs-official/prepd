# Example ad: "No third jar of cumin"

Concept: the recipe `Cumin rice` needs `Cumin 1 tsp`. The pantry already has
`cumin 100 g`, which is two 50 g jars. The grocery list shows `3 to buy`
(rice, vegetable oil, salt) and no cumin. So there is no third jar to buy.

- `timeline.json` — 9 shots, 21.9 s, 657 frames, voice `en-US-AndrewNeural`
  at `+6%`, end card "Plan your week free." / "Comment PLAN" /
  go-prepd.vercel.app.
- `checklist.json` — 22 claims mapped to 8 sources: the real guest-mode
  captures and their sidecars, the recipe and pantry controls, the cumin jar
  size in `ingredient-engine.js`, the free claim in `landing/index.html`, and
  the live URL.
- `captures/` — real guest-mode screen sidecars from one session
  (`8ac6d65ce07b48b0bbdd07376c10ef0a`). The PNG screenshots are not in git;
  regenerate them with `capture_prepd.py` (see below).
- `out/` — the QA report `cumin-third-jar_qa_report.md` is committed. Renders
  are for checking, not for the repo: the clean MP4 (9.64 MB),
  `cumin-third-jar_cover.jpg` and `cumin-third-jar_contact_sheet.jpg` are built
  by the pipeline into `out/` and are not committed.

Reproduce from the repo root:

```bash
python3 tools/ads-pipeline/fetch_assets.py        # fonts + dictionary (once)
python3 tools/ads-pipeline/capture_prepd.py --scenario cumin-third-jar \
  --out tools/ads-pipeline/examples/cumin-third-jar/captures   # fresh live screens
python3 tools/ads-pipeline/ads_pipeline.py \
  tools/ads-pipeline/examples/cumin-third-jar/timeline.json
```

The capture run writes fresh PNGs and sidecars; the checklist gate then uses
those new captures, so a new session id is expected after a recapture.

Last PASS run (2026-12-31): 21.900 s, 657 frames, 9.64 MB. All 7 gates PASS.
See `out/cumin-third-jar_qa_report.md` for the measured numbers.
