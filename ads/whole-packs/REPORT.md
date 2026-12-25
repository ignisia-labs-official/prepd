# "One pack, not 130 g" - ad build report (2026-12-25, night slot 6 of 8)

## Hosted files (pomf2)
- MP4: https://pomf2.lain.la/f/sipvut3r.mp4 - 5,573,385 bytes
- Cover PNG: https://pomf2.lain.la/f/v4kx58j7.png - 330,759 bytes

## Gate A - guest mode proof (390x844, "Continue without an account")
All three captures are from one guest session on https://go-prepd.vercel.app (deviceScaleFactor 3, saved in `gate-a/`):
- Pantry row in grams: https://pomf2.lain.la/f/9rvz12eq.png - `cheddar cheese  full · 70 g · fridge`, header `Pantry 1 item`
- Recipe weight: https://pomf2.lain.la/f/bipxg1xr.png - Cheddar pasta bake, Ingredients: `Cheddar Cheese 200 g`, `Whole Milk 500 ml`, `Pasta 400 g`
- Grocery row in whole packs: https://pomf2.lain.la/f/26l6sjn2.png - `1 pack of cheddar cheese`, `200 g · recipe needs 130 g`; also `1 carton of whole milk` (`1 L · recipe needs 500 ml`) and `2 packs of pasta` (`500 g · recipe needs 400 g`)

Gate A result: **PASS**. In guest mode with Full kitchen, a recipe that needs 200 g cheddar against 70 g in the pantry produces `recipe needs 130 g` and the list rounds it up to `1 pack of cheddar cheese`. After ticking that row the pantry row became `cheddar cheese full · 270 g · fridge` (verified): 70 g + 200 g pack.

## Format
| Item | Result |
|---|---|
| Video | 1080x1920, 30 fps, 510 frames, 17.000 s, H.264 High yuv420p |
| Audio | AAC LC, 48 kHz stereo, 17.000 s |
| Faststart | yes (moov at byte 36, mdat at byte 20128) |
| Loudness (muxed MP4) | -13.95 LUFS integrated, true peak -1.33 dBTP, LRA 4.4 |
| First hit | knife-chop transient onset 0.111 s, first-second peak at 0.722 s (inside 1.0 s) |
| Layers / sections | 9 audio layers (knife chop, clink, sizzle, kick, clap, shaker, bass, pluck, pad, whoosh, chime); 3 sections (A 0-4.6 kitchen hook, B 4.6-10.4 groove, C 10.4-17.0 lift + end card) |
| Cover PNG | 1080x1920, real app frame (S3a grocery list + caption), `cover.png`, no phone frame, no OS chrome |

## Beat sheet as built (all cuts are hard cuts)
| Beat | Time | Shot / screen | Caption |
|---|---|---|---|
| S1 | 0.000-2.200 (66 f) | Recipe sheet, ingredient line `Cheddar Cheese 200 g` (kcal tile masked, sheet made opaque, push-in from frame 0) | "Your recipe says 200 g of cheddar." |
| S2a | 2.200-3.800 (48 f) | Pantry, 1 item, `cheddar cheese full · 70 g · fridge` | "You already have 70 g." |
| S2b | 3.800-4.600 (24 f) | Pantry row close-up (same capture, tight crop) | "You already have 70 g." |
| S3a | 4.600-6.600 (60 f) | Grocery, `3 to buy`, `1 pack of cheddar cheese 200 g · recipe needs 130 g` | "So the list says one pack." |
| S3b | 6.600-7.400 (24 f) | Grocery cheddar row close-up | "So the list says one pack." |
| S4a | 7.400-8.800 (42 f) | Grocery before tick (`3 to buy`, 1 pack cheddar) | "Not 130 g. One pack." |
| S4b | 8.800-9.500 (21 f) | Grocery after tick (`2 to buy`, cheddar row gone, `Checked off 1`) | "Bought. Checked off." |
| S4c | 9.500-10.400 (27 f) | Pantry after tick (`1 item`, `cheddar cheese full · 270 g · fridge`) | "Now your pantry has 270 g." |
| S5a | 10.400-12.400 (60 f) | Grocery `2 to buy`: `1 carton of whole milk` (500 ml need), `2 packs of pasta` (400 g need), `Checked off 1` expanded (cheddar cheese) | "Buy what the shop sells. Not half a pack." |
| S5b | 12.400-14.500 (63 f) | Grocery after ticking milk: `1 to buy`, `Groceries (1)`, `2 packs of pasta`, `Checked off 2` | "Buy what the shop sells. Not half a pack." |
| S6 | 14.500-17.000 (75 f) | End card: Prepd wordmark + app icon, `go-prepd.vercel.app`, red line "Free to use. Plan your week." | - |

