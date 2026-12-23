"""Comprehensive KeroSign Phase 2 browser & Phase 1 regression verification suite.

Covers Chromium, Firefox, and WebKit; both dev and built preview URLs; all 8 viewports;
approved/mixed synthetic fixtures (isolated under qa:<mode>:* storage namespaces) and real
unreviewed catalog gating; all 7 Codex review fixes (P0-1..P0-3, P1-1..P1-4); delayed
review & date rollover; media stall/failure/offline; deliberate study timer; legacy
migration & storage recovery; 200% root text scaling + 2x browser zoom; Thai/English;
normal and reduced motion; keyboard focus restoration; axe-core accessibility scans; and
journey videos.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

from playwright.sync_api import Page, sync_playwright

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

VIEWPORTS = [
    (320, 568),
    (375, 812),
    (390, 844),
    (430, 932),
    (768, 1024),
    (820, 1180),
    (1024, 768),
    (1180, 820),
]

AXE_PATH = Path("node_modules/axe-core/axe.min.js")
BLANK_WEBM = Path("tests/browser/fixtures/blank.webm")
QA_APPROVED_NS = "qa:approved-synthetic:"
QA_MIXED_NS = "qa:mixed-synthetic:"


def seed_onboarding_done(
    lang: str = "th",
    reduced_motion: bool = False,
    large_text: bool = False,
    extra_ls: dict[str, str] | None = None,
    clear_first: bool = True,
) -> str:
    settings = json.dumps(
        {
            "uiLanguage": lang,
            "dailyGoalMinutes": 5,
            "defaultSlowVideo": False,
            "largeText": large_text,
            "reducedMotionOverride": reduced_motion,
            "compactCompanion": False,
            "dailyReminder": True,
        },
        ensure_ascii=False,
    )
    lines = ["if (!sessionStorage.getItem('ks_p2_seeded')) {"]
    if clear_first:
        lines.append("  localStorage.clear();")
    lines.append("  localStorage.setItem('kerosign_onboarding_done_v1', '1');")
    lines.append(f"  localStorage.setItem('kerosign_settings_v1', {json.dumps(settings)});")
    if extra_ls:
        for k, v in extra_ls.items():
            lines.append(f"  localStorage.setItem({json.dumps(k)}, {json.dumps(v)});")
    lines.append("  sessionStorage.setItem('ks_p2_seeded', '1');")
    lines.append("}")
    return "\n".join(lines)


def route_decodable_media(page: Page) -> None:
    page.route(
        "**/*.mp4*",
        lambda route: route.fulfill(
            status=200,
            content_type="video/webm",
            path=BLANK_WEBM,
        ),
    )


def wait_quiz_media_ready(page: Page, timeout: int = 15000) -> None:
    page.wait_for_function(
        """() => {
            const dialogs = document.querySelectorAll('[role="dialog"]');
            const d = dialogs[dialogs.length - 1];
            const v = d ? d.querySelector('video') : null;
            const r = d ? d.querySelector('input[type="radio"]') : null;
            return Boolean(v && v.readyState >= 2 && v.videoWidth > 0 && r && !r.disabled);
        }""",
        timeout=timeout,
    )


def measure_frame(page: Page) -> dict[str, Any]:
    return page.evaluate(
        """() => {
            const frame = document.getElementById('ks-app-frame');
            const fr = frame ? frame.getBoundingClientRect() : null;
            return {
                viewportW: window.innerWidth,
                viewportH: window.innerHeight,
                frameW: fr ? Math.round(fr.width * 100) / 100 : null,
                docScrollW: document.documentElement.scrollWidth,
                docClientW: document.documentElement.clientWidth,
                mainScrollW: document.getElementById('ks-main-content')?.scrollWidth ?? null,
                mainClientW: document.getElementById('ks-main-content')?.clientWidth ?? null,
                overflow: (document.documentElement.scrollWidth - document.documentElement.clientWidth) > 1,
                frameOverflow: fr ? fr.width > 430.5 : false,
            };
        }"""
    )


def check_descendant_overflow(page: Page, selector: str = "main") -> list[list[Any]]:
    return page.evaluate(
        """(sel) => {
            const containers = document.querySelectorAll(sel);
            const root = containers[containers.length - 1];
            if (!root) return [['MISSING_ROOT', 0, 0, sel]];
            const rootRect = root.getBoundingClientRect();
            const hits = [];
            const all = [root, ...root.querySelectorAll('*')];
            for (const el of all) {
                const tag = el.tagName;
                if (tag === 'SVG' || tag === 'PATH' || tag === 'RECT' || tag === 'CIRCLE' || tag === 'ELLIPSE' || tag === 'G') continue;
                const style = getComputedStyle(el);
                if (style.display === 'none' || style.visibility === 'hidden' || style.position === 'fixed') continue;
                const rect = el.getBoundingClientRect();
                if (rect.width === 0 || rect.height === 0) continue;
                // Ignore intentionally clipped sr-only helpers
                if (el.classList.contains('sr-only')) continue;
                if (['MAIN', 'DIV', 'SECTION', 'BUTTON', 'H1', 'H2', 'H3', 'P', 'SPAN', 'A'].includes(tag)) {
                    if (el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 2) {
                        hits.push([tag, 'scrollWidth', Math.round(el.clientWidth), Math.round(el.scrollWidth), (el.innerText || '').slice(0, 32)]);
                    }
                    if (['BUTTON', 'H1', 'H2', 'H3', 'P', 'SPAN', 'A'].includes(tag) && rect.right > rootRect.right + 2) {
                        hits.push([tag, 'rectRight', Math.round(rootRect.right), Math.round(rect.right), (el.innerText || '').slice(0, 32)]);
                    }
                }
            }
            return hits.slice(0, 10);
        }""",
        selector,
    )


def wait_settled_for_axe(page: Page, timeout_ms: int = 2500) -> dict[str, Any]:
    """Wait for web fonts and finite entrance animations only (ignoring infinite mascot/pond loops)."""
    return page.evaluate(
        """async (timeoutMs) => {
            const start = performance.now();
            if (document.fonts && document.fonts.ready) {
                try {
                    await Promise.race([
                        document.fonts.ready,
                        new Promise(r => setTimeout(r, Math.min(timeoutMs, 1000)))
                    ]);
                } catch {}
            }
            const getFiniteActive = () => {
                if (!document.getAnimations) return [];
                return document.getAnimations({ subtree: true }).filter((anim) => {
                    if (anim.playState === 'finished' || anim.playState === 'idle') return false;
                    const eff = anim.effect;
                    const timing = eff && eff.getComputedTiming ? eff.getComputedTiming() : null;
                    if (!timing) return false;
                    // Explicitly ignore infinite ambient/mascot loops.
                    if (timing.iterations === Infinity) return false;
                    return true;
                });
            };
            while (performance.now() - start < timeoutMs) {
                const active = getFiniteActive();
                if (active.length === 0) {
                    // Wait one animation frame for final style commit
                    await new Promise(r => requestAnimationFrame(() => r()));
                    if (getFiniteActive().length === 0) {
                        return {
                            settled: true,
                            timedOut: false,
                            waitedMs: Math.round(performance.now() - start),
                            remainingFinite: 0,
                        };
                    }
                }
                await new Promise(r => setTimeout(r, 40));
            }
            const rem = getFiniteActive();
            return {
                settled: false,
                timedOut: true,
                waitedMs: Math.round(performance.now() - start),
                remainingFinite: rem.length,
            };
        }""",
        timeout_ms,
    )


def run_axe(page: Page, label: str, axe_source: str, results: list[dict[str, Any]]) -> None:
    settle_diag = wait_settled_for_axe(page, timeout_ms=2500)
    page.evaluate(axe_source)
    out = page.evaluate(
        """async () => {
            const res = await axe.run(document, {
                runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] },
                rules: { 'color-contrast': { enabled: true } }
            });
            return res.violations.map(v => ({
                id: v.id,
                impact: v.impact,
                description: v.description,
                nodes: v.nodes.slice(0, 5).map(n => ({
                    target: n.target,
                    html: n.html.slice(0, 180)
                }))
            }));
        }"""
    )
    severe = [v for v in out if v["impact"] in ("critical", "serious")]
    results.append({
        "screen": label,
        "settle": settle_diag,
        "violations": out,
        "severeCount": len(severe),
    })


def attach_error_collectors(page: Page) -> tuple[list[str], list[str]]:
    console_errors: list[str] = []
    page_errors: list[str] = []

    def on_console(msg):
        if msg.type == "error":
            text = msg.text
            if "ERR_FAILED" in text or "ERR_INTERNET_DISCONNECTED" in text or "th-sl.com" in text:
                return
            console_errors.append(text)

    page.on("console", on_console)
    page.on("pageerror", lambda err: page_errors.append(str(err)))
    return console_errors, page_errors


def wait_app_ready(page: Page) -> None:
    page.wait_for_selector("#ks-app-frame", timeout=15000)
    page.wait_for_selector("nav button", timeout=15000)


def check_viewports(browser, url: str, engine_name: str, report: dict[str, Any]) -> None:
    checks = []
    for w, h in VIEWPORTS:
        ctx = browser.new_context(viewport={"width": w, "height": h})
        ctx.add_init_script(seed_onboarding_done())
        page = ctx.new_page()
        c_err, p_err = attach_error_collectors(page)
        page.goto(url, wait_until="domcontentloaded")
        wait_app_ready(page)
        page.wait_for_timeout(200)
        geom = measure_frame(page)
        ok = not geom["overflow"] and not geom["frameOverflow"] and len(p_err) == 0
        checks.append(
            {
                "engine": engine_name,
                "viewport": f"{w}x{h}",
                "geom": geom,
                "consoleErrors": c_err,
                "pageErrors": p_err,
                "pass": ok,
            }
        )
        ctx.close()
    report["viewports"].extend(checks)


def run_cross_engine_codex_checks(
    browser, preview_url: str, engine_name: str, out_dir: Path, report: dict[str, Any]
) -> None:
    after_dir = out_dir / "after"
    after_dir.mkdir(parents=True, exist_ok=True)

    # ── P1-1 Mirror Round-Trip Parity (Chromium, Firefox, WebKit) ──────────────
    # Direct completion baseline
    ctx_d = browser.new_context(viewport={"width": 375, "height": 812}, locale="th-TH")
    ctx_d.add_init_script(seed_onboarding_done())
    pd = ctx_d.new_page()
    route_decodable_media(pd)
    pd.goto(preview_url, wait_until="domcontentloaded")
    wait_app_ready(pd)
    pd.locator("button", has_text="ทักทาย & ท่าพื้นฐาน").first.click()
    dd = pd.locator('[role="dialog"]').last
    dd.locator("button", has_text="ไปต่อ").click()
    dd.locator("button", has_text="ดูสรุปผลการดู").click()
    pd.wait_for_selector('[data-session-receipt="true"]', timeout=10000)
    direct_hello = pd.evaluate(
        "() => JSON.parse(localStorage.getItem('kerosign_learning_v1:guest')).signRecords['thsl:hello']"
    )
    ctx_d.close()

    # Mirror round-trip
    ctx_m = browser.new_context(viewport={"width": 375, "height": 812}, locale="th-TH")
    ctx_m.add_init_script(seed_onboarding_done())
    pm = ctx_m.new_page()
    route_decodable_media(pm)
    pm.goto(preview_url, wait_until="domcontentloaded")
    wait_app_ready(pm)
    pm.locator("button", has_text="ทักทาย & ท่าพื้นฐาน").first.click()
    dm = pm.locator('[role="dialog"]').last
    dm.locator("button", has_text="ไปต่อ").click()
    pm.wait_for_timeout(150)
    before = pm.evaluate(
        "() => JSON.parse(localStorage.getItem('kerosign_learning_v1:guest')).activeAttempt.thsl"
    )
    dm.locator("button", has_text="ฝึกในกระจก").click()
    pm.locator("main header button", has_text="เรียน").wait_for(timeout=10000)
    pm.locator("main header button", has_text="เรียน").click()
    pm.locator('[role="dialog"] h1').wait_for(timeout=10000)
    pm.wait_for_timeout(200)
    after = pm.evaluate(
        "() => JSON.parse(localStorage.getItem('kerosign_learning_v1:guest')).activeAttempt.thsl"
    )
    if engine_name == "chromium":
        pm.screenshot(path=str(after_dir / "p1-1-mirror-return.png"), full_page=False)
    pm.locator('[role="dialog"]').last.locator("button", has_text="ดูสรุปผลการดู").click()
    pm.wait_for_selector('[data-session-receipt="true"]', timeout=10000)
    mirror_hello = pm.evaluate(
        "() => JSON.parse(localStorage.getItem('kerosign_learning_v1:guest')).signRecords['thsl:hello']"
    )
    ctx_m.close()

    p1_1_ok = (
        before["attemptId"] == after["attemptId"]
        and before["observedIds"] == ["hello"]
        and after["observedIds"] == ["hello"]
        and mirror_hello["exposureCount"] == direct_hello["exposureCount"] == 1
        and mirror_hello["status"] == direct_hello["status"] == "observed"
    )
    report["journeys"][f"codex_p1_1_mirror_parity_{engine_name}"] = {
        "attemptIdMatch": before["attemptId"] == after["attemptId"],
        "observedBefore": before["observedIds"],
        "observedAfter": after["observedIds"],
        "directHello": direct_hello,
        "mirrorHello": mirror_hello,
        "pass": p1_1_ok,
    }

    # ── P1-4 200% Root-Font Overflow Checks (320px & 375px, TH & EN) ───────────
    scale_results = {}
    for lang in ("th", "en"):
        for width, height in ((320, 568), (375, 812)):
            ctx_s = browser.new_context(viewport={"width": width, "height": height})
            ctx_s.add_init_script(seed_onboarding_done(lang=lang))
            ps = ctx_s.new_page()
            route_decodable_media(ps)
            ps.goto(preview_url, wait_until="domcontentloaded")
            wait_app_ready(ps)
            ps.add_style_tag(content="html{font-size:200%!important}")
            ps.wait_for_timeout(300)

            map_hits = check_descendant_overflow(ps, "main")
            if lang == "th" and width == 320 and engine_name in ("chromium", "firefox"):
                ps.screenshot(path=str(after_dir / f"p1-4-{engine_name}-320-200pct-map.png"), full_page=False)
            if lang == "en" and width == 320 and engine_name == "chromium":
                ps.screenshot(path=str(after_dir / "p1-4-en-320-200pct-map.png"), full_page=False)

            first_lesson_text = "Greetings" if lang == "en" else "ทักทาย & ท่าพื้นฐาน"
            ps.locator("button", has_text=first_lesson_text).first.click()
            ps.wait_for_selector('[role="dialog"]', timeout=10000)
            ps.wait_for_timeout(250)
            learn_hits = check_descendant_overflow(ps, '[role="dialog"]')
            if lang == "th" and width == 320 and engine_name == "chromium":
                ps.screenshot(path=str(after_dir / "p1-4-chromium-320-200pct-learn.png"), full_page=False)

            next_text = "Continue" if lang == "en" else "ไปต่อ"
            sum_text = "View summary" if lang == "en" else "ดูสรุปผลการดู"
            ps.locator('[role="dialog"]').last.locator("button", has_text=next_text).click()
            ps.locator('[role="dialog"]').last.locator("button", has_text=sum_text).click()
            ps.wait_for_selector('[data-session-receipt="true"]', timeout=10000)
            ps.wait_for_timeout(250)
            receipt_hits = check_descendant_overflow(ps, '[role="dialog"]')
            ctx_s.close()

            scale_results[f"{lang}_{width}x{height}"] = {
                "mapHits": map_hits,
                "learnHits": learn_hits,
                "receiptHits": receipt_hits,
                "pass": len(map_hits) == 0 and len(learn_hits) == 0 and len(receipt_hits) == 0,
            }

    report["journeys"][f"codex_p1_4_200pct_{engine_name}"] = {
        "results": scale_results,
        "pass": all(v["pass"] for v in scale_results.values()),
    }

    # ── CODEX R1: Reload BEFORE entering retry phase (Chromium, Firefox, WebKit) ─
    videos_dir = out_dir / "videos"
    videos_dir.mkdir(parents=True, exist_ok=True)
    ctx_r1 = browser.new_context(
        viewport={"width": 390, "height": 844},
        locale="th-TH",
        **(
            {"record_video_dir": str(videos_dir), "record_video_size": {"width": 390, "height": 844}}
            if engine_name == "chromium"
            else {}
        ),
    )
    ctx_r1.add_init_script(seed_onboarding_done())
    pr1 = ctx_r1.new_page()
    route_decodable_media(pr1)
    pr1.goto(f"{preview_url}/?fixture=approved-synthetic&seed=qa-pw-1", wait_until="domcontentloaded")
    wait_app_ready(pr1)
    pr1.locator("button", has_text="ทักทาย & ท่าพื้นฐาน").first.click()
    dr1 = pr1.locator('[role="dialog"]').last
    dr1.locator("button", has_text="ไปต่อ").click()
    dr1.locator("button", has_text="ไปทำแบบทดสอบ").click()
    wait_quiz_media_ready(pr1)
    cp_r1 = pr1.evaluate(
        f"() => JSON.parse(localStorage.getItem('{QA_APPROVED_NS}kerosign_learning_v1:guest')).activeAttempt.thsl"
    )
    a_id, b_id = cp_r1["eligibleTargetIds"][0], cp_r1["eligibleTargetIds"][1]
    wrong_a = next(
        x
        for x in dr1.locator('input[type="radio"]').evaluate_all("els => els.map(e => e.value)")
        if x != a_id
    )
    dr1.locator(f'label:has(input[value="{wrong_a}"])').click()
    dr1.locator("button", has_text="ตรวจคำตอบ").click()
    dr1.locator("button", has_text="เก็บไว้ลองอีกครั้งท้ายรอบ").click()
    wait_quiz_media_ready(pr1)
    dr1.locator(f'label:has(input[value="{b_id}"])').click()
    dr1.locator("button", has_text="ตรวจคำตอบ").click()
    pr1.wait_for_selector("button:has-text('ทวนคำที่เก็บไว้')", timeout=5000)

    # Reload BEFORE tapping ทวนคำที่เก็บไว้!
    pr1.reload(wait_until="domcontentloaded")
    pr1.locator("button", has_text="ทำแบบฝึกหัดที่ค้างไว้ต่อ").click()
    wait_quiz_media_ready(pr1)
    cp_resumed = pr1.evaluate(
        f"() => JSON.parse(localStorage.getItem('{QA_APPROVED_NS}kerosign_learning_v1:guest')).activeAttempt.thsl"
    )
    dr1 = pr1.locator('[role="dialog"]').last
    dr1.locator(f'label:has(input[value="{a_id}"])').click()
    dr1.locator("button", has_text="ตรวจคำตอบ").click()
    pr1.wait_for_selector("text=ตอบถูกโดยใช้ตัวช่วย", timeout=5000)
    cta_finish = dr1.locator("button", has_text="จบบทเรียน").count() == 1
    dr1.locator("button", has_text="จบบทเรียน").click()
    rec1 = dr1.locator('[data-session-receipt="true"]')
    rec1.wait_for(state="visible", timeout=10000)
    wait_settled_for_axe(pr1)
    if engine_name == "chromium":
        pr1.screenshot(path=str(after_dir / "r1-retry-finish-receipt.png"), full_page=False)
    out_a = rec1.locator(f'[data-receipt-sign="{a_id}"]').get_attribute("data-receipt-outcome")
    out_b = rec1.locator(f'[data-receipt-sign="{b_id}"]').get_attribute("data-receipt-outcome")
    xp_r1 = pr1.evaluate(f"() => JSON.parse(localStorage.getItem('{QA_APPROVED_NS}kerosign_progress_v1')).xp")
    vid_r1 = pr1.video.path() if pr1.video else None
    ctx_r1.close()
    if engine_name == "chromium" and vid_r1 and Path(vid_r1).exists():
        Path(vid_r1).replace(videos_dir / "journey-r1-reload-before-retry.webm")

    report["journeys"][f"codex_r1_reload_before_retry_{engine_name}"] = {
        "aId": a_id,
        "bId": b_id,
        "resumedPhase": cp_resumed["phase"],
        "ctaFinish": cta_finish,
        "outcomeA": out_a,
        "outcomeB": out_b,
        "xp": xp_r1,
        "pass": (
            cp_resumed["phase"] == "retry"
            and cta_finish
            and out_a == "assisted"
            and out_b == "independent"
            and xp_r1 == 70
        ),
    }

    # ── CODEX R5: Progress-only reset clears both activeAttempt and companion.resume (Chromium, Firefox, WebKit) ─
    preserved_comp = {
        "version": 1,
        "saved": ["thsl:father"],
        "recent": ["thsl:hello"],
        "review": {
            "thsl:hello": {
                "stage": 1,
                "dueDay": "2099-01-01",
                "missed": False,
                "lastPracticedDay": "2026-12-20",
            }
        },
        "studySecondsByDay": {"2026-12-23": 45},
        "observedStudyDays": ["2026-12-23"],
        "bestVerifiedStreak": 2,
        "unlocked": ["bg-pond", "hat-lily", "leaf-scarf", "hat-lotus"],
        "equipped": {"headwear": "hat-lotus", "scarf": None, "pin": None, "background": "bg-pond"},
        "blossoms": [
            {"key": "thsl:hello", "system": "thsl", "signId": "hello", "bloomedDay": "2026-12-20"}
        ],
        "rewardEvents": ["ev:1"],
        "resume": {},
        "snackCount": 2,
        "waterCount": 3,
        "firstTryCompleted": True,
    }
    ctx_r5 = browser.new_context(
        viewport={"width": 390, "height": 844},
        locale="th-TH",
        **(
            {"record_video_dir": str(videos_dir), "record_video_size": {"width": 390, "height": 844}}
            if engine_name == "chromium"
            else {}
        ),
    )
    ctx_r5.add_init_script(
        seed_onboarding_done(
            extra_ls={"kerosign_companion_v1:guest": json.dumps(preserved_comp)}
        )
    )
    pr5 = ctx_r5.new_page()
    route_decodable_media(pr5)
    pr5.goto(preview_url, wait_until="domcontentloaded")
    wait_app_ready(pr5)

    def read_r5_state():
        return pr5.evaluate(
            """() => ({
                learn: JSON.parse(localStorage.getItem('kerosign_learning_v1:guest') || '{}'),
                comp: JSON.parse(localStorage.getItem('kerosign_companion_v1:guest') || '{}'),
                prog: JSON.parse(localStorage.getItem('kerosign_progress_v1') || '{}'),
            })"""
        )

    def companion_intact(comp_obj: dict[str, Any]) -> bool:
        return (
            comp_obj.get("resume") == {}
            and comp_obj.get("saved") == ["thsl:father"]
            and "hat-lotus" in (comp_obj.get("unlocked") or [])
            and (comp_obj.get("equipped") or {}).get("headwear") == "hat-lotus"
            and len(comp_obj.get("blossoms") or []) == 1
            and "thsl:hello" in (comp_obj.get("review") or {})
            and comp_obj.get("firstTryCompleted") is True
            and comp_obj.get("snackCount") == 2
            and comp_obj.get("waterCount") == 3
        )

    def do_progress_only_reset():
        pr5.locator("nav").get_by_role("button", name="ฉัน", exact=True).click()
        pr5.locator("button", has_text="ตั้งค่า").click()
        pr5.locator("button", has_text="เลือกล้างข้อมูลบนเครื่อง").click()
        checks = pr5.locator('[role="dialog"]').last.locator('input[type="checkbox"]')
        checks.first.wait_for()
        for i in range(4):
            checks.nth(i).set_checked(i == 0)
        pr5.locator('[role="dialog"]').last.locator("button", has_text="ยืนยันล้างข้อมูลที่เลือก").click()
        pr5.wait_for_timeout(300)

    # Subflow A: Lesson 1.1 step 2 -> progress-only reset -> immediate & 2 reloads -> fresh 1/2
    pr5.locator("main button", has_text="ทักทาย & ท่าพื้นฐาน").first.click()
    pr5.locator('[role="dialog"]').last.locator("button", has_text="ไปต่อ").click()
    pr5.wait_for_selector('[role="dialog"] :text("2/2")', timeout=5000)
    pr5.keyboard.press("Escape")
    pr5.wait_for_timeout(300)
    do_progress_only_reset()
    pr5.locator("nav").get_by_role("button", name="เรียน", exact=True).click()
    pr5.wait_for_timeout(250)
    st_a_imm = read_r5_state()
    a_imm_ok = (
        companion_intact(st_a_imm["comp"])
        and st_a_imm["learn"].get("legacyImportSuppressed") is True
        and (st_a_imm["learn"].get("activeAttempt") or {}) == {}
        and pr5.locator("main button", has_text="เรียนต่อ").count() == 0
        and pr5.locator("main button", has_text="ทำแบบฝึกหัดที่ค้างไว้ต่อ").count() == 0
        and pr5.locator("main button", has_text="เริ่มเรียน · ทักทาย & ท่าพื้นฐาน").count() == 1
    )
    for _ in range(2):
        pr5.reload(wait_until="domcontentloaded")
        wait_app_ready(pr5)
    st_a_rel = read_r5_state()
    a_rel_ok = (
        companion_intact(st_a_rel["comp"])
        and pr5.locator("main button", has_text="เรียนต่อ").count() == 0
        and pr5.locator("main button", has_text="ทำแบบฝึกหัดที่ค้างไว้ต่อ").count() == 0
        and pr5.locator("main button", has_text="เริ่มเรียน · ทักทาย & ท่าพื้นฐาน").count() == 1
    )
    pr5.locator("main button", has_text="เริ่มเรียน · ทักทาย & ท่าพื้นฐาน").first.click()
    dr5_a = pr5.locator('[role="dialog"]').last
    dr5_a.wait_for(state="visible", timeout=10000)
    a_fresh_ok = (
        "1/2" in dr5_a.inner_text()
        and "สวัสดี" in dr5_a.inner_text()
        and read_r5_state()["learn"].get("activeAttempt", {}).get("thsl", {}).get("observeIdx") == 0
        and read_r5_state()["learn"].get("activeAttempt", {}).get("thsl", {}).get("observedIds") == []
    )
    pr5.keyboard.press("Escape")
    pr5.wait_for_timeout(300)

    # Subflow B: Lesson 1.2 step 2 -> progress-only reset -> immediate & 2 reloads -> fresh 1/2 (no one-tap finish)
    pr5.locator('button[aria-label*="ขอบคุณ & ขอโทษ"]').first.click()
    pr5.locator('[role="dialog"]').last.locator("button", has_text="ไปต่อ").click()
    pr5.wait_for_selector('[role="dialog"] :text("2/2")', timeout=5000)
    pr5.keyboard.press("Escape")
    pr5.wait_for_timeout(300)
    do_progress_only_reset()
    pr5.locator("nav").get_by_role("button", name="เรียน", exact=True).click()
    pr5.wait_for_timeout(250)
    st_b_imm = read_r5_state()
    b_imm_ok = (
        companion_intact(st_b_imm["comp"])
        and pr5.locator("main button", has_text="เรียนต่อ").count() == 0
        and pr5.locator("main button", has_text="ทำแบบฝึกหัดที่ค้างไว้ต่อ").count() == 0
        and pr5.locator("main button", has_text="เริ่มเรียน · ทักทาย & ท่าพื้นฐาน").count() == 1
    )
    for _ in range(2):
        pr5.reload(wait_until="domcontentloaded")
        wait_app_ready(pr5)
    st_b_rel = read_r5_state()
    wait_settled_for_axe(pr5)
    if engine_name == "chromium":
        pr5.screenshot(path=str(after_dir / "r5-map-after-reset.png"), full_page=False)
    else:
        pr5.screenshot(path=str(after_dir / f"r5-map-after-reset-{engine_name}.png"), full_page=False)
    b_rel_ok = (
        companion_intact(st_b_rel["comp"])
        and pr5.locator("main button", has_text="เรียนต่อ").count() == 0
        and pr5.locator("main button", has_text="ทำแบบฝึกหัดที่ค้างไว้ต่อ").count() == 0
        and pr5.locator("main button", has_text="เริ่มเรียน · ทักทาย & ท่าพื้นฐาน").count() == 1
    )
    # Default CTA opens 1.1 at 1/2
    pr5.locator("main button", has_text="เริ่มเรียน · ทักทาย & ท่าพื้นฐาน").first.click()
    dr5_b0 = pr5.locator('[role="dialog"]').last
    dr5_b0.wait_for(state="visible", timeout=10000)
    b_default_ok = "ทักทาย & ท่าพื้นฐาน · 1/2" in dr5_b0.inner_text() and "สวัสดี" in dr5_b0.inner_text()
    pr5.keyboard.press("Escape")
    pr5.wait_for_timeout(300)

    # Explicitly open Lesson 1.2 -> MUST start at 1/2 (no one-tap finish)
    pr5.locator('button[aria-label*="ขอบคุณ & ขอโทษ"]').first.click()
    dr5_b = pr5.locator('[role="dialog"]').last
    dr5_b.wait_for(state="visible", timeout=10000)
    wait_settled_for_axe(pr5)
    if engine_name == "chromium":
        pr5.screenshot(path=str(after_dir / "r5-lesson-1-2-fresh-step1.png"), full_page=False)
    st_b_open = read_r5_state()
    b_12_fresh_ok = (
        "ขอบคุณ & ขอโทษ · 1/2" in dr5_b.inner_text()
        and "ขอบคุณ" in dr5_b.inner_text()
        and dr5_b.locator("button", has_text="ดูสรุปผลการดู").count() == 0
        and dr5_b.locator("button", has_text="ไปต่อ").count() == 1
        and st_b_open["learn"].get("activeAttempt", {}).get("thsl", {}).get("observeIdx") == 0
        and st_b_open["learn"].get("activeAttempt", {}).get("thsl", {}).get("observedIds") == []
    )

    # Subflow C: Post-reset legitimate resume at 2/2 with observedIds & single settlement
    dr5_b.locator("button", has_text="ไปต่อ").click()
    pr5.wait_for_selector('[role="dialog"] :text("2/2")', timeout=5000)
    pr5.keyboard.press("Escape")
    pr5.wait_for_timeout(300)
    pr5.reload(wait_until="domcontentloaded")
    wait_app_ready(pr5)
    c_cta_ok = pr5.locator("button", has_text="ทำแบบฝึกหัดที่ค้างไว้ต่อ").count() == 1
    pr5.locator("button", has_text="ทำแบบฝึกหัดที่ค้างไว้ต่อ").first.click()
    dr5_c = pr5.locator('[role="dialog"]').last
    dr5_c.wait_for(state="visible", timeout=10000)
    wait_settled_for_axe(pr5)
    if engine_name == "chromium":
        pr5.screenshot(path=str(after_dir / "r5-post-reset-legit-resume.png"), full_page=False)
    st_c_res = read_r5_state()
    c_resumed_ok = (
        "ขอบคุณ & ขอโทษ · 2/2" in dr5_c.inner_text()
        and "ขอโทษ" in dr5_c.inner_text()
        and st_c_res["learn"].get("activeAttempt", {}).get("thsl", {}).get("observedIds") == ["thank-you"]
    )
    dr5_c.locator("button", has_text="ดูสรุปผลการดู").click()
    rec_r5 = dr5_c.locator('[data-session-receipt="true"]')
    rec_r5.wait_for(state="visible", timeout=10000)
    wait_settled_for_axe(pr5)
    if engine_name == "chromium":
        pr5.screenshot(path=str(after_dir / "r5-post-reset-receipt.png"), full_page=False)
    st_c_done = read_r5_state()
    pr5.reload(wait_until="domcontentloaded")
    wait_app_ready(pr5)
    st_c_after = read_r5_state()
    c_settle_ok = (
        (st_c_done["learn"].get("signRecords") or {}).get("thsl:thank-you", {}).get("exposureCount") == 1
        and (st_c_done["learn"].get("signRecords") or {}).get("thsl:sorry", {}).get("exposureCount") == 1
        and (st_c_done["learn"].get("activeAttempt") or {}) == {}
        and (st_c_done["comp"].get("resume") or {}) == {}
        and st_c_done["prog"].get("xp") == 70
        and st_c_done["prog"].get("gems") == 60
        and st_c_after["prog"].get("xp") == 70
        and st_c_after["prog"].get("gems") == 60
        and pr5.locator("button", has_text="ทำแบบฝึกหัดที่ค้างไว้ต่อ").count() == 0
    )

    vid_r5 = pr5.video.path() if pr5.video else None
    ctx_r5.close()
    if engine_name == "chromium" and vid_r5 and Path(vid_r5).exists():
        Path(vid_r5).replace(videos_dir / "journey-r5-progress-reset-resume.webm")

    report["journeys"][f"codex_r5_progress_reset_resume_{engine_name}"] = {
        "lesson11ImmediateOk": a_imm_ok,
        "lesson11AfterTwoReloadsOk": a_rel_ok,
        "lesson11StartsFresh1of2": a_fresh_ok,
        "lesson12ImmediateOk": b_imm_ok,
        "lesson12AfterTwoReloadsOk": b_rel_ok,
        "lesson12DefaultOpens11Fresh": b_default_ok,
        "lesson12ExplicitOpens1of2NoOneTap": b_12_fresh_ok,
        "postResetCtaVisible": c_cta_ok,
        "postResetResumed2of2WithObserved": c_resumed_ok,
        "postResetSingleSettlementOk": c_settle_ok,
        "pass": (
            a_imm_ok
            and a_rel_ok
            and a_fresh_ok
            and b_imm_ok
            and b_rel_ok
            and b_default_ok
            and b_12_fresh_ok
            and c_cta_ok
            and c_resumed_ok
            and c_settle_ok
        ),
    }


def run_chromium_journeys(
    browser,
    dev_url: str,
    preview_url: str,
    out_dir: Path,
    axe_source: str,
    report: dict[str, Any],
) -> None:
    after_dir = out_dir / "after"
    videos_dir = out_dir / "videos"
    logs_dir = out_dir / "logs"
    after_dir.mkdir(parents=True, exist_ok=True)
    videos_dir.mkdir(parents=True, exist_ok=True)
    logs_dir.mkdir(parents=True, exist_ok=True)

    # ── 1) Approved Synthetic Fixture + Normal-Motion Journey Video ────────────
    ctx = browser.new_context(
        viewport={"width": 390, "height": 844},
        record_video_dir=str(videos_dir),
        record_video_size={"width": 390, "height": 844},
    )
    ctx.add_init_script(seed_onboarding_done())
    page = ctx.new_page()
    c_err, p_err = attach_error_collectors(page)
    route_decodable_media(page)
    page.goto(f"{preview_url}/?fixture=approved-synthetic&seed=qa-pw-1", wait_until="domcontentloaded")
    page.wait_for_selector('[data-qa-fixture-banner="approved-synthetic"]', timeout=15000)
    wait_app_ready(page)
    run_axe(page, "learn-map-approved", axe_source, report["axe"])

    page.locator("button", has_text="ทักทาย & ท่าพื้นฐาน").first.click()
    page.wait_for_selector('[role="dialog"]', timeout=10000)
    dialog = page.locator('[role="dialog"]')
    run_axe(page, "lesson-observe-1-1", axe_source, report["axe"])
    dialog.locator("button", has_text="ไปต่อ").click()
    dialog.locator("button", has_text="ไปทำแบบทดสอบ").click()
    wait_quiz_media_ready(page)
    run_axe(page, "lesson-quiz-approved", axe_source, report["axe"])

    cp = page.evaluate(
        f"() => JSON.parse(localStorage.getItem('{QA_APPROVED_NS}kerosign_learning_v1:guest')).activeAttempt.thsl"
    )
    first_id = cp["eligibleTargetIds"][0]
    second_id = cp["eligibleTargetIds"][1]
    radios = dialog.locator('input[type="radio"]')
    wrong_id = next(
        radios.nth(i).get_attribute("value")
        for i in range(radios.count())
        if radios.nth(i).get_attribute("value") != first_id
    )

    # Miss 1, then RELOAD mid-quiz
    dialog.locator(f'label:has(input[value="{wrong_id}"])').click()
    dialog.locator("button", has_text="ตรวจคำตอบ").click()
    page.wait_for_selector("text=ยังไม่ตรง", timeout=5000)
    page.reload(wait_until="domcontentloaded")
    page.wait_for_selector("button:has-text('ทำแบบฝึกหัดที่ค้างไว้ต่อ')", timeout=10000)
    page.locator("button", has_text="ทำแบบฝึกหัดที่ค้างไว้ต่อ").click()
    wait_quiz_media_ready(page)
    cp_after_reload = page.evaluate(
        f"() => JSON.parse(localStorage.getItem('{QA_APPROVED_NS}kerosign_learning_v1:guest')).activeAttempt.thsl"
    )
    reload_preserved = (
        cp_after_reload["eligibleTargetIds"][cp_after_reload["quizIdx"]] == first_id
        and cp_after_reload["wrongCountBySign"].get(first_id) == 1
        and first_id in cp_after_reload["assistedIds"]
    )

    for _ in range(2):
        dialog.locator(f'label:has(input[value="{wrong_id}"])').click()
        dialog.locator("button", has_text="ตรวจคำตอบ").click()
        page.wait_for_selector("text=ยังไม่ตรง", timeout=5000)
        dialog.locator("button", has_text="ดูอีกครั้งแบบช้า").click()

    dialog.locator(f'label:has(input[value="{first_id}"])').click()
    submit_btn = dialog.locator("button", has_text="ตรวจคำตอบ")
    submit_btn.click()
    if submit_btn.is_visible():
        try:
            submit_btn.click(timeout=300)
        except Exception:
            pass
    page.wait_for_selector("text=ตอบถูกโดยใช้ตัวช่วย", timeout=5000)
    dialog.locator("button", has_text="ไปต่อ").click()

    wait_quiz_media_ready(page)
    dialog.locator(f'label:has(input[value="{second_id}"])').click()
    dialog.locator("button", has_text="ตรวจคำตอบ").click()
    page.wait_for_selector("text=จำได้ด้วยตนเอง", timeout=5000)
    dialog.locator("button", has_text="จบบทเรียน").click()

    receipt = dialog.locator('[data-session-receipt="true"]')
    receipt.wait_for(state="visible", timeout=10000)
    page.wait_for_timeout(350)
    page.screenshot(path=str(after_dir / "lesson-1-1-approved-receipt.png"), full_page=False)
    run_axe(page, "session-receipt-approved", axe_source, report["axe"])

    first_outcome = receipt.locator(f'[data-receipt-sign="{first_id}"]').get_attribute("data-receipt-outcome")
    second_outcome = receipt.locator(f'[data-receipt-sign="{second_id}"]').get_attribute("data-receipt-outcome")
    xp_after_1 = page.evaluate(
        f"() => JSON.parse(localStorage.getItem('{QA_APPROVED_NS}kerosign_progress_v1')).xp"
    )
    hearts_after_1 = page.evaluate(
        f"() => JSON.parse(localStorage.getItem('{QA_APPROVED_NS}kerosign_progress_v1')).hearts"
    )

    dialog.locator("button", has_text="กลับไปหน้าบทเรียน").click()
    page.wait_for_timeout(300)

    page.locator("nav button", has_text="ค้นคำ").click()
    page.locator("main button", has_text="สวัสดี").first.click()
    page.wait_for_selector('[role="dialog"] button:has-text("เทียบระบบภาษามือ")', timeout=10000)
    page.locator('[role="dialog"] button:has-text("เทียบระบบภาษามือ")').click()
    page.wait_for_timeout(250)
    page.screenshot(path=str(after_dir / "dict-reviewed-compare-narrow.png"), full_page=False)
    page.keyboard.press("Escape")

    vid_path = page.video.path() if page.video else None
    ctx.close()
    if vid_path and Path(vid_path).exists():
        Path(vid_path).replace(videos_dir / "journey-normal-motion-approved-lesson.webm")

    report["journeys"]["approved_lesson_1_1"] = {
        "firstId": first_id,
        "secondId": second_id,
        "firstOutcome": first_outcome,
        "secondOutcome": second_outcome,
        "reloadPreserved": reload_preserved,
        "xpAfter1": xp_after_1,
        "heartsAfter1": hearts_after_1,
        "consoleErrors": c_err,
        "pageErrors": p_err,
        "pass": (
            first_outcome == "assisted"
            and second_outcome == "independent"
            and reload_preserved
            and hearts_after_1 == 5
            and len(p_err) == 0
        ),
    }

    # ── CODEX P0-1: Scoped Reset & No-Recreation on Reload ─────────────────────
    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    seeded_p0_1 = {
        "kerosign_progress_v1": json.dumps(
            {
                "signSystem": "thsl",
                "hasSwitchedSystem": False,
                "completedLessons": ["1.1"],
                "claimedChests": [],
                "claimedQuests": [],
                "xp": 120,
                "gems": 80,
                "hearts": 5,
                "streak": 1,
            }
        ),
        "kerosign_companion_v1:guest": json.dumps(
            {
                "version": 1,
                "saved": ["thsl:father"],
                "recent": [],
                "review": {},
                "studySecondsByDay": {},
                "observedStudyDays": [],
                "bestVerifiedStreak": 0,
                "unlocked": ["hat-lily", "leaf-scarf", "bg-pond"],
                "equipped": {"headwear": "hat-lily", "scarf": "leaf-scarf", "pin": None, "background": "bg-pond"},
                "blossoms": [],
                "rewardEvents": [],
                "resume": {},
                "snackCount": 0,
                "waterCount": 0,
                "firstTryCompleted": True,
            }
        ),
        "kerosign_settings_v1": json.dumps({"version": 99, "uiLanguage": "th"}),
    }
    ctx.add_init_script(seed_onboarding_done(extra_ls=seeded_p0_1))
    page = ctx.new_page()
    route_decodable_media(page)
    page.goto(preview_url, wait_until="domcontentloaded")
    wait_app_ready(page)
    # Also ensure activeAttempt exists inside kerosign_learning_v1:guest (1.1 is already completed, so target its map node via aria-label)
    page.locator('button[aria-label*="ทักทาย & ท่าพื้นฐาน"]').first.click()
    page.locator('[role="dialog"]').last.locator("button", has_text="ไปต่อ").click()
    page.wait_for_timeout(150)
    page.keyboard.press("Escape")
    page.wait_for_timeout(200)
    # Overwrite settings to future schema directly so companion reset must NOT touch it
    page.evaluate(
        "() => localStorage.setItem('kerosign_settings_v1', JSON.stringify({version: 99, customFuture: true}))"
    )
    learning_before_comp = page.evaluate("() => localStorage.getItem('kerosign_learning_v1:guest')")
    # Companion-only reset (checkbox index 1)
    page.locator("nav").get_by_role("button", name="ฉัน", exact=True).click()
    page.locator("button", has_text="ตั้งค่า").click()
    page.locator("button", has_text="เลือกล้างข้อมูลบนเครื่อง").click()
    checks = page.locator('[role="dialog"]').last.locator('input[type="checkbox"]')
    checks.first.wait_for()
    for i in range(4):
        checks.nth(i).set_checked(i == 1)
    page.locator("button", has_text="ยืนยันล้างข้อมูลที่เลือก").click()
    page.wait_for_timeout(300)
    learning_after_comp = page.evaluate("() => localStorage.getItem('kerosign_learning_v1:guest')")
    page.reload(wait_until="domcontentloaded")
    wait_app_ready(page)
    learning_after_comp_reload = page.evaluate("() => localStorage.getItem('kerosign_learning_v1:guest')")
    settings_preserved = page.evaluate(
        "() => JSON.parse(localStorage.getItem('kerosign_settings_v1') || '{}').version === 99"
    )
    page.screenshot(path=str(after_dir / "p0-1-companion-reset-after.png"), full_page=False)

    # Now re-set companion.firstTryCompleted = true, then run PROGRESS-ONLY reset (checkbox index 0)
    page.evaluate(
        """() => {
            const c = JSON.parse(localStorage.getItem('kerosign_companion_v1:guest') || '{}');
            c.firstTryCompleted = true;
            localStorage.setItem('kerosign_companion_v1:guest', JSON.stringify(c));
        }"""
    )
    page.reload(wait_until="domcontentloaded")
    wait_app_ready(page)
    page.locator("nav").get_by_role("button", name="ฉัน", exact=True).click()
    page.locator("button", has_text="ตั้งค่า").click()
    page.locator("button", has_text="เลือกล้างข้อมูลบนเครื่อง").click()
    checks = page.locator('[role="dialog"]').last.locator('input[type="checkbox"]')
    checks.first.wait_for()
    for i in range(4):
        checks.nth(i).set_checked(i == 0)
    page.locator("button", has_text="ยืนยันล้างข้อมูลที่เลือก").click()
    page.wait_for_timeout(300)
    page.reload(wait_until="domcontentloaded")
    wait_app_ready(page)
    learning_after_prog_reload = page.evaluate(
        "() => JSON.parse(localStorage.getItem('kerosign_learning_v1:guest') || 'null')"
    )
    comp_first_try_kept = page.evaluate(
        "() => JSON.parse(localStorage.getItem('kerosign_companion_v1:guest') || '{}').firstTryCompleted === true"
    )
    prog_cleared = page.evaluate("() => localStorage.getItem('kerosign_progress_v1') === null")
    reset_boundary_ok = bool(
        learning_after_prog_reload
        and learning_after_prog_reload.get("legacyImportSuppressed") is True
        and learning_after_prog_reload.get("signRecords") == {}
        and learning_after_prog_reload.get("onboardingGuidedSignIds") == []
        and prog_cleared
    )
    page.locator("nav").get_by_role("button", name="ฉัน", exact=True).click()
    page.wait_for_selector("text=ผลการประเมินภาษามือไทย (ThSL)", timeout=10000)
    profile_zero = "0/22" in page.locator("main").inner_text()
    page.screenshot(path=str(after_dir / "p0-1-progress-reset-reloaded.png"), full_page=False)
    ctx.close()

    report["journeys"]["codex_p0_1_scoped_reset"] = {
        "learningPreservedOnCompanionReset": (
            learning_before_comp is not None
            and learning_after_comp == learning_before_comp
            and learning_after_comp_reload == learning_before_comp
        ),
        "futureSchemaSettingsPreserved": settings_preserved,
        "durableResetBoundaryKept": reset_boundary_ok,
        "companionFirstTryKept": comp_first_try_kept,
        "profileShowsZeroOf22": profile_zero,
        "pass": (
            learning_before_comp is not None
            and learning_after_comp == learning_before_comp
            and learning_after_comp_reload == learning_before_comp
            and settings_preserved
            and reset_boundary_ok
            and comp_first_try_kept
            and profile_zero
        ),
    }

    # ── CODEX P0-2: Media Readiness Gate (Stall + Unscored Skip + Reduced Motion) ─
    ctx = browser.new_context(
        viewport={"width": 390, "height": 844},
        record_video_dir=str(videos_dir),
        record_video_size={"width": 390, "height": 844},
    )
    ctx.add_init_script(seed_onboarding_done())
    page = ctx.new_page()
    held_routes = []
    release_with_webm = {"ready": False}

    def stall_then_serve(route):
        if release_with_webm["ready"]:
            route.fulfill(status=200, content_type="video/webm", path=BLANK_WEBM)
        else:
            held_routes.append(route)

    page.route("**/*.mp4*", stall_then_serve)
    page.goto(f"{preview_url}/?fixture=approved-synthetic&seed=qa-gate", wait_until="domcontentloaded")
    page.wait_for_selector('[data-qa-fixture-banner="approved-synthetic"]', timeout=15000)
    page.locator("button", has_text="ทักทาย & ท่าพื้นฐาน").first.click()
    dialog = page.locator('[role="dialog"]').last
    dialog.locator("button", has_text="ไปต่อ").click()
    dialog.locator("button", has_text="ไปทำแบบทดสอบ").click()
    page.wait_for_selector('[data-media-loading-gate="true"]', timeout=10000)
    video_metrics = dialog.locator("video").first.evaluate(
        "v => ({ readyState: v.readyState, videoWidth: v.videoWidth })"
    )
    radio_disabled = dialog.locator('input[type="radio"]').first.is_disabled()
    submit_disabled = dialog.locator("button", has_text="ตรวจคำตอบ").is_disabled()
    # Try keyboard submit while locked
    page.keyboard.press("Enter")
    page.wait_for_timeout(150)
    resolved_while_stalled = page.evaluate(
        f"() => JSON.parse(localStorage.getItem('{QA_APPROVED_NS}kerosign_learning_v1:guest')).activeAttempt.thsl.resolvedIds"
    )
    page.screenshot(path=str(after_dir / "p0-2-stalled-gate.png"), full_page=False)

    # Unscored skip escape works cleanly for item 1
    dialog.locator("button", has_text="พักไว้ก่อน (ไม่นับคะแนน)").click()
    page.wait_for_timeout(200)
    cp_after_skip = page.evaluate(
        f"() => JSON.parse(localStorage.getItem('{QA_APPROVED_NS}kerosign_learning_v1:guest')).activeAttempt.thsl"
    )
    first_skipped = len(cp_after_skip["deferredReasons"]) == 1 and len(cp_after_skip["resolvedIds"]) == 0

    # Release valid decodable WebM for item 2 -> gate unlocks!
    release_with_webm["ready"] = True
    for r in held_routes:
        try:
            r.abort()
        except Exception:
            pass
    held_routes.clear()
    retry_btn = dialog.locator('[data-media-loading-gate="true"] button', has_text="ลองอีกครั้ง")
    if retry_btn.count() > 0:
        retry_btn.first.click()
    elif dialog.locator('[role="alert"] button', has_text="ลองอีกครั้ง").count() > 0:
        dialog.locator('[role="alert"] button', has_text="ลองอีกครั้ง").first.click()
    wait_quiz_media_ready(page)
    unlocked_after_webm = not dialog.locator('input[type="radio"]').first.is_disabled()

    vid_gate = page.video.path() if page.video else None
    ctx.close()
    if vid_gate and Path(vid_gate).exists():
        Path(vid_gate).replace(videos_dir / "journey-codex-p0-2-media-gate.webm")

    # Reduced motion check: no forced autoplay, yet real frame still decodes and unlocks
    ctx_rm = browser.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
    ctx_rm.add_init_script(seed_onboarding_done(reduced_motion=True))
    prm = ctx_rm.new_page()
    route_decodable_media(prm)
    prm.goto(f"{preview_url}/?fixture=approved-synthetic&seed=qa-rm", wait_until="domcontentloaded")
    prm.locator("button", has_text="ทักทาย & ท่าพื้นฐาน").first.click()
    drm = prm.locator('[role="dialog"]').last
    drm.locator("button", has_text="ไปต่อ").click()
    drm.locator("button", has_text="ไปทำแบบทดสอบ").click()
    wait_quiz_media_ready(prm)
    rm_autoplay = drm.locator("video").first.evaluate("v => v.hasAttribute('autoplay')")
    rm_paused = drm.locator("video").first.evaluate("v => v.paused")
    ctx_rm.close()

    report["journeys"]["codex_p0_2_media_readiness_gate"] = {
        "stalledVideoMetrics": video_metrics,
        "radioDisabled": radio_disabled,
        "submitDisabled": submit_disabled,
        "resolvedWhileStalled": resolved_while_stalled,
        "unscoredSkipDeferred": first_skipped,
        "unlockedAfterWebm": unlocked_after_webm,
        "reducedMotionNoAutoplay": (not rm_autoplay) and rm_paused,
        "pass": (
            video_metrics["readyState"] == 0
            and video_metrics["videoWidth"] == 0
            and radio_disabled
            and submit_disabled
            and len(resolved_while_stalled) == 0
            and first_skipped
            and unlocked_after_webm
            and (not rm_autoplay)
            and rm_paused
        ),
    }

    # ── CODEX P0-3: Retry State Machine (1-item & 2-item queues + reload) ──────
    ctx = browser.new_context(
        viewport={"width": 390, "height": 844},
        record_video_dir=str(videos_dir),
        record_video_size={"width": 390, "height": 844},
    )
    ctx.add_init_script(seed_onboarding_done())
    page = ctx.new_page()
    route_decodable_media(page)

    # Part A: 1-item queue (no blank screen!)
    page.goto(f"{preview_url}/?fixture=approved-synthetic&seed=qa-r1", wait_until="domcontentloaded")
    wait_app_ready(page)
    page.locator("button", has_text="ทักทาย & ท่าพื้นฐาน").first.click()
    d = page.locator('[role="dialog"]').last
    d.locator("button", has_text="ไปต่อ").click()
    d.locator("button", has_text="ไปทำแบบทดสอบ").click()
    wait_quiz_media_ready(page)
    cp_r1 = page.evaluate(
        f"() => JSON.parse(localStorage.getItem('{QA_APPROVED_NS}kerosign_learning_v1:guest')).activeAttempt.thsl"
    )
    id0, id1 = cp_r1["eligibleTargetIds"][0], cp_r1["eligibleTargetIds"][1]
    wrong0 = next(
        x
        for x in d.locator('input[type="radio"]').evaluate_all("els => els.map(e => e.value)")
        if x != id0
    )
    d.locator(f'label:has(input[value="{wrong0}"])').click()
    d.locator("button", has_text="ตรวจคำตอบ").click()
    d.locator("button", has_text="เก็บไว้ลองอีกครั้งท้ายรอบ").click()
    wait_quiz_media_ready(page)
    d.locator(f'label:has(input[value="{id1}"])').click()
    d.locator("button", has_text="ตรวจคำตอบ").click()
    d.locator("button", has_text="ทวนคำที่เก็บไว้").click()
    wait_quiz_media_ready(page)
    d.locator(f'label:has(input[value="{id0}"])').click()
    d.locator("button", has_text="ตรวจคำตอบ").click()
    page.wait_for_selector("text=ตอบถูกโดยใช้ตัวช่วย", timeout=5000)
    r1_label = "สวัสดี" if id0 == "hello" else "เยี่ยมมาก"
    r1_text = d.inner_text()
    r1_feedback_ok = (r1_label in r1_text) and ("จบบทเรียน" in r1_text)
    page.screenshot(path=str(after_dir / "p0-3-single-retry-feedback.png"), full_page=False)
    d.locator("button", has_text="จบบทเรียน").click()
    d.locator('[data-session-receipt="true"]').wait_for(timeout=10000)
    r1_receipt_ok = (
        d.locator(f'[data-receipt-sign="{id0}"][data-receipt-outcome="assisted"]').count() == 1
        and d.locator(f'[data-receipt-sign="{id1}"][data-receipt-outcome="independent"]').count() == 1
    )

    # Part B: 2-item queue + reload during 'correct' feedback
    page.evaluate(f"() => localStorage.removeItem('{QA_APPROVED_NS}kerosign_learning_v1:guest')")
    page.evaluate(f"() => localStorage.removeItem('{QA_APPROVED_NS}kerosign_progress_v1')")
    page.goto(f"{preview_url}/?fixture=approved-synthetic&seed=qa-r2", wait_until="domcontentloaded")
    wait_app_ready(page)
    page.locator("button", has_text="ทักทาย & ท่าพื้นฐาน").first.click()
    d = page.locator('[role="dialog"]').last
    d.locator("button", has_text="ไปต่อ").click()
    d.locator("button", has_text="ไปทำแบบทดสอบ").click()
    wait_quiz_media_ready(page)
    cp_r2 = page.evaluate(
        f"() => JSON.parse(localStorage.getItem('{QA_APPROVED_NS}kerosign_learning_v1:guest')).activeAttempt.thsl"
    )
    t0, t1 = cp_r2["eligibleTargetIds"][0], cp_r2["eligibleTargetIds"][1]
    for tid in (t0, t1):
        wait_quiz_media_ready(page)
        wrong = next(
            x
            for x in d.locator('input[type="radio"]').evaluate_all("els => els.map(e => e.value)")
            if x != tid
        )
        d.locator(f'label:has(input[value="{wrong}"])').click()
        d.locator("button", has_text="ตรวจคำตอบ").click()
        d.locator("button", has_text="เก็บไว้ลองอีกครั้งท้ายรอบ").click()

    wait_quiz_media_ready(page)
    d.locator(f'label:has(input[value="{t0}"])').click()
    d.locator("button", has_text="ตรวจคำตอบ").click()
    page.wait_for_selector("text=ตอบถูกโดยใช้ตัวช่วย", timeout=5000)
    t0_label = "สวัสดี" if t0 == "hello" else "เยี่ยมมาก"
    r2_text = d.inner_text()
    r2_feedback_ok = (t0_label in r2_text) and ("ไปต่อ" in r2_text) and ("จบบทเรียน" not in r2_text)
    page.screenshot(path=str(after_dir / "p0-3-two-item-retry-feedback.png"), full_page=False)

    # Reload DURING 'correct' feedback — must resume directly on t1!
    page.reload(wait_until="domcontentloaded")
    page.locator("button", has_text="ทำแบบฝึกหัดที่ค้างไว้ต่อ").click()
    wait_quiz_media_ready(page)
    cp_r2_resumed = page.evaluate(
        f"() => JSON.parse(localStorage.getItem('{QA_APPROVED_NS}kerosign_learning_v1:guest')).activeAttempt.thsl"
    )
    r2_resumed_ok = cp_r2_resumed["retryQueue"] == [t1]
    d.locator(f'label:has(input[value="{t1}"])').click()
    d.locator("button", has_text="ตรวจคำตอบ").click()
    page.wait_for_selector("text=ตอบถูกโดยใช้ตัวช่วย", timeout=5000)
    d.locator("button", has_text="จบบทเรียน").click()
    d.locator('[data-session-receipt="true"]').wait_for(timeout=10000)
    r2_receipt_ok = (
        d.locator(f'[data-receipt-sign="{t0}"][data-receipt-outcome="assisted"]').count() == 1
        and d.locator(f'[data-receipt-sign="{t1}"][data-receipt-outcome="assisted"]').count() == 1
    )

    vid_retry = page.video.path() if page.video else None
    ctx.close()
    if vid_retry and Path(vid_retry).exists():
        Path(vid_retry).replace(videos_dir / "journey-codex-p0-3-retry-flow.webm")

    report["journeys"]["codex_p0_3_retry_state_machine"] = {
        "singleFeedbackOk": r1_feedback_ok,
        "singleReceiptOk": r1_receipt_ok,
        "twoItemFeedbackOk": r2_feedback_ok,
        "twoItemResumedOnSecond": r2_resumed_ok,
        "twoItemReceiptOk": r2_receipt_ok,
        "pass": r1_feedback_ok and r1_receipt_ok and r2_feedback_ok and r2_resumed_ok and r2_receipt_ok,
    }

    # ── CODEX P1-3: QA Fixture Storage Namespace Isolation ─────────────────────
    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    normal_seed = {
        "kerosign_progress_v1": json.dumps(
            {
                "signSystem": "thsl",
                "hasSwitchedSystem": False,
                "completedLessons": [],
                "claimedChests": [],
                "claimedQuests": [],
                "xp": 55,
                "gems": 20,
                "hearts": 5,
                "streak": 0,
            }
        ),
        "kerosign_companion_v1:guest": json.dumps(
            {
                "version": 1,
                "saved": ["thsl:father"],
                "recent": [],
                "review": {},
                "studySecondsByDay": {},
                "observedStudyDays": [],
                "bestVerifiedStreak": 0,
                "unlocked": ["hat-lily", "leaf-scarf", "bg-pond"],
                "equipped": {"headwear": "hat-lily", "scarf": "leaf-scarf", "pin": None, "background": "bg-pond"},
                "blossoms": [],
                "rewardEvents": [],
                "resume": {},
                "snackCount": 0,
                "waterCount": 0,
                "firstTryCompleted": False,
            }
        ),
    }
    ctx.add_init_script(seed_onboarding_done(extra_ls=normal_seed))
    page = ctx.new_page()
    route_decodable_media(page)
    page.goto(f"{preview_url}/?fixture=approved-synthetic&seed=qa-iso", wait_until="domcontentloaded")
    banner = page.locator('[data-qa-fixture-banner="approved-synthetic"]')
    banner.wait_for(timeout=15000)
    ns_attr = banner.get_attribute("data-qa-storage-namespace")
    page.locator("button", has_text="ทักทาย & ท่าพื้นฐาน").first.click()
    d = page.locator('[role="dialog"]').last
    d.locator("button", has_text="ไปต่อ").click()
    d.locator("button", has_text="ไปทำแบบทดสอบ").click()
    cp_iso = page.evaluate(
        f"() => JSON.parse(localStorage.getItem('{QA_APPROVED_NS}kerosign_learning_v1:guest')).activeAttempt.thsl"
    )
    for i, tid in enumerate(cp_iso["eligibleTargetIds"]):
        wait_quiz_media_ready(page)
        d.locator(f'label:has(input[value="{tid}"])').click()
        d.locator("button", has_text="ตรวจคำตอบ").click()
        d.locator("button", has_text="ไปต่อ" if i == 0 else "จบบทเรียน").click()
    d.locator('[data-session-receipt="true"]').wait_for(timeout=10000)
    # Reload QA URL to confirm QA state persisted within its own namespace
    page.reload(wait_until="domcontentloaded")
    wait_app_ready(page)
    qa_persisted = page.evaluate(
        f"() => Object.keys(JSON.parse(localStorage.getItem('{QA_APPROVED_NS}kerosign_learning_v1:guest') || '{{}}').signRecords || {{}}).length === 2"
    )
    # Return to ordinary URL: ordinary data MUST remain untouched!
    page.goto(preview_url, wait_until="domcontentloaded")
    wait_app_ready(page)
    no_banner_normal = page.locator("[data-qa-fixture-banner]").count() == 0
    normal_prog = page.evaluate("() => JSON.parse(localStorage.getItem('kerosign_progress_v1'))")
    normal_learn_raw = page.evaluate("() => localStorage.getItem('kerosign_learning_v1:guest')")
    page.locator("nav").get_by_role("button", name="ฉัน", exact=True).click()
    page.wait_for_selector("text=ผลการประเมินภาษามือไทย (ThSL)", timeout=10000)
    profile_text = page.locator("main").inner_text()
    normal_clean = ("0/22" in profile_text) and (
        page.evaluate(
            "() => { const el = [...document.querySelectorAll('main *')].find(e => e.textContent?.trim() === 'จำได้เอง'); return el?.parentElement?.innerText || ''; }"
        ).strip().startswith("0\n")
        or "0\nจำได้เอง" in profile_text
        or "0 จำได้เอง" in profile_text
    )
    page.screenshot(path=str(after_dir / "p1-3-normal-profile-clean.png"), full_page=False)
    ctx.close()

    report["journeys"]["codex_p1_3_qa_storage_isolation"] = {
        "namespaceAttr": ns_attr,
        "qaPersistedAcrossReload": qa_persisted,
        "noBannerOnNormalUrl": no_banner_normal,
        "normalXpPreserved": normal_prog["xp"] == 55 and normal_prog["completedLessons"] == [],
        "normalLearningClean": normal_learn_raw is None,
        "normalProfileZero": normal_clean,
        "pass": (
            ns_attr == QA_APPROVED_NS
            and qa_persisted
            and no_banner_normal
            and normal_prog["xp"] == 55
            and normal_prog["completedLessons"] == []
            and normal_learn_raw is None
            and normal_clean
        ),
    }

    # ── 2) Four-lesson Level 1 Chest Unlock & Double-Claim Dedup ───────────────
    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    pre_chest = {
        f"{QA_APPROVED_NS}kerosign_progress_v1": json.dumps(
            {
                "signSystem": "thsl",
                "hasSwitchedSystem": False,
                "completedLessons": ["1.1", "1.2", "1.3", "1.4"],
                "claimedChests": [],
                "claimedQuests": [],
                "xp": 190,
                "gems": 105,
                "hearts": 5,
                "streak": 1,
            }
        )
    }
    ctx.add_init_script(seed_onboarding_done(extra_ls=pre_chest))
    page = ctx.new_page()
    page.goto(f"{preview_url}/?fixture=approved-synthetic", wait_until="domcontentloaded")
    wait_app_ready(page)
    lv1_hdr = page.locator("section button", has_text="LV 1").first
    if lv1_hdr.get_attribute("aria-expanded") != "true":
        lv1_hdr.click()
    chest_btn = page.locator("button", has_text="เปิดหีบรับ +40 อัญมณี")
    chest_btn.wait_for(state="visible", timeout=10000)
    chest_btn.click()
    page.wait_for_selector("text=ได้รับ +40 อัญมณีแล้ว", timeout=5000)
    gems_after_chest = page.evaluate(
        f"() => JSON.parse(localStorage.getItem('{QA_APPROVED_NS}kerosign_progress_v1')).gems"
    )
    chest_disabled = page.locator("button", has_text="เปิดหีบสมบัติแล้ว").is_disabled()
    page.screenshot(path=str(after_dir / "level1-chest-unlocked.png"), full_page=False)
    report["journeys"]["four_lesson_chest"] = {
        "gemsAfterChest": gems_after_chest,
        "chestDisabledAfterClaim": chest_disabled,
        "pass": gems_after_chest == 145 and chest_disabled,
    }
    ctx.close()

    # ── 3) Mixed Synthetic Fixture (assess hello, defer pending good-job) ──────
    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    ctx.add_init_script(seed_onboarding_done())
    page = ctx.new_page()
    route_decodable_media(page)
    page.goto(f"{preview_url}/?fixture=mixed-synthetic&seed=qa-mix-pw", wait_until="domcontentloaded")
    page.wait_for_selector('[data-qa-fixture-banner="mixed-synthetic"]', timeout=15000)
    page.locator("button", has_text="ทักทาย & ท่าพื้นฐาน").first.click()
    dialog = page.locator('[role="dialog"]')
    dialog.locator("button", has_text="ไปต่อ").click()
    dialog.locator("button", has_text="ไปทำแบบทดสอบ").click()
    wait_quiz_media_ready(page)
    dialog.locator('label:has(input[value="hello"])').click()
    dialog.locator("button", has_text="ตรวจคำตอบ").click()
    dialog.locator("button", has_text="จบบทเรียน").click()
    receipt = dialog.locator('[data-session-receipt="true"]')
    receipt.wait_for(state="visible", timeout=10000)
    page.wait_for_timeout(450)
    page.screenshot(path=str(after_dir / "lesson-1-1-mixed-receipt.png"), full_page=False)
    mixed_hello = receipt.locator('[data-receipt-sign="hello"]').get_attribute("data-receipt-outcome")
    mixed_good = receipt.locator('[data-receipt-sign="good-job"]').get_attribute("data-receipt-outcome")
    report["journeys"]["mixed_synthetic"] = {
        "helloOutcome": mixed_hello,
        "goodJobOutcome": mixed_good,
        "pass": mixed_hello == "independent" and mixed_good == "deferred",
    }
    ctx.close()

    # ── 4) Real Unreviewed Catalog + Reduced Motion Video + Dictionary Checks ──
    ctx = browser.new_context(
        viewport={"width": 390, "height": 844},
        reduced_motion="reduce",
        record_video_dir=str(videos_dir),
        record_video_size={"width": 390, "height": 844},
    )
    ctx.add_init_script(seed_onboarding_done())
    page = ctx.new_page()
    c_err, p_err = attach_error_collectors(page)
    route_decodable_media(page)
    page.goto(preview_url, wait_until="domcontentloaded")
    wait_app_ready(page)
    no_qa_banner = page.locator("[data-qa-fixture-banner]").count() == 0

    page.wait_for_timeout(6200)
    idle_companion = page.evaluate(
        "() => { const raw = localStorage.getItem('kerosign_companion_v1:guest'); return raw ? JSON.parse(raw) : null; }"
    )
    idle_sec = sum((idle_companion or {}).get("studySecondsByDay", {}).values())
    (logs_dir / "after-idle-map-timer.json").write_text(
        json.dumps(
            {
                "waitedMs": 6200,
                "studySecondsByDay": (idle_companion or {}).get("studySecondsByDay", {}),
                "observedStudyDays": (idle_companion or {}).get("observedStudyDays", []),
                "note": "Phase 2 deliberate study timer accrues 0s while sitting idle on Learn map.",
            },
            indent=2,
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )

    page.locator('button[aria-label*="ขอบคุณ & ขอโทษ"]').first.click()
    dialog = page.locator('[role="dialog"]')
    dialog.wait_for(state="visible", timeout=10000)
    page.wait_for_timeout(300)
    page.screenshot(path=str(after_dir / "lesson-1-2-real-preview.png"), full_page=False)
    is_unscored_preview = "ดูประกอบ" in dialog.inner_text()

    dialog.locator("button", has_text="ไปต่อ").click()
    page.wait_for_timeout(200)
    step2_text = dialog.locator("h1").inner_text()
    dialog.locator("button", has_text="ฝึกในกระจก").click()
    page.wait_for_selector("main header button:has-text('เรียน')", timeout=10000)
    page.locator("main header button", has_text="เรียน").click()
    page.wait_for_selector('[role="dialog"] h1', timeout=10000)
    returned_step_text = page.locator('[role="dialog"] h1').inner_text()
    page.locator('[role="dialog"] button[aria-label="ปิด"]').click()

    page.locator("button", has_text="ทักทายเพื่อนร่วมชั้น").first.click()
    page.wait_for_selector('[role="dialog"]', timeout=10000)
    scenario_note = "ฝึกแยกทีละท่า" in page.locator('[role="dialog"]').inner_text()
    page.locator('[role="dialog"] button[aria-label="ปิด"]').click()

    page.locator('[data-testid="open-draft-shelf-btn"]').click()
    page.wait_for_selector('[data-draft-shelf-banner="true"]', timeout=10000)
    page.wait_for_timeout(200)
    page.screenshot(path=str(after_dir / "draft-shelf-honest.png"), full_page=False)
    run_axe(page, "draft-shelf", axe_source, report["axe"])
    draft_has_zero = "0/4" in page.locator("main").inner_text()
    page.locator("button", has_text="กลับไปเรียนภาษามือไทย (ThSL)").click()

    page.locator("nav button", has_text="ค้นคำ").click()
    page.wait_for_selector("#ks-dict-search", timeout=10000)
    page.fill("#ks-dict-search", "พ่อ")
    page.wait_for_timeout(200)
    father_hidden_notice = "พ่อ" in page.locator("main").inner_text()
    page.locator("button", has_text="แสดงรายการที่ยังไม่มีคลิปด้วย").first.click()
    page.wait_for_selector('main button:has-text("พ่อ")', timeout=10000)
    father_recovered = True

    page.locator("button", has_text="แยกตัวอักษร").click()
    page.fill("#ks-speller-input", "เก้าอี้ Kero 🐸")
    page.wait_for_timeout(200)
    speller_text = page.locator("main").inner_text()
    speller_ok = "ก้" in speller_text and "อี้" in speller_text and "ไม่รองรับ" in speller_text
    page.screenshot(path=str(after_dir / "dict-letter-breakdown-and-gate.png"), full_page=False)
    run_axe(page, "dictionary-letter-breakdown", axe_source, report["axe"])

    page.locator("#ks-dict-search").fill("")
    word_btn = page.locator("main button", has_text="สวัสดี").first
    word_btn.click()
    page.wait_for_selector('[role="dialog"]', timeout=10000)
    compare_blocked = page.locator('[role="dialog"] button:has-text("เทียบระบบภาษามือ")').count() == 0
    page.screenshot(path=str(after_dir / "dict-unreviewed-detail.png"), full_page=False)
    run_axe(page, "dictionary-detail-sheet", axe_source, report["axe"])
    page.keyboard.press("Escape")
    page.wait_for_timeout(150)

    page.locator("nav button", has_text="ฉัน").click()
    page.wait_for_timeout(300)
    run_axe(page, "profile-pond", axe_source, report["axe"])
    page.screenshot(path=str(after_dir / "profile-separated-progress.png"), full_page=False)
    page.locator("button", has_text="ตั้งค่า").click()
    page.wait_for_selector('[role="dialog"]', timeout=10000)
    run_axe(page, "settings-dialog", axe_source, report["axe"])
    page.keyboard.press("Escape")

    vid_path2 = page.video.path() if page.video else None
    ctx.close()
    if vid_path2 and Path(vid_path2).exists():
        Path(vid_path2).replace(videos_dir / "journey-reduced-motion-pending-and-dict.webm")

    report["journeys"]["real_pending_and_phase1_regressions"] = {
        "noQaBanner": no_qa_banner,
        "idleMapSeconds": idle_sec,
        "isUnscoredPreview": is_unscored_preview,
        "mirrorRoundTripStep2Match": step2_text == returned_step_text,
        "scenarioPracticeOnly": scenario_note,
        "draftZeroLeakage": draft_has_zero,
        "fatherRecovered": father_hidden_notice and father_recovered,
        "letterBreakdownOk": speller_ok,
        "unreviewedCompareBlocked": compare_blocked,
        "consoleErrors": c_err,
        "pageErrors": p_err,
        "pass": (
            no_qa_banner
            and idle_sec == 0
            and is_unscored_preview
            and step2_text == returned_step_text
            and scenario_note
            and draft_has_zero
            and father_recovered
            and speller_ok
            and compare_blocked
            and len(p_err) == 0
        ),
    }

    # ── 5) Media Failure Mid-Quiz & Offline Test ───────────────────────────────
    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    ctx.add_init_script(seed_onboarding_done())
    page = ctx.new_page()
    page.route("**/*.mp4*", lambda route: route.abort())
    page.goto(f"{preview_url}/?fixture=approved-synthetic&seed=qa-mf", wait_until="domcontentloaded")
    page.wait_for_selector('[data-qa-fixture-banner="approved-synthetic"]', timeout=15000)
    page.locator("button", has_text="ทักทาย & ท่าพื้นฐาน").first.click()
    dialog = page.locator('[role="dialog"]')
    dialog.locator("button", has_text="ไปต่อ").click()
    dialog.locator("button", has_text="ไปทำแบบทดสอบ").click()
    page.wait_for_timeout(1200)
    alert_visible = dialog.locator('[role="alert"]').count() > 0
    page.screenshot(path=str(after_dir / "media-failed-fallback.png"), full_page=False)
    if alert_visible:
        dialog.locator("button", has_text="ดูคำอธิบายแบบไม่นับคะแนนและไปต่อ").click()
    page.keyboard.press("Escape")
    ctx.set_offline(True)
    page.wait_for_timeout(200)
    page.locator("nav button", has_text="ค้นคำ").click()
    page.wait_for_selector("#ks-dict-search", timeout=5000)
    ctx.set_offline(False)
    offline_survived = page.locator("#ks-app-frame").is_visible()
    report["journeys"]["media_failure_and_offline"] = {
        "alertPausedScoredChoices": alert_visible,
        "offlineSurvived": offline_survived,
        "pass": alert_visible and offline_survived,
    }
    ctx.close()

    # ── 5b) Delayed Recall Due Review + Keyboard Focus Trap/Restore ────────────
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, timezone_id="UTC")
    overdue_companion = {
        "version": 1,
        "saved": [],
        "recent": [],
        "review": {
            "thsl:hello": {
                "stage": 0,
                "dueDay": "2026-12-01",
                "missed": True,
                "lastPracticedDay": "2026-11-30",
            }
        },
        "studySecondsByDay": {},
        "observedStudyDays": [],
        "bestVerifiedStreak": 0,
        "unlocked": ["hat-lily", "leaf-scarf", "bg-pond"],
        "equipped": {"headwear": "hat-lily", "scarf": "leaf-scarf", "pin": None, "background": "bg-pond"},
        "blossoms": [],
        "rewardEvents": [],
        "resume": {},
        "snackCount": 0,
        "waterCount": 0,
        "firstTryCompleted": False,
    }
    ctx.add_init_script(
        seed_onboarding_done(
            extra_ls={f"{QA_APPROVED_NS}kerosign_companion_v1:guest": json.dumps(overdue_companion)}
        )
    )
    page = ctx.new_page()
    route_decodable_media(page)
    page.goto(f"{preview_url}/?fixture=approved-synthetic&seed=qa-due", wait_until="domcontentloaded")
    wait_app_ready(page)
    review_btn = page.locator("button", has_text="ทบทวน 1 คำ")
    review_btn.wait_for(state="visible", timeout=10000)
    review_btn.click()
    dialog = page.locator('[role="dialog"]')
    wait_quiz_media_ready(page)
    page.wait_for_timeout(80)
    page.keyboard.press("Tab")
    inside_after_tab = page.evaluate("() => Boolean(document.activeElement?.closest('[role=\"dialog\"]'))")
    page.keyboard.press("Shift+Tab")
    inside_after_shift = page.evaluate("() => Boolean(document.activeElement?.closest('[role=\"dialog\"]'))")
    dialog.locator('label:has(input[value="hello"])').click()
    dialog.locator("button", has_text="ตรวจคำตอบ").click()
    page.wait_for_selector("text=จำได้ด้วยตนเอง", timeout=5000)
    dialog.locator("button", has_text="จบบทเรียน").click()
    receipt = dialog.locator('[data-session-receipt="true"]')
    receipt.wait_for(state="visible", timeout=10000)
    page.wait_for_timeout(450)
    blossom_shown = "ดอกบัวบานที่สระเคโระแล้ว" in receipt.inner_text()
    delayed_label = "ทบทวนตามกำหนด" in receipt.inner_text()
    page.screenshot(path=str(after_dir / "due-review-delayed-receipt.png"), full_page=False)
    page.keyboard.press("Escape")
    page.wait_for_timeout(150)
    report["journeys"]["delayed_review_and_keyboard"] = {
        "blossomShown": blossom_shown,
        "delayedLabelShown": delayed_label,
        "focusTrapOk": inside_after_tab and inside_after_shift,
        "pass": blossom_shown and delayed_label and inside_after_tab and inside_after_shift,
    }
    ctx.close()

    # ── 6) Legacy Migration + Storage Denial ───────────────────────────────────
    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    legacy_ls = {
        "kerosign_progress_v1": json.dumps(
            {
                "signSystem": "thsl",
                "hasSwitchedSystem": True,
                "completedLessons": ["1.1"],
                "claimedChests": [],
                "claimedQuests": [],
                "xp": 120,
                "gems": 90,
                "hearts": 4,
                "streak": 3,
            }
        )
    }
    ctx.add_init_script(seed_onboarding_done(extra_ls=legacy_ls))
    page = ctx.new_page()
    page.goto(preview_url, wait_until="domcontentloaded")
    wait_app_ready(page)
    thsl_header_ok = "1/4" in page.locator("main").inner_text()
    page.locator('[data-testid="open-draft-shelf-btn"]').click()
    page.wait_for_selector('[data-draft-shelf-banner="true"]', timeout=10000)
    draft_zero_after_mig = "0/4" in page.locator("main").inner_text()
    legacy_kept = page.evaluate("() => JSON.parse(localStorage.getItem('kerosign_progress_v1')).xp === 120")
    report["journeys"]["legacy_migration"] = {
        "thslShows1of4": thsl_header_ok,
        "draftShows0of4": draft_zero_after_mig,
        "legacyBalancesPreserved": legacy_kept,
        "pass": thsl_header_ok and draft_zero_after_mig and legacy_kept,
    }
    ctx.close()

    ctx = browser.new_context(viewport={"width": 320, "height": 568})
    ctx.add_init_script(
        """
        Storage.prototype.getItem = function(k) { throw new DOMException('blocked', 'SecurityError'); };
        """
    )
    page = ctx.new_page()
    page.goto(preview_url, wait_until="domcontentloaded")
    page.wait_for_selector("[data-storage-warning]", timeout=10000)
    skip_btn = page.locator("button", has_text="ข้ามไปเลือกบทเรียน")
    if skip_btn.count() > 0:
        skip_btn.first.click()
        page.wait_for_timeout(150)
    page.evaluate("() => { document.documentElement.style.fontSize = '32px'; }")
    page.wait_for_timeout(200)
    geom_200 = measure_frame(page)
    page.screenshot(path=str(after_dir / "storage-warning-320-200pct.png"), full_page=False)
    report["journeys"]["storage_denied_200pct"] = {
        "geom": geom_200,
        "bannerVisible": page.locator("[data-storage-warning]").count() > 0,
        "pass": not geom_200["overflow"] and page.locator("[data-storage-warning]").count() > 0,
    }
    ctx.close()

    # ── 7) Separate 2x Real Zoom + English + Normal A+ + Dev URL Smoke ─────────
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    ctx.add_init_script(seed_onboarding_done(lang="en", large_text=True))
    page = ctx.new_page()
    c_err, p_err = attach_error_collectors(page)
    page.goto(dev_url, wait_until="domcontentloaded")
    wait_app_ready(page)
    a_plus_hits = check_descendant_overflow(page, "main")
    page.evaluate("() => { document.body.style.zoom = '2'; }")
    page.wait_for_timeout(200)
    geom_dev_en = measure_frame(page)
    page.evaluate("() => { document.body.style.zoom = '1'; }")
    page.screenshot(path=str(after_dir / "dev-en-large-text.png"), full_page=False)
    report["journeys"]["dev_server_en_and_2x_zoom"] = {
        "devUrl": dev_url,
        "enLoaded": "Active track" in page.locator("main").inner_text(),
        "aPlusHits": a_plus_hits,
        "zoom2xFrameOk": not geom_dev_en["frameOverflow"],
        "pageErrors": p_err,
        "pass": "Active track" in page.locator("main").inner_text() and len(a_plus_hits) == 0 and len(p_err) == 0,
    }
    ctx.close()

    # ── 8) Onboarding Axe ──────────────────────────────────────────────────────
    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    page = ctx.new_page()
    page.goto(preview_url, wait_until="domcontentloaded")
    page.wait_for_selector('[role="dialog"]', timeout=10000)
    run_axe(page, "onboarding-welcome", axe_source, report["axe"])
    page.screenshot(path=str(after_dir / "onboarding-welcome.png"), full_page=False)
    ctx.close()

    # ── CODEX R1 (Dev Server): Reload BEFORE retry with seed qa-pw-1 ───────────
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale="th-TH")
    ctx.add_init_script(seed_onboarding_done())
    page = ctx.new_page()
    route_decodable_media(page)
    page.goto(f"{dev_url}&fixture=approved-synthetic&seed=qa-pw-1", wait_until="domcontentloaded")
    wait_app_ready(page)
    page.locator("button", has_text="ทักทาย & ท่าพื้นฐาน").first.click()
    d = page.locator('[role="dialog"]').last
    d.locator("button", has_text="ไปต่อ").click()
    d.locator("button", has_text="ไปทำแบบทดสอบ").click()
    wait_quiz_media_ready(page)
    cp_d = page.evaluate(
        f"() => JSON.parse(localStorage.getItem('{QA_APPROVED_NS}kerosign_learning_v1:guest')).activeAttempt.thsl"
    )
    da, db = cp_d["eligibleTargetIds"][0], cp_d["eligibleTargetIds"][1]
    d_wrong = next(
        x for x in d.locator('input[type="radio"]').evaluate_all("els => els.map(e => e.value)") if x != da
    )
    d.locator(f'label:has(input[value="{d_wrong}"])').click()
    d.locator("button", has_text="ตรวจคำตอบ").click()
    d.locator("button", has_text="เก็บไว้ลองอีกครั้งท้ายรอบ").click()
    wait_quiz_media_ready(page)
    d.locator(f'label:has(input[value="{db}"])').click()
    d.locator("button", has_text="ตรวจคำตอบ").click()
    page.reload(wait_until="domcontentloaded")
    page.locator("button", has_text="ทำแบบฝึกหัดที่ค้างไว้ต่อ").click()
    wait_quiz_media_ready(page)
    cp_dr = page.evaluate(
        f"() => JSON.parse(localStorage.getItem('{QA_APPROVED_NS}kerosign_learning_v1:guest')).activeAttempt.thsl"
    )
    d = page.locator('[role="dialog"]').last
    d.locator(f'label:has(input[value="{da}"])').click()
    d.locator("button", has_text="ตรวจคำตอบ").click()
    d.locator("button", has_text="จบบทเรียน").click()
    rec_d = d.locator('[data-session-receipt="true"]')
    rec_d.wait_for(state="visible", timeout=10000)
    ctx.close()
    report["journeys"]["codex_r1_reload_before_retry_dev"] = {
        "resumedPhase": cp_dr["phase"],
        "receiptVisible": True,
        "pass": cp_dr["phase"] == "retry",
    }

    # ── CODEX R2: Reset Boundary Durability (matching scoped.py + fresh onboarding) ─
    ctx = browser.new_context(
        viewport={"width": 390, "height": 844},
        locale="th-TH",
        record_video_dir=str(videos_dir),
        record_video_size={"width": 390, "height": 844},
    )
    ctx.add_init_script(seed_onboarding_done())
    page = ctx.new_page()
    route_decodable_media(page)
    page.goto(preview_url, wait_until="domcontentloaded")
    wait_app_ready(page)
    page.evaluate(
        """() => {
            localStorage.setItem('kerosign_companion_v1:guest', JSON.stringify({version: 1, firstTryCompleted: true}));
            localStorage.setItem('kerosign_progress_v1', JSON.stringify({signSystem: 'thsl', completedLessons: ['1.1'], xp: 30, claimedChests: [], gems: 5, hearts: 5, streak: 1}));
        }"""
    )
    page.reload(wait_until="domcontentloaded")
    wait_app_ready(page)
    page.locator("button", has_text="ขอความช่วยเหลืออย่างสุภาพ").first.click()
    page.wait_for_timeout(200)
    page.keyboard.press("Escape")
    page.wait_for_timeout(200)
    legacy_migrated = page.evaluate(
        "() => Boolean(JSON.parse(localStorage.getItem('kerosign_learning_v1:guest') || '{}').signRecords?.['thsl:hello']?.legacyUnverified)"
    )
    page.locator("nav").get_by_role("button", name="ฉัน", exact=True).click()
    page.locator("button", has_text="ตั้งค่า").click()
    page.locator("button", has_text="เลือกล้างข้อมูลบนเครื่อง").click()
    checks = page.locator('[role="dialog"]').last.locator('input[type="checkbox"]')
    checks.first.wait_for()
    for i in range(4):
        checks.nth(i).set_checked(i == 0)
    page.locator("button", has_text="ยืนยันล้างข้อมูลที่เลือก").click()
    page.wait_for_timeout(300)
    page.reload(wait_until="domcontentloaded")
    wait_app_ready(page)
    page.locator("button", has_text="ขอความช่วยเหลืออย่างสุภาพ").first.click()
    page.wait_for_timeout(200)
    page.keyboard.press("Escape")
    page.wait_for_timeout(250)
    page.reload(wait_until="domcontentloaded")
    wait_app_ready(page)
    page.locator("button", has_text="ทำแบบฝึกหัดที่ค้างไว้ต่อ").click()
    page.wait_for_timeout(300)
    wait_settled_for_axe(page)
    page.screenshot(path=str(after_dir / "r2-scenario-after-two-reloads.png"), full_page=False)
    r2_state = page.evaluate(
        "() => ({ learn: JSON.parse(localStorage.getItem('kerosign_learning_v1:guest') || '{}'), comp: JSON.parse(localStorage.getItem('kerosign_companion_v1:guest') || '{}') })"
    )
    # Verify genuine new onboarding still creates fresh non-legacy thsl:hello
    page.evaluate("() => localStorage.removeItem('kerosign_onboarding_done_v1')")
    page.reload(wait_until="domcontentloaded")
    page.locator("button", has_text="ลองฝึกคำแรก").click()
    page.locator("button", has_text="ลองทายคำนี้ดู").click()
    page.locator('label:has(input[value="hello"])').click()
    page.locator("button", has_text="ตรวจคำตอบ").click()
    page.wait_for_timeout(250)
    fresh_rec = page.evaluate(
        "() => JSON.parse(localStorage.getItem('kerosign_learning_v1:guest') || '{}').signRecords?.['thsl:hello']"
    )
    vid_r2 = page.video.path() if page.video else None
    ctx.close()
    if vid_r2 and Path(vid_r2).exists():
        Path(vid_r2).replace(videos_dir / "journey-r2-reset-durability.webm")

    report["journeys"]["codex_r2_reset_boundary_durability"] = {
        "legacyMigratedBeforeReset": legacy_migrated,
        "companionFirstTryKept": r2_state["comp"].get("firstTryCompleted") is True,
        "suppressedAfterTwoReloads": r2_state["learn"].get("legacyImportSuppressed") is True,
        "helloAbsentAfterTwoReloads": "thsl:hello" not in (r2_state["learn"].get("signRecords") or {}),
        "guidedEmptyAfterTwoReloads": r2_state["learn"].get("onboardingGuidedSignIds") == [],
        "freshOnboardingAllowed": bool(fresh_rec and fresh_rec.get("status") == "guided-onboarding" and not fresh_rec.get("legacyUnverified")),
        "pass": (
            legacy_migrated
            and r2_state["comp"].get("firstTryCompleted") is True
            and r2_state["learn"].get("legacyImportSuppressed") is True
            and "thsl:hello" not in (r2_state["learn"].get("signRecords") or {})
            and r2_state["learn"].get("onboardingGuidedSignIds") == []
            and bool(fresh_rec and fresh_rec.get("status") == "guided-onboarding" and not fresh_rec.get("legacyUnverified"))
        ),
    }

    # ── CODEX R4: Removed Observation Sign Recovery (partial + all-missing) ────
    ctx = browser.new_context(
        viewport={"width": 390, "height": 844},
        locale="th-TH",
        record_video_dir=str(videos_dir),
        record_video_size={"width": 390, "height": 844},
    )
    ctx.add_init_script(seed_onboarding_done())
    page = ctx.new_page()
    route_decodable_media(page)
    page.goto(preview_url, wait_until="domcontentloaded")
    wait_app_ready(page)
    page.locator("button", has_text="ทักทาย & ท่าพื้นฐาน").first.click()
    page.locator('[role="dialog"]').last.locator("button", has_text="ไปต่อ").click()
    page.keyboard.press("Escape")
    page.wait_for_timeout(200)
    page.evaluate(
        """() => {
            const k = 'kerosign_learning_v1:guest';
            const s = JSON.parse(localStorage.getItem(k));
            s.activeAttempt.thsl.signIds[1] = 'old-removed-id';
            s.activeAttempt.thsl.deferredReasons = { hello: 'pending-review', 'old-removed-id': 'pending-review' };
            localStorage.setItem(k, JSON.stringify(s));
        }"""
    )
    page.reload(wait_until="domcontentloaded")
    page.locator("button", has_text="ทำแบบฝึกหัดที่ค้างไว้ต่อ").click()
    rec_r4 = page.locator('[data-session-receipt="true"]')
    rec_r4.wait_for(state="visible", timeout=10000)
    wait_settled_for_axe(page)
    page.screenshot(path=str(after_dir / "r4-removed-sign-recovery.png"), full_page=False)
    r4_partial_ok = (
        rec_r4.locator('[data-receipt-sign="old-removed-id"]').count() == 1
        and "รายการถูกปรับเปลี่ยน" in rec_r4.inner_text()
        and "รายการคำศัพท์ที่ถูกนำออกแล้ว" in rec_r4.inner_text()
        and "old-removed-id" not in rec_r4.inner_text()
    )
    r4_partial_no_phantom = page.evaluate(
        "() => !JSON.parse(localStorage.getItem('kerosign_learning_v1:guest')).signRecords['thsl:old-removed-id']"
    )
    page.reload(wait_until="domcontentloaded")
    wait_app_ready(page)
    r4_no_loop_partial = page.locator("button", has_text="ทำแบบฝึกหัดที่ค้างไว้ต่อ").count() == 0

    # All-missing checkpoint: ZERO XP/gems awarded, honest update notice, no resume loop
    xp_before_all_missing = page.evaluate(
        "() => JSON.parse(localStorage.getItem('kerosign_progress_v1') || '{}').xp || 0"
    )
    page.evaluate(
        """() => {
            const k = 'kerosign_learning_v1:guest';
            const s = JSON.parse(localStorage.getItem(k) || '{}');
            s.activeAttempt = {
                thsl: {
                    attemptId: 'lesson:thsl:1.2:all-missing-test',
                    attemptSeed: 'all-missing-test',
                    kind: 'lesson',
                    system: 'thsl',
                    lessonId: '1.2',
                    levelNum: 1,
                    signIds: ['gone-1', 'gone-2'],
                    eligibleTargetIds: [],
                    deferredReasons: { 'gone-1': 'pending-review', 'gone-2': 'pending-review' },
                    phase: 'observe',
                    observeIdx: 0,
                    quizIdx: 0,
                    retryQueue: [],
                    retryIdx: 0,
                    answeredTargetId: null,
                    retryLoopsCompleted: 0,
                    maxRetryLoops: 2,
                    observedIds: [],
                    firstOutcomes: {},
                    assistedIds: [],
                    resolvedIds: [],
                    wrongCountBySign: {},
                    hintUsedBySign: {},
                    dueTargetIds: [],
                    updatedAt: '2026-12-23T00:00:00.000Z',
                }
            };
            localStorage.setItem(k, JSON.stringify(s));
        }"""
    )
    page.reload(wait_until="domcontentloaded")
    page.locator("button", has_text="ทำแบบฝึกหัดที่ค้างไว้ต่อ").click()
    rec_all = page.locator('[data-session-receipt="true"]')
    rec_all.wait_for(state="visible", timeout=10000)
    r4_all_msg = "รายการบทเรียนนี้ถูกปรับเปลี่ยนแล้ว" in rec_all.inner_text()
    r4_no_xp_box = "+30 XP" not in rec_all.inner_text()
    page.reload(wait_until="domcontentloaded")
    wait_app_ready(page)
    xp_after_all_missing = page.evaluate(
        "() => JSON.parse(localStorage.getItem('kerosign_progress_v1') || '{}').xp || 0"
    )
    r4_no_loop_all = page.locator("button", has_text="ทำแบบฝึกหัดที่ค้างไว้ต่อ").count() == 0
    vid_r4 = page.video.path() if page.video else None
    ctx.close()
    if vid_r4 and Path(vid_r4).exists():
        Path(vid_r4).replace(videos_dir / "journey-r4-removed-sign-recovery.webm")

    report["journeys"]["codex_r4_removed_sign_recovery"] = {
        "partialReceiptHonest": r4_partial_ok,
        "partialNoPhantomRecord": r4_partial_no_phantom,
        "partialNoResumeLoop": r4_no_loop_partial,
        "allMissingNoticeShown": r4_all_msg,
        "allMissingNoXpBox": r4_no_xp_box,
        "allMissingNoXpAwarded": xp_after_all_missing == xp_before_all_missing,
        "allMissingNoResumeLoop": r4_no_loop_all,
        "pass": (
            r4_partial_ok
            and r4_partial_no_phantom
            and r4_no_loop_partial
            and r4_all_msg
            and r4_no_xp_box
            and xp_after_all_missing == xp_before_all_missing
            and r4_no_loop_all
        ),
    }

    # ── CODEX QA: Repeated Settled Axe Contrast Checks (3 normal + 1 reduced) ──
    qa_runs = []
    for idx in range(4):
        is_rm = idx == 3
        ctx_q = browser.new_context(
            viewport={"width": 390, "height": 844},
            reduced_motion="reduce" if is_rm else "no-preference",
        )
        ctx_q.add_init_script(seed_onboarding_done(reduced_motion=is_rm))
        pq = ctx_q.new_page()
        route_decodable_media(pq)
        pq.goto(f"{preview_url}/?fixture=approved-synthetic&seed=qa-axe-{idx}", wait_until="domcontentloaded")
        wait_app_ready(pq)
        pq.locator("button", has_text="ทักทาย & ท่าพื้นฐาน").first.click()
        pq.wait_for_selector('[role="dialog"]', timeout=10000)
        run_axe(pq, f"lesson-1-1-settled-repeat-{idx}", axe_source, report["axe"])
        last_entry = report["axe"][-1]
        qa_runs.append({
            "run": idx,
            "reducedMotion": is_rm,
            "settled": last_entry["settle"]["settled"],
            "timedOut": last_entry["settle"]["timedOut"],
            "waitedMs": last_entry["settle"]["waitedMs"],
            "violations": len(last_entry["violations"]),
            "severe": last_entry["severeCount"],
        })
        ctx_q.close()

    report["journeys"]["codex_qa_contrast_settled_repeated"] = {
        "runs": qa_runs,
        "pass": all(r["settled"] and not r["timedOut"] and r["violations"] == 0 and r["severe"] == 0 for r in qa_runs),
    }

    # ── CODEX R5 (Dev Server + Companion-only reset keeps learning checkpoint) ──
    ctx_r5d = browser.new_context(viewport={"width": 390, "height": 844}, locale="th-TH")
    ctx_r5d.add_init_script(seed_onboarding_done())
    prd = ctx_r5d.new_page()
    route_decodable_media(prd)
    prd.goto(dev_url, wait_until="domcontentloaded")
    wait_app_ready(prd)
    prd.locator('button[aria-label*="ขอบคุณ & ขอโทษ"]').first.click()
    prd.locator('[role="dialog"]').last.locator("button", has_text="ไปต่อ").click()
    prd.wait_for_selector('[role="dialog"] :text("2/2")', timeout=5000)
    prd.keyboard.press("Escape")
    prd.wait_for_timeout(300)
    # Companion-only reset keeps activeAttempt and still resumes 2/2
    prd.locator("nav").get_by_role("button", name="ฉัน", exact=True).click()
    prd.locator("button", has_text="ตั้งค่า").click()
    prd.locator("button", has_text="เลือกล้างข้อมูลบนเครื่อง").click()
    chk_c = prd.locator('[role="dialog"]').last.locator('input[type="checkbox"]')
    chk_c.first.wait_for()
    for i in range(4):
        chk_c.nth(i).set_checked(i == 1)
    prd.locator('[role="dialog"]').last.locator("button", has_text="ยืนยันล้างข้อมูลที่เลือก").click()
    prd.wait_for_timeout(300)
    prd.locator("nav").get_by_role("button", name="เรียน", exact=True).click()
    comp_only_ok = prd.locator("button", has_text="ทำแบบฝึกหัดที่ค้างไว้ต่อ").count() == 1
    prd.locator("button", has_text="ทำแบบฝึกหัดที่ค้างไว้ต่อ").first.click()
    comp_only_step2 = "ขอบคุณ & ขอโทษ · 2/2" in prd.locator('[role="dialog"]').last.inner_text()
    prd.keyboard.press("Escape")
    prd.wait_for_timeout(300)
    # Progress-only reset on dev server clears both and starts 1.2 at 1/2
    prd.locator("nav").get_by_role("button", name="ฉัน", exact=True).click()
    prd.locator("button", has_text="ตั้งค่า").click()
    prd.locator("button", has_text="เลือกล้างข้อมูลบนเครื่อง").click()
    chk_p = prd.locator('[role="dialog"]').last.locator('input[type="checkbox"]')
    chk_p.first.wait_for()
    for i in range(4):
        chk_p.nth(i).set_checked(i == 0)
    prd.locator('[role="dialog"]').last.locator("button", has_text="ยืนยันล้างข้อมูลที่เลือก").click()
    prd.wait_for_timeout(300)
    prd.reload(wait_until="domcontentloaded")
    wait_app_ready(prd)
    dev_no_stale = (
        prd.locator("main button", has_text="เรียนต่อ").count() == 0
        and prd.locator("main button", has_text="ทำแบบฝึกหัดที่ค้างไว้ต่อ").count() == 0
        and prd.evaluate("() => JSON.stringify(JSON.parse(localStorage.getItem('kerosign_companion_v1:guest') || '{}').resume || {}) === '{}'")
    )
    prd.locator('button[aria-label*="ขอบคุณ & ขอโทษ"]').first.click()
    dev_12_fresh = (
        "ขอบคุณ & ขอโทษ · 1/2" in prd.locator('[role="dialog"]').last.inner_text()
        and prd.locator('[role="dialog"]').last.locator("button", has_text="ดูสรุปผลการดู").count() == 0
    )
    ctx_r5d.close()
    report["journeys"]["codex_r5_dev_and_scope_checks"] = {
        "companionOnlyPreservesCheckpoint": comp_only_ok and comp_only_step2,
        "devResetClearsBothPointers": dev_no_stale,
        "devLesson12OpensFresh1of2": dev_12_fresh,
        "pass": comp_only_ok and comp_only_step2 and dev_no_stale and dev_12_fresh,
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--dev-url", default="http://localhost:15174/?raw=1")
    parser.add_argument("--preview-url", default="http://localhost:14174")
    parser.add_argument(
        "--out-dir",
        default="qa/kerosign-implementation/phase-2/run-20261223-0715",
    )
    parser.add_argument("--engines", default="chromium,firefox,webkit")
    args = parser.parse_args()

    out_dir = Path(args.out_dir)
    logs_dir = out_dir / "logs"
    logs_dir.mkdir(parents=True, exist_ok=True)
    axe_source = AXE_PATH.read_text(encoding="utf-8")

    report: dict[str, Any] = {
        "devUrl": args.dev_url,
        "previewUrl": args.preview_url,
        "engines": args.engines.split(","),
        "viewports": [],
        "journeys": {},
        "axe": [],
    }

    with sync_playwright() as p:
        for eng in [e.strip() for e in args.engines.split(",") if e.strip()]:
            browser = getattr(p, eng).launch()
            try:
                check_viewports(browser, args.preview_url, eng, report)
                run_cross_engine_codex_checks(browser, args.preview_url, eng, out_dir, report)
                if eng == "chromium":
                    run_chromium_journeys(
                        browser, args.dev_url, args.preview_url, out_dir, axe_source, report
                    )
            finally:
                browser.close()

    (logs_dir / "phase2-browser-results.json").write_text(
        json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    (logs_dir / "axe-results.json").write_text(
        json.dumps(report["axe"], indent=2, ensure_ascii=False), encoding="utf-8"
    )

    vp_total = len(report["viewports"])
    vp_pass = sum(1 for v in report["viewports"] if v["pass"])
    j_total = len(report["journeys"])
    j_pass = sum(1 for j in report["journeys"].values() if j["pass"])
    axe_severe = sum(a["severeCount"] for a in report["axe"])

    print(f"VIEWPORTS: {vp_pass}/{vp_total} passed")
    print(f"JOURNEYS: {j_pass}/{j_total} passed")
    print(f"AXE_SEVERE_TOTAL: {axe_severe}")
    for k, v in report["journeys"].items():
        print(f"  - {k}: {'PASS' if v['pass'] else 'FAIL'} {v}")
    for a in report["axe"]:
        print(f"  - axe[{a['screen']}]: {len(a['violations'])} violations ({a['severeCount']} severe)")

    return 0 if (vp_pass == vp_total and j_pass == j_total and axe_severe == 0) else 1


if __name__ == "__main__":
    raise SystemExit(main())
