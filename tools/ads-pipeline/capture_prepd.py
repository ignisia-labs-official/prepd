#!/usr/bin/env python3
"""Capture real Prepd guest-mode screens for an ad.

The script drives the live app at https://go-prepd.vercel.app in a fresh
browser context, never creates an account (guest mode), performs real taps and
typing, and saves one PNG per screen plus a JSON sidecar with the exact text
and control boxes that were on screen at that moment. The accuracy gate reads
those sidecars, so a caption can only claim what the real screen showed.

Usage:
  python3 tools/ads-pipeline/capture_prepd.py --scenario cumin-third-jar --out tools/ads-pipeline/examples/cumin-third-jar/captures
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import sys
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

LIVE_URL = "https://go-prepd.vercel.app"
VIEWPORT = {"width": 390, "height": 844}
DSF = 2  # 780 x 1688 screenshots (2x of a phone screen)

TEXT_JS = r"""
(dsf) => {
  const out = [];
  const seen = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
    if (!text) continue;
    const el = node.parentElement;
    if (!el) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const rect = range.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) continue;
    // Drop text that is fully covered by a sheet or dialog.
    const cx = Math.min(window.innerWidth - 1, Math.max(0, rect.left + rect.width / 2));
    const cy = Math.min(window.innerHeight - 1, Math.max(0, rect.top + rect.height / 2));
    const topEl = document.elementFromPoint(cx, cy);
    let occluded = true;
    if (topEl) {
      if (el === topEl || el.contains(topEl) || topEl.contains(el)) occluded = false;
    }
    if (occluded) continue;
    const key = [text, Math.round(rect.left), Math.round(rect.top)].join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      text,
      tag: el.tagName.toLowerCase(),
      x: Math.round(rect.left * dsf),
      y: Math.round(rect.top * dsf),
      w: Math.round(rect.width * dsf),
      h: Math.round(rect.height * dsf),
    });
  }
  return out;
}
"""

CONTROLS_JS = r"""
(dsf) => {
  const out = [];
  const els = document.querySelectorAll('button, a, input, select, textarea, [role=button]');
  for (const el of els) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    if (r.bottom < 0 || r.top > window.innerHeight) continue;
    const cx = Math.min(window.innerWidth - 1, Math.max(0, r.left + r.width / 2));
    const cy = Math.min(window.innerHeight - 1, Math.max(0, r.top + r.height / 2));
    const topEl = document.elementFromPoint(cx, cy);
    const covered = topEl && !(el === topEl || el.contains(topEl) || topEl.contains(el));
    if (covered) continue;
    const label = (el.innerText || el.getAttribute('aria-label') || el.getAttribute('placeholder') || '').replace(/\s+/g, ' ').trim();
    out.push({
      tag: el.tagName.toLowerCase(),
      id: el.id || '',
      label: label.slice(0, 80),
      x: Math.round(r.left * dsf), y: Math.round(r.top * dsf),
      w: Math.round(r.width * dsf), h: Math.round(r.height * dsf),
    });
  }
  return out;
}
"""


class Capture:
    def __init__(self, page, out_dir: Path, session_id: str):
        self.page = page
        self.out_dir = out_dir
        self.session_id = session_id
        self.out_dir.mkdir(parents=True, exist_ok=True)
        self.index = []

    def dismiss(self):
        pg = self.page
        for _ in range(6):
            acted = False
            for label in ("Got it", "Not now", "Skip"):
                loc = pg.locator("button:visible", has_text=label)
                if loc.count():
                    try:
                        loc.first.click(timeout=2500)
                        pg.wait_for_timeout(350)
                        acted = True
                        break
                    except Exception:
                        pass
            if not acted:
                break

    def snap(self, name: str, note: str = "") -> dict:
        pg = self.page
        pg.wait_for_timeout(250)
        png = self.out_dir / f"{name}.png"
        pg.screenshot(path=str(png), full_page=False)
        elements = pg.evaluate(TEXT_JS, DSF)
        controls = pg.evaluate(CONTROLS_JS, DSF)
        sidecar = {
            "capture": png.name,
            "url": pg.url,
            "app": "Prepd",
            "guest_mode": True,
            "account_created": False,
            "session_id": self.session_id,
            "captured_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
            "viewport": {**VIEWPORT, "device_scale_factor": DSF},
            "image_size": {"width": VIEWPORT["width"] * DSF, "height": VIEWPORT["height"] * DSF},
            "note": note,
            "text_elements": elements,
            "controls": controls,
        }
        (self.out_dir / f"{name}.json").write_text(json.dumps(sidecar, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        self.index.append({"capture": png.name, "note": note, "url": pg.url})
        print(f"  captured {png.name}: {len(elements)} text elements, {len(controls)} controls", flush=True)
        return sidecar


def enter_guest_mode(cap: Capture):
    pg = cap.page
    pg.goto(LIVE_URL, wait_until="domcontentloaded", timeout=60000)
    pg.wait_for_timeout(3000)
    for _ in range(10):
        start = pg.locator("button:visible", has_text="Start using Prepd")
        skip = pg.locator("button:visible", has_text="Skip")
        if start.count():
            start.first.click(); pg.wait_for_timeout(2500); break
        if skip.count():
            skip.first.click(); pg.wait_for_timeout(900)
    pg.wait_for_timeout(1200)
    cap.dismiss()
    cap.snap("guest_home", "Today screen in guest mode after Start using Prepd")


def scenario_cumin_third_jar(cap: Capture):
    """Pantry has 100 g cumin; Cumin rice needs 1 tsp; grocery adds no cumin."""
    pg = cap.page
    enter_guest_mode(cap)

    # 1. Add cumin 100 g to the pantry through the real Add to pantry sheet.
    pg.locator("nav button:visible", has_text="Pantry").first.click()
    pg.wait_for_timeout(900)
    cap.dismiss()
    pg.locator("button:visible", has_text="+").first.click()
    pg.wait_for_timeout(700)
    pg.fill("#nm", "cumin")
    pg.fill("#q", "100")
    pg.wait_for_timeout(250)
    pg.locator("button:visible", has_text="Add item").first.click()
    pg.wait_for_timeout(1300)
    cap.dismiss()
    pg.wait_for_timeout(500)
    cap.snap("pantry_cumin", "Pantry screen: cumin 100 g")

    # 2. Add the meal Cumin rice with real ingredients.
    pg.locator("nav button:visible", has_text="Plan").first.click()
    pg.wait_for_timeout(800)
    cap.dismiss()
    pg.locator("button:visible", has_text="Dinner").first.click()
    pg.wait_for_timeout(900)
    pg.fill("#nm", "Cumin rice")
    pg.fill("#tx", "1 cup rice\n1 tsp cumin\n1 tbsp oil\nhalf tsp salt")
    pg.locator("button:visible", has_text="Add meal").first.click()
    pg.wait_for_timeout(1800)
    cap.dismiss()
    pg.wait_for_timeout(600)
    cap.snap("plan_cumin_rice", "Today: Dinner Cumin rice planned")

    # 3. Open the meal sheet, then Open recipe (real controls).
    pg.locator("text=Cumin rice").first.click()
    pg.wait_for_timeout(1100)
    cap.dismiss()
    cap.snap("meal_sheet", "Cumin rice meal sheet: Open recipe, I ate this, Edit")
    pg.locator("button:visible", has_text="Open recipe").first.click()
    pg.wait_for_timeout(1500)
    cap.dismiss()
    pg.wait_for_timeout(400)
    cap.snap("recipe_cumin_rice", "Recipe: Ingredients Cumin 1 tsp, Add to meal plan")

    # 4. Close the recipe and meal sheets, then open Grocery.
    done = pg.locator("button:visible", has_text="Done")
    if done.count():
        done.first.click(timeout=4000)
        pg.wait_for_timeout(600)
    for _ in range(4):
        x = pg.locator("button:visible", has_text="✕")
        if x.count():
            x.last.click(timeout=4000)
            pg.wait_for_timeout(500)
        else:
            break
    pg.locator("nav button:visible", has_text="Grocery").first.click()
    pg.wait_for_timeout(1400)
    cap.dismiss()
    pg.wait_for_timeout(500)
    cap.snap("grocery_list", "Grocery: 3 to buy (rice, vegetable oil, salt), no cumin")
    return cap.index


SCENARIOS = {"cumin-third-jar": scenario_cumin_third_jar}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--scenario", default="cumin-third-jar", choices=sorted(SCENARIOS))
    ap.add_argument("--out", required=True, help="Capture output folder")
    args = ap.parse_args()

    # Local Chromium needs its shared libraries and a fontconfig file in this VM.
    if not os.environ.get("FONTCONFIG_FILE"):
        fc = ROOT / "assets" / "fonts.conf"
        if fc.exists():
            os.environ["FONTCONFIG_FILE"] = str(fc)
    if not os.environ.get("LD_LIBRARY_PATH") and Path("/tmp/sysroot/usr/lib/x86_64-linux-gnu").is_dir():
        os.environ["LD_LIBRARY_PATH"] = "/tmp/sysroot/usr/lib/x86_64-linux-gnu"

    from playwright.sync_api import sync_playwright

    out_dir = Path(args.out).resolve()
    session_id = uuid.uuid4().hex
    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"])
        ctx = browser.new_context(
            viewport=VIEWPORT, device_scale_factor=DSF, is_mobile=True, has_touch=True,
            user_agent=("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 "
                        "(KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36"),
        )
        page = ctx.new_page()
        page.set_default_timeout(12000)
        cap = Capture(page, out_dir, session_id)
        index = SCENARIOS[args.scenario](cap)
        browser.close()

    (out_dir / "captures_index.json").write_text(json.dumps({
        "scenario": args.scenario,
        "url": LIVE_URL,
        "guest_mode": True,
        "session_id": session_id,
        "captured_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "captures": index,
    }, indent=2) + "\n", encoding="utf-8")
    print(f"done: {len(index)} captures in {out_dir} (session {session_id})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