Note on S4/S5 captions: rule 55 (a caption that states a count sits only on the screen that shows that count) required splitting the S4 caption across its three screens: "Not 130 g. One pack." sits only on the grocery before-tick screen (it shows `1 pack` and `130 g`), "Bought. Checked off." on the after-tick screen (`Checked off 1`), and "Now your pantry has 270 g." on the pantry screen (`270 g`). S5a shows the `Checked off 1` folder expanded so the grocery screen returns with a new state (rule 15).
Note on S6: the brief's beat sheet gives 14.6-17.0 (2.4 s); rule 3 requires the end card to hold 2.5-3.0 s, so S6 starts at 14.50 s (2.5 s) and S5 ends at 14.50 s.

## Check table
| Check | Result | Evidence |
|---|---|---|
| Gate A screenshots: guest mode, pantry row in grams, recipe weight, grocery row in whole packs | PASS | See links above; guest mode "Continue without an account", no sign-up, no bot check |
| 1080x1920, 17.000 s, 30 fps, H.264 + AAC, loudness figure | PASS | ffprobe: 1080x1920, 30/1, 510 frames, 17.000 s, H.264 High yuv420p, AAC 48 kHz stereo; -13.95 LUFS, TP -1.33 dBTP |
| First hit inside 1.0 s | PASS | Chop onset 0.111 s (RMS envelope), first-second peak 0.722 s; real kitchen transient (knife chop on board) at 0.12 s |
| Caption cap height per beat, 60 px clearance | PASS | Nunito ExtraBold 154 px = 111 px cap; measured first-letter ink heights on delivered frames: S1 111, S2a 111, S2b 111, S3a 112, S3b 112, S4a 111, S4b 111, S4c 111, S5a 109 (round "B" antialias), S5b 109. Clearance: S1 129/131, S2 107/108, S3 70/70, S4a/b 167/164, S4c 160/155, S5 70/65 px (min 65 px > 60) |
| End card clearance & centre | PASS | Red text/underline ink x 138-940 (>= 138 px each side); maroon wordmark x 284-796; block centre x 540, y ~960 (wordmark 877-1046, ask line bottom 1253, icon top ~668) |
| Longest single screen time, nothing over 2.2 s | PASS | App shots: S1 2.2 s, S2a 1.6, S2b 0.8, S3a 2.0, S3b 0.8, S4a 1.4, S4b 0.7, S4c 0.9, S5a 2.0, S5b 2.1 s (max 2.2 s). End card S6 2.5 s (not an app screen) |
| Every cut a hard cut | PASS | No dissolves. Frame-difference cut detection on the MP4: frames 66, 114, 138, 198, 222, 264, 285, 312, 372, 435 = 2.200, 3.800, 4.600, 6.600, 7.400, 8.800, 9.500, 10.400, 12.400, 14.500 s |
| Bottom nav row clear of the band | PASS (cropped away) | No app capture includes the bottom nav row (all crops end above y=782 CSS; max crop bottom 686 CSS). Caption band starts at y 1450 or 1582 |
| Hook frame: no "..." and no line cut at edge | PASS | Frame 0 = recipe sheet (no ellipsis glyph, title + Ingredients complete); top crop at CSS y 228, bottom at 752, left/right full; no text cut |
| No ghosting: sweep 20+ full-res frames | PASS | 28 full-res frames swept at 0.605 s steps (0.000-16.335 s) plus 17 full-res frames at every beat. Recipe sheet was rebuilt opaque (faint ghosts flattened to the sheet's own background inside the sheet; kcal text run removed inside its white tile); all other screens are root screens with no modal; caption bands are solid #2A1517 rendered as a separate opaque layer. Full-res check on S1 0.00 s and S4b/S4c/S5a: clean |
| No kcal figure | PASS | Recipe sheet kcal tile text removed; all other frames are Pantry/Grocery/end card, which carry no kcal. Sweep of 28 delivered frames: no kcal/payload text |
| No "No account needed" | PASS | End card reads "Free to use. Plan your week."; guest mode not mentioned |
| No competitor name | PASS | No competitor named anywhere in video, captions or cover |
| End card moving for whole hold | PASS | Push-in + blob drift + underline draw-on; per-second mean frame difference 4.19, 4.32, 4.58, 4.56 (all > 1.5), adjacent-frame mean diff 0.39-0.43 |
| Cover PNG real app frame | PASS | 1080x1920 frame of the S3a grocery capture + caption band; no generated phone, no fake OS chrome |

## Instagram caption (at most 5 hashtags)
Your recipe says 200 g of cheddar. Your pantry has 70 g. So the list says one pack. Prepd plans meals, keeps count of your pantry and turns the gap into whole packs you can actually buy. Free to use at go-prepd.vercel.app.
#mealplanning #pantrycooking #groceryshopping #foodwaste #prepd

## Files
- `one-pack-130g.mp4`, `cover.png` - final deliverables (also on pomf2)
- `gate-a/` - Gate A screenshots (guest mode captures at 1170x2532, DPR 3)
- `shots/` - raw captures and the masked recipe capture used in the edit
- `tools/` - `audio.py`, `build_assets.py`, `render_video.py` (Pillow + numpy + ffmpeg); fonts are Google Fonts (Nunito, OFL)
- `frames/`, `check/`, `sweep/` - intermediates / verification frames
