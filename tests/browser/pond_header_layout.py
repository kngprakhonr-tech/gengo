"""Durable cross-browser layout regression test for the KeroPond header.

Verifies real DOM geometry (not just viewport width or class names) across
Thai and English, zero and multi-digit totals, 100%/150%/200% root font scaling,
narrow/mobile viewports (320, 375, 390, 430), and keyboard open/close focus
restoration on the Wardrobe sheet.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

from playwright.sync_api import sync_playwright

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")


DEFAULT_ENGINES = ["chromium", "firefox", "webkit"]
ZERO_CASES = [
    (320, 568, [100, 150, 200]),
    (375, 812, [100, 150, 200]),
    (390, 844, [100, 200]),
    (430, 932, [100, 200]),
]
MULTI_CASES = [
    (320, 568, [100, 150, 200]),
    (375, 812, [100, 150, 200]),
]

KEY_SHOT_KEYS = {
    "th-zero-320-100",
    "th-zero-320-150",
    "th-zero-320-200",
    "th-zero-375-100",
    "th-zero-375-150",
    "th-zero-375-200",
    "en-zero-320-200",
    "en-zero-375-200",
    "th-multi-320-200",
    "en-multi-320-200",
}

REAL_SIGN_IDS = ["hello", "thank-you", "water", "father", "mother", "sorry"]


def build_seed_script(lang: str, multi_digit: bool) -> str:
    settings = {
        "uiLanguage": lang,
        "dailyGoalMinutes": 5,
        "defaultSlowVideo": False,
        "largeText": False,
        "reducedMotionOverride": False,
        "compactCompanion": False,
        "dailyReminder": True,
    }
    if multi_digit:
        blossom_ids = REAL_SIGN_IDS + [f"blossom-{i}" for i in range(1, 24 - len(REAL_SIGN_IDS) + 1)]
        blossoms = [
            {
                "key": f"thsl:{sid}",
                "system": "thsl",
                "signId": sid,
                "bloomedDay": "2026-12-22",
            }
            for sid in blossom_ids
        ]
        saved = [f"thsl:{sid}" for sid in REAL_SIGN_IDS[:3]] + [
            f"thsl:seed-{i}" for i in range(1, 126)
        ]
        companion = {
            "version": 1,
            "saved": saved,
            "recent": [],
            "review": {},
            "studySecondsByDay": {},
            "observedStudyDays": [],
            "bestVerifiedStreak": 0,
            "unlocked": ["hat-lily", "leaf-scarf", "bg-pond"],
            "equipped": {
                "headwear": "hat-lily",
                "scarf": "leaf-scarf",
                "pin": None,
                "background": "bg-pond",
            },
            "blossoms": blossoms,
            "rewardEvents": [],
            "resume": {},
            "snackCount": 0,
            "waterCount": 0,
            "firstTryCompleted": False,
        }
        companion_js = json.dumps(companion, ensure_ascii=False)
    else:
        companion_js = "null"

    settings_js = json.dumps(settings, ensure_ascii=False)
    return f"""
        if (!sessionStorage.getItem('ks_pond_seeded')) {{
            localStorage.setItem('kerosign_onboarding_done_v1', '1');
            localStorage.setItem('kerosign_settings_v1', {json.dumps(settings_js)});
            if ({companion_js} !== null) {{
                localStorage.setItem('kerosign_companion_v1:guest', {json.dumps(companion_js if multi_digit else "")});
            }} else {{
                localStorage.removeItem('kerosign_companion_v1:guest');
            }}
            sessionStorage.setItem('ks_pond_seeded', '1');
        }}
    """


def measure_header(heading) -> dict[str, Any]:
    return heading.evaluate(
        """(h) => {
            const textBlock = h.parentElement;
            const row = textBlock.parentElement;
            const p = textBlock.querySelector('p');
            const btn = row.querySelector('button');
            const frame = document.getElementById('ks-app-frame');
            const hStyle = getComputedStyle(h);
            const pStyle = p ? getComputedStyle(p) : null;
            const fontSize = parseFloat(hStyle.fontSize) || 16;
            const rawLh = parseFloat(hStyle.lineHeight);
            const lineHeight = Number.isFinite(rawLh) ? rawLh : fontSize * 1.375;

            const range = document.createRange();
            range.selectNodeContents(h);
            const rawRects = Array.from(range.getClientRects()).filter(
                (r) => r.width > 0.5 && r.height > 0.5
            );
            const lineCenters = [];
            for (const r of rawRects) {
                const cy = (r.top + r.bottom) / 2;
                if (!lineCenters.some((c) => Math.abs(c - cy) <= lineHeight * 0.5)) {
                    lineCenters.push(cy);
                }
            }

            const hRect = h.getBoundingClientRect();
            const pRect = p ? p.getBoundingClientRect() : null;
            const textRect = textBlock.getBoundingClientRect();
            const rowRect = row.getBoundingClientRect();
            const btnRect = btn ? btn.getBoundingClientRect() : null;
            const frameRect = frame ? frame.getBoundingClientRect() : null;

            return {
                docScrollWidth: document.documentElement.scrollWidth,
                docClientWidth: document.documentElement.clientWidth,
                frameWidth: frameRect ? frameRect.width : null,
                hText: h.innerText,
                pText: p ? p.innerText : '',
                textBlockText: textBlock.innerText,
                hTextOverflow: hStyle.textOverflow,
                pTextOverflow: pStyle ? pStyle.textOverflow : '',
                hFontSize: fontSize,
                hLineHeight: lineHeight,
                hVisualLines: lineCenters.length,
                hClientWidth: h.clientWidth,
                hScrollWidth: h.scrollWidth,
                hClientHeight: h.clientHeight,
                hRect: { left: hRect.left, right: hRect.right, top: hRect.top, bottom: hRect.bottom },
                pClientWidth: p ? p.clientWidth : null,
                pScrollWidth: p ? p.scrollWidth : null,
                pClientHeight: p ? p.clientHeight : null,
                pRect: pRect ? { left: pRect.left, right: pRect.right, top: pRect.top, bottom: pRect.bottom } : null,
                textClientWidth: textBlock.clientWidth,
                textScrollWidth: textBlock.scrollWidth,
                textClientHeight: textBlock.clientHeight,
                textRect: { left: textRect.left, right: textRect.right, top: textRect.top, bottom: textRect.bottom },
                rowClientWidth: row.clientWidth,
                rowClientHeight: row.clientHeight,
                rowRect: { left: rowRect.left, right: rowRect.right, top: rowRect.top, bottom: rowRect.bottom },
                btnClientWidth: btn ? btn.clientWidth : null,
                btnScrollWidth: btn ? btn.scrollWidth : null,
                btnClientHeight: btn ? btn.clientHeight : null,
                btnRect: btnRect ? { left: btnRect.left, right: btnRect.right, top: btnRect.top, bottom: btnRect.bottom } : null,
            };
        }"""
    )


def validate_case(
    engine: str,
    lang: str,
    dataset: str,
    width: int,
    height: int,
    scale: int,
    m: dict[str, Any],
    base_font_size: float,
    expected_heading: str,
    expected_counts: tuple[str, str],
) -> list[str]:
    label = f"[{engine} {lang} {dataset} {width}x{height} @{scale}%]"
    errs: list[str] = []

    def check(cond: bool, msg: str) -> None:
        if not cond:
            errs.append(f"{label} {msg}")

    check(
        m["docScrollWidth"] <= m["docClientWidth"] + 1,
        f"horizontal overflow doc {m['docScrollWidth']} > {m['docClientWidth']}",
    )
    check(
        m["frameWidth"] is not None and m["frameWidth"] <= 430.5,
        f"#ks-app-frame width {m['frameWidth']} > 430.5",
    )
    check(expected_heading in m["textBlockText"], f"heading '{expected_heading}' missing in '{m['textBlockText']}'")
    for token in expected_counts:
        check(token in m["pText"], f"count '{token}' missing in '{m['pText']}'")

    check(m["hTextOverflow"] != "ellipsis", f"h2 textOverflow is {m['hTextOverflow']}")
    check(m["pTextOverflow"] != "ellipsis", f"p textOverflow is {m['pTextOverflow']}")

    check(m["hScrollWidth"] <= m["hClientWidth"] + 1, f"h2 clipped scrollWidth={m['hScrollWidth']} > clientWidth={m['hClientWidth']}")
    check(m["pScrollWidth"] <= m["pClientWidth"] + 1, f"p clipped scrollWidth={m['pScrollWidth']} > clientWidth={m['pClientWidth']}")
    check(m["textScrollWidth"] <= m["textClientWidth"] + 1, f"textBlock clipped scrollWidth={m['textScrollWidth']} > clientWidth={m['textClientWidth']}")
    check(m["btnScrollWidth"] <= m["btnClientWidth"] + 1, f"btn clipped scrollWidth={m['btnScrollWidth']} > clientWidth={m['btnClientWidth']}")
    check(m["textRect"]["right"] <= m["rowRect"]["right"] + 1, f"textBlock overflows row right {m['textRect']['right']:.1f} > {m['rowRect']['right']:.1f}")
    check(m["btnRect"]["right"] <= m["rowRect"]["right"] + 1, f"btn overflows row right {m['btnRect']['right']:.1f} > {m['rowRect']['right']:.1f}")

    non_overlapping = (
        m["btnRect"]["left"] >= m["textRect"]["right"] - 1
        or m["btnRect"]["top"] >= m["textRect"]["bottom"] - 1
    )
    check(non_overlapping, f"textBlock overlaps wardrobe button text={m['textRect']} btn={m['btnRect']}")

    if scale == 150:
        check(m["hFontSize"] >= base_font_size * 1.45, f"h2 fontSize {m['hFontSize']} did not scale 150% from {base_font_size}")
    elif scale == 200:
        check(m["hFontSize"] >= base_font_size * 1.9, f"h2 fontSize {m['hFontSize']} did not scale 200% from {base_font_size}")

    needs_full_row = (
        (width in (320, 375) and scale in (150, 200))
        or (width == 320 and scale == 100)
        or (width in (390, 430) and scale == 200)
    )
    if needs_full_row:
        check(
            m["textClientWidth"] >= m["rowClientWidth"] - 2,
            f"textBlock width {m['textClientWidth']} < row width {m['rowClientWidth']}",
        )
        check(
            m["hClientWidth"] >= m["rowClientWidth"] - 2,
            f"h2 width {m['hClientWidth']} < row width {m['rowClientWidth']}",
        )
        check(
            m["btnRect"]["top"] >= m["textRect"]["bottom"] - 1,
            f"wardrobe button top {m['btnRect']['top']:.1f} < textBlock bottom {m['textRect']['bottom']:.1f}",
        )

    if width in (320, 375) and scale == 200:
        check(m["hClientWidth"] >= 240, f"h2 width {m['hClientWidth']} < 240 at 200%")
        check(m["hVisualLines"] <= 2, f"h2 visual lines {m['hVisualLines']} > 2 at 200%")
        check(
            m["hClientHeight"] <= m["hLineHeight"] * 2.5,
            f"h2 height {m['hClientHeight']} > 2.5 * lineHeight ({m['hLineHeight']:.1f})",
        )
        check(
            m["textClientHeight"] <= 280,
            f"textBlock height {m['textClientHeight']} > 280 at 200%",
        )
    elif scale in (100, 150):
        check(m["hClientWidth"] >= 165, f"h2 width {m['hClientWidth']} < 165 at {scale}%")
        check(m["hVisualLines"] <= 2, f"h2 visual lines {m['hVisualLines']} > 2 at {scale}%")

    return errs


def run_wardrobe_focus_check(browser, url: str, engine: str) -> tuple[dict[str, Any], list[str]]:
    errs: list[str] = []
    pageerrors: list[str] = []
    console_errors: list[str] = []

    context = browser.new_context(viewport={"width": 320, "height": 568}, has_touch=True, locale="th-TH")
    page = context.new_page()
    page.set_default_timeout(10000)
    page.on("pageerror", lambda e: pageerrors.append(str(e)))
    page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
    page.add_init_script(build_seed_script("th", False))
    page.goto(url, wait_until="domcontentloaded", timeout=15000)
    page.locator("nav").get_by_role("button", name="ฉัน", exact=True).click()
    page.evaluate("() => document.documentElement.style.setProperty('font-size', '200%', 'important')")
    heading = page.get_by_role("heading", name="สระบัวของเคโระ").first
    heading.wait_for(state="visible")
    heading.scroll_into_view_if_needed()
    heading.evaluate("h => h.scrollIntoView({ block: 'start' })")
    page.wait_for_timeout(300)

    row = heading.locator("xpath=../..")
    wardrobe_btn = row.locator("button").first
    wardrobe_btn.focus()
    focused_before = page.evaluate(
        "() => document.activeElement ? document.activeElement.innerText.trim() : ''"
    )
    if "ตู้เสื้อผ้าเคโระ" not in focused_before:
        errs.append(f"[{engine} wardrobe-focus] failed to focus wardrobe button before Enter (got '{focused_before}')")

    page.keyboard.press("Enter")
    dialog = page.locator('[role="dialog"]').first
    dialog.wait_for(state="visible", timeout=10000)
    page.wait_for_timeout(120)

    dialog_info = page.evaluate(
        """() => {
            const frame = document.getElementById('ks-app-frame');
            const portal = document.getElementById('ks-portal-root');
            const dlg = document.querySelector('[role="dialog"]');
            return {
                inPortal: Boolean(portal && dlg && portal.contains(dlg)),
                inFrame: Boolean(frame && dlg && frame.contains(dlg)),
                focusInsideDialog: Boolean(dlg && dlg.contains(document.activeElement)),
                activeTag: document.activeElement ? document.activeElement.tagName : null,
            };
        }"""
    )
    if not (dialog_info["inPortal"] and dialog_info["inFrame"]):
        errs.append(f"[{engine} wardrobe-focus] dialog not contained in #ks-portal-root inside #ks-app-frame: {dialog_info}")
    if not dialog_info["focusInsideDialog"]:
        errs.append(f"[{engine} wardrobe-focus] focus did not move inside dialog: {dialog_info}")

    page.keyboard.press("Escape")
    dialog.wait_for(state="hidden", timeout=5000)
    page.wait_for_timeout(250)

    restored = page.evaluate(
        """() => {
            const h = Array.from(document.querySelectorAll('h2')).find(el => el.innerText.includes('สระบัวของเคโระ'));
            const btn = h ? h.parentElement.parentElement.querySelector('button') : null;
            return {
                exactMatch: Boolean(btn && document.activeElement === btn),
                activeTag: document.activeElement ? document.activeElement.tagName : null,
                activeText: document.activeElement ? (document.activeElement.innerText || '').trim() : '',
            };
        }"""
    )
    if not restored["exactMatch"]:
        errs.append(f"[{engine} wardrobe-focus] focus did not restore to wardrobe button after Escape: {restored}")

    if pageerrors:
        errs.append(f"[{engine} wardrobe-focus] pageerrors: {pageerrors}")
    if console_errors:
        errs.append(f"[{engine} wardrobe-focus] console.error: {console_errors}")

    context.close()
    return {"dialog": dialog_info, "restored": restored, "pageerrors": pageerrors, "consoleErrors": console_errors}, errs


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://localhost:4173")
    parser.add_argument("--engines", default=",".join(DEFAULT_ENGINES))
    parser.add_argument("--shots-dir", default="")
    parser.add_argument("--json-out", default="")
    args = parser.parse_args()

    engines = [e.strip() for e in args.engines.split(",") if e.strip()]
    shots_dir = Path(args.shots_dir) if args.shots_dir else None
    if shots_dir:
        shots_dir.mkdir(parents=True, exist_ok=True)

    all_errors: list[str] = []
    report: dict[str, Any] = {"url": args.url, "engines": {}}

    with sync_playwright() as pw:
        for engine in engines:
            browser = getattr(pw, engine).launch()
            engine_data: dict[str, Any] = {"cases": [], "wardrobeFocus": None}
            try:
                for lang, tab_name, heading_name in [
                    ("th", "ฉัน", "สระบัวของเคโระ"),
                    ("en", "Profile", "Kero's Pond"),
                ]:
                    for dataset, multi_digit, matrix, expected_counts in [
                        ("zero", False, ZERO_CASES, ("0", "0")),
                        ("multi", True, MULTI_CASES, ("24", "128")),
                    ]:
                        pageerrors: list[str] = []
                        console_errors: list[str] = []
                        context = browser.new_context(
                            viewport={"width": 320, "height": 568},
                            has_touch=True,
                            locale="th-TH" if lang == "th" else "en-US",
                        )
                        page = context.new_page()
                        page.set_default_timeout(10000)
                        page.on("pageerror", lambda e, pe=pageerrors: pe.append(str(e)))
                        page.on(
                            "console",
                            lambda msg, ce=console_errors: ce.append(msg.text) if msg.type == "error" else None,
                        )
                        page.add_init_script(build_seed_script(lang, multi_digit))
                        page.goto(args.url, wait_until="domcontentloaded", timeout=15000)
                        page.locator("nav").get_by_role("button", name=tab_name, exact=True).click()
                        heading = page.get_by_role("heading", name=heading_name).first
                        heading.wait_for(state="visible", timeout=10000)

                        for width, height, scales in matrix:
                            page.set_viewport_size({"width": width, "height": height})
                            base_font_size = 16.0
                            for scale in scales:
                                page.evaluate(
                                    "n => document.documentElement.style.setProperty('font-size', n + '%', 'important')",
                                    scale,
                                )
                                page.wait_for_timeout(300)
                                heading.evaluate("h => h.scrollIntoView({ block: 'start' })")
                                page.wait_for_timeout(150)

                                m = measure_header(heading)
                                if scale == 100:
                                    base_font_size = m["hFontSize"]

                                shot_key = f"{lang}-{dataset}-{width}-{scale}"
                                if shots_dir and shot_key in KEY_SHOT_KEYS:
                                    page.screenshot(path=shots_dir / f"{engine}-{shot_key}.png")

                                case_errs = validate_case(
                                    engine,
                                    lang,
                                    dataset,
                                    width,
                                    height,
                                    scale,
                                    m,
                                    base_font_size,
                                    heading_name,
                                    expected_counts,
                                )
                                all_errors.extend(case_errs)
                                engine_data["cases"].append(
                                    {
                                        "key": shot_key,
                                        "lang": lang,
                                        "dataset": dataset,
                                        "width": width,
                                        "height": height,
                                        "scale": scale,
                                        "metrics": m,
                                        "errors": case_errs,
                                    }
                                )
                                status = "PASS" if not case_errs else "FAIL"
                                print(
                                    f"{status} {engine} {shot_key} "
                                    f"hW={m['hClientWidth']} hSW={m['hScrollWidth']} hH={m['hClientHeight']} "
                                    f"lines={m['hVisualLines']} textW={m['textClientWidth']} textH={m['textClientHeight']} "
                                    f"rowW={m['rowClientWidth']} btnTop={m['btnRect']['top']:.1f} textBot={m['textRect']['bottom']:.1f}"
                                )

                        if pageerrors:
                            all_errors.append(f"[{engine} {lang} {dataset}] pageerrors: {pageerrors}")
                        if console_errors:
                            all_errors.append(f"[{engine} {lang} {dataset}] console.error: {console_errors}")
                        context.close()

                focus_res, focus_errs = run_wardrobe_focus_check(browser, args.url, engine)
                engine_data["wardrobeFocus"] = focus_res
                all_errors.extend(focus_errs)
                print(
                    f"{'PASS' if not focus_errs else 'FAIL'} {engine} wardrobe-focus "
                    f"inPortal={focus_res['dialog']['inPortal']} inFrame={focus_res['dialog']['inFrame']} "
                    f"focusIn={focus_res['dialog']['focusInsideDialog']} restored={focus_res['restored']['exactMatch']}"
                )
            finally:
                browser.close()
            report["engines"][engine] = engine_data

    report["errorCount"] = len(all_errors)
    report["errors"] = all_errors

    if args.json_out:
        out_path = Path(args.json_out)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")

    if all_errors:
        print(f"\nFAILED with {len(all_errors)} assertion error(s):")
        for e in all_errors:
            print("  -", e)
        return 1

    print("\nALL POND HEADER LAYOUT REGRESSION CHECKS PASSED.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
