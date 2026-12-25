# "One pack, not 130 g" - ad build report (2026-12-25, rework 1)

## Hosted files (pomf2)
- MP4 (rework 1): https://pomf2.lain.la/f/5e65wdom.mp4 - 4,265,309 bytes
- Cover PNG (rework 1): https://pomf2.lain.la/f/d32erlhi.png - 177,649 bytes

## Gate A - guest mode proof (unchanged, 390x844, "Continue without an account")
- Pantry row in grams: https://pomf2.lain.la/f/9rvz12eq.png - `cheddar cheese  full · 70 g · fridge`
- Recipe weight: https://pomf2.lain.la/f/bipxg1xr.png - Cheddar pasta bake, `Cheddar Cheese 200 g`
- Grocery row in whole packs: https://pomf2.lain.la/f/26l6sjn2.png - `1 pack of cheddar cheese`, `200 g · recipe needs 130 g`
After ticking cheddar the pantry row became `cheddar cheese full · 270 g · fridge`; after ticking milk the list dropped `2 to buy` to `1 to buy`. Gate A screenshots keep the raw app text; in the ad frames the grocery sublines are removed (rework item 2).

## Rework 1 changes
1. Hook (0.00-2.20 s) cropped to the recipe ingredient area only: S1a = Portions card + Ingredients card + `Add to meal plan`; S1b = Ingredients card alone. No stat tiles, no empty pink tile, no kcal tile, no `Done` button. 13 % / 14 % push-in from frame 0 plus a hard cut at 1.20 s.
2. No contradictory numbers: the second line of every grocery row is removed in the ad frames (white card interior; rows read `1 pack of cheddar cheese`, `1 carton of whole milk`, `2 packs of pasta`; delete x and pack counts stay). Masked rects are pure white (deviation 0) in all four grocery captures.
3. No still holds 2.0 s: 13 app shots, longest 1.60 s (S3b, S5b). Every shot has a push-in and/or pan; zero identical adjacent frames.
4. Checked off row (10.40-12.10 s): S5a1 shows the full expanded state; S5a2 cuts to a closer crop from the white gap under the Weekly cost estimate card to below the outer card rounded bottom edge (CSS y 306-779). Card bottom shows at frame y 1368 (S5a2) and 1426 (S5a1) above band top 1450. Bottom nav is in no crop.
5. End card (14.50-17.00 s) ask line: `Plan your week free.` (red, 64 px). Logo, URL and underline unchanged.

## Timeline (30 fps, 510 frames, hard cuts)
| Shot | Time | Screen | Caption |
|---|---|---|---|
| S1a | 0.00-1.20 | Recipe: Portions + Ingredients + Add to meal plan | Your recipe says 200 g of cheddar. |
| S1b | 1.20-2.20 | Recipe: Ingredients card alone | Your recipe says 200 g of cheddar. |
| S2a | 2.20-3.40 | Pantry: cheddar cheese 70 g | You already have 70 g. |
| S2b | 3.40-4.60 | Pantry row close-up | You already have 70 g. |
| S3a | 4.60-5.80 | Grocery rows: 1 pack cheddar, 1 carton milk, 2 packs pasta | So the list says one pack. |
| S3b | 5.80-7.40 | `1 pack of cheddar cheese` row close-up | So the list says one pack. |
| S4a | 7.40-8.50 | Grocery full: 3 to buy, 3 rows | Not 130 g. One pack. |
| S4b | 8.50-9.30 | Grocery after cheddar tick: 2 to buy, Checked off 1 | Bought. Checked off. |
| S4c | 9.30-10.40 | Pantry after tick: 270 g | Now your pantry has 270 g. |
| S5a1 | 10.40-11.40 | Grocery 2 to buy, Checked off 1 expanded (full card) | Buy what the shop sells. Not half a pack. |
| S5a2 | 11.40-12.10 | Same state, closer crop with full Checked off card | Buy what the shop sells. Not half a pack. |
| S5b | 12.10-13.70 | Grocery after milk tick: 1 to buy, Checked off 2 | Buy what the shop sells. Not half a pack. |
| S5c | 13.70-14.50 | Pasta row + Checked off 2 close-up | Buy what the shop sells. Not half a pack. |
| S6 | 14.50-17.00 | End card | - |
Cut frames: 36, 66, 102, 138, 174, 222, 255, 279, 312, 342, 363, 411, 435 = 1.20, 2.20, 3.40, 4.60, 5.80, 7.40, 8.50, 9.30, 10.40, 11.40, 12.10, 13.70, 14.50 s.

## Verification (rework 1 MP4)
| Check | Result | Evidence |
|---|---|---|
| Format | PASS | 1080x1920, 30 fps, 510 frames, 17.000 s, H.264 High yuv420p, AAC LC 48 kHz stereo, faststart (moov 36 < mdat 20124), 4,265,309 bytes |
| Audio | PASS | -14.2 LUFS integrated, true peak -1.3 dBFS, LRA 4.7; onset 0.057 s, first-second peak 0.722 s |
| Hook frame (frame 0) | PASS | 0 non-bg pixels above the Portions card; content bbox x 120-959, y 373-1090; no stat tile, no Done button, no kcal |
| Subline removal | PASS | masked rects pure white (dev 0) in all 4 grocery captures; no subline text in 28 swept frames |
| Motion per shot | PASS | first-vs-last frame mean diff: S1a 8.34, S1b 2.08, S2a 8.00, S2b 1.81, S3a 4.50, S3b 1.51, S4a 8.01, S4b 7.27, S4c 7.71, S5a1 6.87, S5a2 7.91, S5b 6.74, S5c 2.34, S6 8.33; no identical adjacent frames |
| Hard cuts | PASS | frame-diff at cuts 4.0-57.3; max non-cut diff 2.09 |
| Longest app shot | PASS | 1.60 s (S3b, S5b); all others 0.70-1.20 s; end card 2.50 s |
| Checked off row above band | PASS | card bottom at y 1426 (S5a1) and y 1368 (S5a2) vs band top 1450; inner row bottom ~y 950 |
| Caption cap height / clearance | PASS | first-letter ink 111 px (S5 B 108 px); ink x ranges S1 130-948, S2 108-971, S3 70-1008, S4a 167-915, S4b 92-988, S4c 160-924, S5 70-1014 (min clearance 65 px) |
| End card | PASS | wordmark x 287-794 y 878-1046; URL + underline x 185-896 (row 1134-1145); ask line x 220-861 y 1196-1254; red ink x 181-900 (clear >= 179 px); block centre (540, ~960); per-second frame diffs 4.26, 4.64, 2.48 |
| Ghost sweep | PASS | 28 full-res frames at 0.605 s steps plus 17 full-res frames at every shot; clean |
| Banned content | PASS | no kcal, no "No account needed", no competitor name |

## Instagram caption
Your recipe says 200 g of cheddar. Your pantry has 70 g. So the list says one pack. Prepd plans meals, keeps count of your pantry and turns the gap into whole packs you can actually buy. Free to use at go-prepd.vercel.app.
#mealplanning #pantrycooking #groceryshopping #foodwaste #prepd
