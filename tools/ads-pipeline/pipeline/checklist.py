"""Accuracy gate: every spoken line and caption needs a real source.

Sources point at a real guest-mode app capture (PNG plus sidecar written by
capture_prepd.py), a real control name, a repo fact, or a real footage file.
The gate reads the sidecar text boxes that were on screen inside the shot's
crop and rejects claims the screen did not show.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

from .config import LIVE_APP_URL, REPO_ROOT
from . import text as T

VISIBLE_EPS = 0.25  # share of the text box that must sit inside the crop


def _norm(s: str) -> str:
    s = s.replace("\u2019", "'").replace("\u2018", "'").replace("\u00a0", " ")
    s = s.lower()
    # keep words, numbers, %, /, and middle dots out; collapse spaces
    s = re.sub(r"[^a-z0-9%./]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def region_elements(sidecar: dict, crop: dict | None) -> list[dict]:
    """Text boxes visible inside a crop rect (capture pixels)."""
    els = sidecar.get("text_elements", [])
    if not crop:
        return list(els)
    cx, cy, cw, ch = float(crop["x"]), float(crop["y"]), float(crop["w"]), float(crop["h"])
    out = []
    for e in els:
        ex, ey, ew, eh = float(e["x"]), float(e["y"]), float(e["w"]), float(e["h"])
        ix0, iy0 = max(cx, ex), max(cy, ey)
        ix1, iy1 = min(cx + cw, ex + ew), min(cy + ch, ey + eh)
        if ix1 <= ix0 or iy1 <= iy0:
            continue
        inter = (ix1 - ix0) * (iy1 - iy0)
        area = max(1.0, ew * eh)
        if inter / area >= VISIBLE_EPS:
            out.append(e)
    return out


def region_text(sidecar: dict, crop: dict | None) -> str:
    return " | ".join(e["text"] for e in region_elements(sidecar, crop))


def _load_sidecar(capture: Path) -> dict | None:
    sc = capture.with_suffix(".json")
    if not sc.exists():
        return None
    try:
        return json.loads(sc.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        return None


def run_accuracy_gate(tl: dict, checklist_path: Path | None = None, end_card: dict | None = None) -> dict:
    base = Path(tl["_base_dir"])
    if checklist_path is None:
        checklist_path = (base / (tl.get("checklist") or "checklist.json")).resolve()
    failures: list[str] = []
    notes: list[str] = []
    rows: list[dict] = []

    if not checklist_path.exists():
        return {"pass": False, "failures": [f"checklist file is required: {checklist_path}"],
                "notes": [], "rows": [], "path": str(checklist_path)}

    try:
        cl = json.loads(checklist_path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        return {"pass": False, "failures": [f"checklist is not valid JSON: {exc}"],
                "notes": [], "rows": [], "path": str(checklist_path)}

    if cl.get("ad_id") != tl["id"]:
        failures.append(f"checklist ad_id {cl.get('ad_id')!r} does not match timeline id {tl['id']!r}")

    sources = {s["id"]: s for s in cl.get("sources", []) if "id" in s}
    claims = cl.get("claims", [])
    shots = {s["id"]: s for s in tl["shots"]}

    # 1. Every caption and voice line must have a claim with the same text.
    claim_keys = {(c.get("shot"), c.get("type"), T.clean_text(c.get("text", ""))): c for c in claims}
    required: list[tuple[str, str, str]] = []
    for s in tl["shots"]:
        if s.get("caption"):
            required.append((s["id"], "caption", T.clean_text(s["caption"])))
        if s.get("voice"):
            required.append((s["id"], "voice", T.clean_text(s["voice"])))
    for shot_id, ctype, text in required:
        c = claim_keys.get((shot_id, ctype, text))
        if not c:
            # allow a global claim "*" with the same text
            c = claim_keys.get(("*", ctype, text))
        if not c:
            failures.append(f"missing checklist claim for {shot_id} {ctype}: {text!r}")
            rows.append({"shot": shot_id, "type": ctype, "text": text, "source": "", "pass": False,
                         "detail": "no claim in checklist"})
            continue
        rows.append({"shot": shot_id, "type": ctype, "text": text, "source": c.get("source", ""),
                     "pass": True, "detail": ""})

    # 2. No orphan or invented claims. End-card claims must match real end-card
    # text; control claims must point at an app_control source.
    required_set = {(r[0], r[1], r[2]) for r in required}
    end_text = " ".join(filter(None, [
        (end_card or {}).get("ask", ""), (end_card or {}).get("cta", ""), (end_card or {}).get("url", ""),
    ]))
    end_norm = _norm(end_text)
    for c in claims:
        key = (c.get("shot"), c.get("type"), T.clean_text(c.get("text", "")))
        ctype = c.get("type")
        src_kind = (sources.get(c.get("source")) or {}).get("kind")
        if key in required_set:
            pass
        elif ctype == "end_card":
            if not end_card:
                failures.append(f"checklist claim {c.get('id')}: end card claim but the timeline has no end card")
            elif _norm(c.get("text", "")) not in end_norm:
                failures.append(f"checklist claim {c.get('id')}: {c.get('text')!r} is not on the end card")
        elif ctype == "control" and c.get("shot") == "*" and src_kind == "app_control":
            pass
        else:
            failures.append(f"checklist claim {c.get('id')} does not match any shot {c.get('type')}: {c.get('text')!r}")
        if c.get("shot") not in shots and c.get("shot") != "*":
            failures.append(f"checklist claim {c.get('id')} points at unknown shot {c.get('shot')!r}")

    # 3. Validate every source (only sources that are referenced matter, but a
    # broken source in the file is listed too).
    source_ok: dict[str, bool] = {}
    sessions: dict[str, list[str]] = {}
    for sid, src in sources.items():
        kind = src.get("kind")
        ok = True
        detail = ""
        if kind == "app_screen":
            cap = (base / src.get("capture", "")).resolve()
            if not cap.exists():
                ok, detail = False, f"capture file missing: {src.get('capture')}"
            else:
                sc = _load_sidecar(cap)
                if not sc:
                    ok, detail = False, "sidecar JSON missing (capture must come from capture_prepd.py)"
                else:
                    if sc.get("guest_mode") is not True:
                        ok, detail = False, "capture is not marked guest_mode"
                    elif sc.get("account_created"):
                        ok, detail = False, "capture created an account"
                    elif not str(sc.get("url", "")).startswith(LIVE_APP_URL):
                        ok, detail = False, f"capture url is not the live app: {sc.get('url')}"
                    else:
                        sessions.setdefault(sid, []).append(sc.get("session_id", "missing"))
                if ok and src.get("allow_session_change"):
                    sessions[sid] = []
        elif kind == "app_control":
            cap = (base / src.get("capture", "")).resolve()
            sc = _load_sidecar(cap) if cap.exists() else None
            if not sc:
                ok, detail = False, f"capture or sidecar missing: {src.get('capture')}"
            else:
                if sc.get("guest_mode") is not True or not str(sc.get("url", "")).startswith(LIVE_APP_URL):
                    ok, detail = False, "capture is not a live guest-mode capture"
                labels = [c.get("label", "") for c in sc.get("controls", [])]
                want = src.get("control")
                if want and not any(_norm(want) == _norm(l) for l in labels):
                    ok, detail = False, f"control {want!r} not found on screen (saw: {labels[:8]})"
                else:
                    sessions.setdefault(sid, []).append(sc.get("session_id", "missing"))
        elif kind == "app_fact":
            repo_file = src.get("repo_file")
            if not repo_file:
                ok, detail = False, "app_fact needs repo_file"
            else:
                fp = (REPO_ROOT / repo_file).resolve()
                if not fp.exists() or REPO_ROOT.resolve() not in fp.parents:
                    ok, detail = False, f"repo_file not found: {repo_file}"
                else:
                    body = fp.read_text(encoding="utf-8", errors="ignore")
                    for needle in src.get("contains_all", []):
                        if needle not in body:
                            ok, detail = False, f"{repo_file} does not contain {needle!r}"
                    if src.get("contains") and src["contains"] not in body:
                        ok, detail = False, f"{repo_file} does not contain {src['contains']!r}"
                    if src.get("contains_any") and not any(n in body for n in src["contains_any"]):
                        ok, detail = False, f"{repo_file} contains none of {src['contains_any']}"
                    # a cumin jar fact must be the same line as the ingredient
                    if ok and src.get("contains_all"):
                        lines = body.splitlines()
                        if not any(all(n in ln for n in src["contains_all"]) for ln in lines):
                            ok, detail = False, f"{repo_file}: the quoted facts are not on the same line"
        elif kind == "footage":
            clip = (base / src.get("path", "")).resolve()
            if not clip.exists():
                ok, detail = False, f"footage file missing: {src.get('path')}"
            elif not src.get("license"):
                ok, detail = False, "footage needs a license note (real or AI b-roll that looks real)"
        elif kind == "brand":
            evidence = src.get("repo_file")
            if not evidence or not (REPO_ROOT / evidence).exists():
                ok, detail = False, f"brand source needs a repo_file that exists: {evidence}"
        else:
            ok, detail = False, f"unknown source kind {kind!r}"
        source_ok[sid] = ok
        if not ok:
            failures.append(f"source {sid}: {detail}")

    # 4. One guest session per ad: counts cannot change because two sessions were cut together.
    all_sessions = set()
    for sid, vals in sessions.items():
        all_sessions.update(v for v in vals if v and v != "missing")
    if len(all_sessions) > 1:
        failures.append(f"app captures come from {len(all_sessions)} different guest sessions: {sorted(all_sessions)}")
    elif any(v == "missing" for vals in sessions.values() for v in vals):
        failures.append("an app capture has no session_id")

    # 5. Per-claim screen evidence.
    for c in claims:
        cid = c.get("id", "?")
        sid = c.get("source")
        if sid not in sources:
            failures.append(f"claim {cid}: source {sid!r} is not defined")
            continue
        if not source_ok.get(sid, False):
            continue
        src = sources[sid]
        shot = shots.get(c.get("shot"))
        crop = shot.get("crop") if shot else None
        if src.get("kind") in ("app_screen", "app_control") and src.get("crop"):
            crop = src["crop"]
        want_texts = c.get("screen_text") or src.get("screen_text") or []
        if src.get("kind") in ("app_screen", "app_control"):
            cap = (base / src.get("capture", "")).resolve()
            sc = _load_sidecar(cap)
            rtext = _norm(region_text(sc, crop))
            # banned broken app strings anywhere in the region (or the whole sidecar if no crop)
            all_regional = region_elements(sc, crop)
            for e in all_regional:
                hits = T.banned_hits(e["text"])
                if any("broken app string" in h["reason"] for h in hits):
                    failures.append(f"claim {cid}: broken app string on screen: {e['text']!r}")
            if src.get("kind") == "app_control":
                labels = [_norm(x.get("label", "")) for x in sc.get("controls", [])]
                if not any(_norm(src.get("control", "")) in l for l in labels):
                    failures.append(f"claim {cid}: control {src.get('control')!r} not visible")
            for wt in want_texts:
                # every screen_text entry must be a real app string, not a broken one
                if T.banned_hits(wt):
                    failures.append(f"claim {cid}: screen_text {wt!r} is banned: {T.banned_hits(wt)}")
                if _norm(wt) not in rtext:
                    failures.append(f"claim {cid}: screen text {wt!r} is not visible in the {c.get('shot')} crop of {src.get('capture')}")
            for absent in c.get("screen_absent", []) + src.get("screen_absent", []):
                if _norm(absent) and _norm(absent) in rtext:
                    failures.append(f"claim {cid}: screen text {absent!r} must NOT appear in the crop but does")
            if src.get("kind") == "app_screen" and not want_texts and not c.get("screen_absent") and not src.get("screen_absent"):
                failures.append(f"claim {cid}: app screen claim needs screen_text or screen_absent")

    # 6. Spelling of authored claims (not real app text).
    allow = load_allowlist()
    for c in claims:
        if c.get("type") in ("caption", "voice", "end_card"):
            bad = misspelled(c.get("text", ""), allow)
            if bad:
                failures.append(f"claim {c.get('id')}: misspelled words: {bad}")

    return {
        "pass": not failures,
        "failures": failures,
        "notes": notes,
        "rows": rows,
        "path": str(checklist_path),
        "sources_checked": len(sources),
        "claims_checked": len(claims),
        "sessions": sorted(all_sessions),
    }


_ALLOW_CACHE = None


def load_allowlist() -> set[str]:
    global _ALLOW_CACHE
    if _ALLOW_CACHE is None:
        p = Path(__file__).resolve().parents[1] / "assets" / "allowlist.txt"
        words = set()
        if p.exists():
            for line in p.read_text(encoding="utf-8").splitlines():
                line = line.strip().lower()
                if line and not line.startswith("#"):
                    words.add(line)
        _ALLOW_CACHE = words
    return _ALLOW_CACHE


_DICT_CACHE = None


def load_dictionary() -> set[str]:
    global _DICT_CACHE
    if _DICT_CACHE is None:
        p = Path(__file__).resolve().parents[1] / "assets" / "dictionary.txt"
        if not p.exists():
            # First run in a fresh clone: fetch the free 10k word list once.
            try:
                import urllib.request
                url = ("https://raw.githubusercontent.com/first20hours/google-10000-english/master/"
                       "google-10000-english-no-secrets.txt")
                req = urllib.request.Request(url, headers={"User-Agent": "ads-pipeline"})
                with urllib.request.urlopen(req, timeout=60) as r:
                    p.write_bytes(r.read())
            except Exception as exc:
                raise RuntimeError(
                    f"spelling dictionary missing at {p} and download failed ({exc}); "
                    "run python3 tools/ads-pipeline/fetch_assets.py once with network access"
                ) from exc
        _DICT_CACHE = {w.strip().lower() for w in p.read_text(encoding="utf-8").splitlines() if w.strip()}
    return _DICT_CACHE


def _known(word: str, allow: set[str], dictionary: set[str]) -> bool:
    w = word.lower()
    if w in dictionary or w in allow:
        return True
    # simple inflections
    for suf, cut in (("'s", 2), ("s", 1), ("es", 2), ("ed", 2), ("ing", 3), ("ly", 2)):
        if w.endswith(suf) and len(w) > len(suf) + 1:
            stem = w[:-cut] if suf != "es" else w[:-2]
            if stem in dictionary or stem in allow:
                return True
            if suf == "es" and w[:-1] in dictionary:
                return True
    return False


def misspelled(text: str, allow: set[str] | None = None) -> list[str]:
    allow = allow if allow is not None else load_allowlist()
    dictionary = load_dictionary()
    bad = []
    for tok in re.findall(r"[A-Za-z][A-Za-z'’-]*", str(text)):
        for part in re.split(r"[-’']", tok):
            part = part.strip("'")
            if not part or len(part) <= 1:
                continue
            if part.isupper():
                continue  # CTA word such as PLAN
            if not _known(part, allow, dictionary):
                bad.append(part)
    return sorted(set(bad))
