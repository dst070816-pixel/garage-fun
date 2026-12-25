#!/usr/bin/env python3
"""Plays the site in real browsers. Setup is in CONTRIBUTING.md.

  python tests/browser/run.py                               everything, a few at a time
  python tests/browser/run.py --browser webkit --only wind-tunnel
  python tests/browser/run.py --shots some/folder           also save a picture of each lab
"""
import argparse
import functools
import http.server
import re
import sys
import threading
import time
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
LABS = re.findall(r"^    id: '([\w-]+)'", (ROOT / "js/main.js").read_text(), re.M)

# Counts listeners on window and document, so a lab that leaves some behind is caught.
COUNT_LISTENERS = """
window.__live = 0;
for (const t of [window, document]) {
  const all = new Set(), key = (a) => a[0] + '|' + (typeof a[2] === 'object' ? !!a[2]?.capture : !!a[2]);
  const ids = new WeakMap(); let n = 0;
  const id = (f) => { if (!ids.has(f)) ids.set(f, ++n); return ids.get(f); };
  const add = t.addEventListener, remove = t.removeEventListener;
  t.addEventListener = function (...a) { const k = key(a) + id(a[1]); if (!all.has(k)) { all.add(k); window.__live++; } return add.apply(this, a); };
  t.removeEventListener = function (...a) { if (all.delete(key(a) + id(a[1]))) window.__live--; return remove.apply(this, a); };
}
"""


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check(ok, message):
    if not ok:
        raise AssertionError(message)


def enter(page, url):
    page.goto(url, wait_until="domcontentloaded")
    page.locator(".splash-enter").click()
    page.wait_for_timeout(500)
    page.mouse.click(5, 5)  # skip the drive
    page.wait_for_selector(".splash", state="detached")


def open_lab(page, lab):
    page.locator(".game-card").nth(LABS.index(lab)).click()
    page.wait_for_selector(".game-transition", state="detached")
    page.wait_for_selector("#game-container canvas")


def wait_until(page, expression, wanted, message):
    """Polls from here: the site's security policy does not let Playwright's own wait_for_function run."""
    for _ in range(60):
        got = page.evaluate(expression)
        if got == wanted:
            return
        page.wait_for_timeout(50)
    raise AssertionError(f"{message}: {got}")


def picture(page):
    return page.evaluate("document.querySelector('#game-container canvas').toDataURL()")


def no_sideways_scroll(page, where):
    wide = page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
    check(wide <= 0, f"{where} is {wide}px too wide for a small phone")


def play(page, url, lab, shots, browser):
    enter(page, url)
    open_lab(page, lab)
    page.wait_for_selector(".guide:not([hidden])")
    page.locator(".guide-skip").click()
    if shots:
        page.wait_for_timeout(1200)
        page.screenshot(path=f"{shots}/{browser}-{lab}.png")

    box = page.locator("#game-container")
    check(box.locator("canvas").first.get_attribute("aria-label"), "the picture has no description")
    for select in box.locator("select").all():
        for option in select.locator("option").all():
            select.select_option(option.get_attribute("value"))
            page.wait_for_timeout(120)
    moved = 0
    for slider in box.locator("input[type=range]").all():
        if not slider.is_visible():
            continue
        name = slider.get_attribute("id")
        check(slider.evaluate("(el) => document.getElementById(el.getAttribute('aria-labelledby'))?.textContent"), f"{name} has no name")
        before = slider.get_attribute("aria-valuetext")
        for key in ("Home", "End"):
            slider.press(key)
            page.wait_for_timeout(60)
        check(slider.get_attribute("aria-valuetext") != before or slider.get_attribute("aria-valuetext"), f"{name} has no readable value")
        moved += 1
    check(moved, "found no sliders to move")
    for button in box.locator("button:not(.pedal)").all():
        if button.is_visible() and button.is_enabled():
            button.click()
            page.wait_for_timeout(60)
    page.wait_for_timeout(300)

    # sound sleeps with the tab
    state = "window.__garageAudio.ctx?.state"
    hide = "(h) => { Object.defineProperty(document, 'hidden', { value: h, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }"
    if page.evaluate(state) == "running":
        page.evaluate(hide, True)
        wait_until(page, state, "suspended", "sound carries on in a hidden tab")
        page.evaluate(hide, False)
        wait_until(page, state, "running", "sound does not come back")

    # leaving puts everything back, visit after visit
    counts = []
    for _ in range(2):
        page.locator("#back-btn").click()
        page.wait_for_timeout(250)
        counts.append(page.evaluate("window.__live"))
        open_lab(page, lab)
        page.wait_for_timeout(150)
    page.locator("#back-btn").click()
    page.wait_for_timeout(250)
    counts.append(page.evaluate("window.__live"))
    check(counts[0] == counts[-1], f"listeners left behind on each visit: {counts}")
    check(page.evaluate("!window.__garageAudio.engineNodes && !window.__garageAudio.windNodes"), "sound still running on the menu")

    page.set_viewport_size({"width": 320, "height": 640})
    open_lab(page, lab)
    no_sideways_scroll(page, lab)


def shell(page, url, _lab, _shots, browser):
    enter(page, url)
    check(page.get_by_role("button", name=re.compile("Suspension")).count() == 1, "lab cards are not announced as buttons")

    page.locator(".tinker-btn").click()
    for typed, wanted in (("i dont feel safe", "0800 1111"), ("my email is a@b.co", "keep that private")):
        page.locator(".tinker-form input").fill(typed)
        page.keyboard.press("Enter")
        page.locator(".tinker-msg.from-tinker", has_text=wanted).wait_for()
    page.locator(".tinker-close").click()

    # a lab that cannot start sends you back to the menu, and the next one still works
    page.evaluate("() => { window.__get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = () => { throw new Error('test: no canvas'); }; }")
    page.locator(".game-card").first.click()
    page.locator("#lab-problem:not([hidden])").wait_for()
    check(page.locator("#hub-view").is_visible(), "not back on the menu after a lab failed")
    page.evaluate("() => { HTMLCanvasElement.prototype.getContext = window.__get; }")
    open_lab(page, LABS[0])
    page.locator("#back-btn").click()

    # Space presses a button reached with Tab, but is the clutch otherwise
    open_lab(page, "engine-sim")
    page.locator(".guide-skip").click()
    page.locator("#btn-dyno").focus()
    page.keyboard.press("Alt+Shift+Tab" if browser == "webkit" else "Shift+Tab")  # Safari skips buttons without Alt
    check(page.evaluate("document.activeElement.id") == "btn-ignition", "Tab order changed, update this test")
    page.keyboard.press("Space")
    check("OFF" in page.locator("#btn-ignition").inner_text().upper(), "Space does not press a focused button")
    page.locator("#back-btn").click()

    # Restart leaves other sites' storage alone
    page.evaluate("localStorage.setItem('other', '1'); localStorage.setItem('garage.playlist', 'jersey')")
    page.locator("#settings-btn").click()
    page.locator("#restart-btn").click()
    page.wait_for_selector(".splash-enter")
    check(page.evaluate("[localStorage.getItem('other'), localStorage.getItem('garage.playlist')].join()") == "1,", "Restart cleared the wrong storage")

    page.set_viewport_size({"width": 320, "height": 640})
    no_sideways_scroll(page, "the menu")
    page.goto(url + "grown-ups.html")
    no_sideways_scroll(page, "grown-ups.html")
    page.get_by_role("link", name="Back to the garage").click()
    page.wait_for_selector(".splash-enter")


def touch(page, url, *_):
    """A finger turns the joint, and letting the page scroll does not leave it stuck."""
    enter(page, url)
    open_lab(page, "drivetrain-joints")
    page.locator(".guide-skip").click()
    page.locator("#sl-jrpm").press("Home")
    page.wait_for_timeout(3400)  # the speed graph fills up and stands still
    area = page.locator("#jnt-canvas").bounding_box()
    x, y = area["x"] + area["width"] / 3, area["y"] + area["height"] / 2
    fire = """([type, x, y]) => document.querySelector('#jnt-canvas').dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: 'mouse', clientX: x, clientY: y, bubbles: true }))"""
    still = picture(page)
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x + 80, y, steps=4)
    page.wait_for_timeout(100)
    turned = picture(page)
    check(turned != still, "dragging does not turn the joint")
    page.evaluate(fire, ["pointercancel", x + 80, y])
    page.mouse.move(x + 200, y, steps=4)
    page.wait_for_timeout(100)
    check(picture(page) == turned, "the joint is stuck to the finger after the browser takes over")
    page.mouse.up()
    page.get_by_role("button", name="Turn left").press("Enter")
    page.wait_for_timeout(100)
    check(picture(page) != turned, "the turn buttons do not turn the joint")


def keyboard(page, url, *_):
    """Everything works without a mouse, and the keyboard's place is never lost."""
    focus = "document.activeElement.id || document.activeElement.dataset.lab || document.activeElement.className"
    enter(page, url)
    page.locator('[data-lab="engine-sim"]').press("Enter")
    page.wait_for_selector(".game-transition", state="detached")
    wait_until(page, focus, "active-game-title", "opening a lab loses the keyboard's place")
    check(page.title().endswith("| garage.fun"), "the tab is not named after the lab")

    page.locator("#guide-btn").press("Enter")
    wait_until(page, "document.activeElement.textContent", "Start", "the guide does not take the keyboard")
    page.locator(".guide-skip").press("Enter")
    wait_until(page, focus, "guide-btn", "skipping the guide loses the keyboard's place")
    page.locator("#help-btn").press("Enter")
    page.keyboard.press("Escape")
    wait_until(page, focus, "help-btn", "closing Help loses the keyboard's place")

    # Enter puts a pedal down and lifts it again, and the engine follows
    revs = "parseInt(document.querySelector('#eng-rpm').textContent.replace(/,/g, ''))"
    gas = page.locator("#btn-gas")
    idle = page.evaluate(revs)
    gas.press("Enter")
    check(gas.get_attribute("aria-pressed") == "true", "Enter does not hold the pedal down")
    wait_until(page, f"{revs} > {idle + 500}", True, "the engine does not rev with the pedal down")
    gas.press("Enter")
    check(gas.get_attribute("aria-pressed") == "false", "Enter does not lift the pedal")

    # a held Enter is one press, and quick presses go down, up, down
    clutch = page.locator("#btn-clutch")
    clutch.focus()
    for _ in range(4):
        page.keyboard.down("Enter")  # the second and later ones are repeats
    page.keyboard.up("Enter")
    for wanted in ("true", "false", "true"):
        page.wait_for_timeout(100)
        check(clutch.get_attribute("aria-pressed") == wanted, "the clutch is out of step with Enter")
        clutch.press("Enter")
    clutch.press("Enter")  # down again, ready for the gear
    page.locator('.gb-gear[data-gear="1"]').press("Enter")
    page.locator('.gb-gear[data-gear="1"][aria-pressed="true"]').wait_for()

    # the driving keys can be switched off
    page.locator("#settings-btn").click()
    page.locator("#keys-toggle").click()
    page.keyboard.press("Escape")
    page.keyboard.press("n")
    page.wait_for_timeout(400)
    check(page.locator('.gb-gear[data-gear="1"]').get_attribute("aria-pressed") == "true", "keys still drive the car when switched off")

    page.locator("#back-btn").press("Enter")
    wait_until(page, focus, "engine-sim", "going back does not return to the lab's card")


def brakes(page, url, *_):
    """The Brake Lab: a stop, a cone that is hit, and a comparison with the time before."""
    enter(page, url)
    open_lab(page, "brake-lab")
    page.locator(".guide-skip").click()
    go, note = page.locator("#br-go"), page.locator("#br-note")

    def stop():
        go.click()
        go.click()  # skip to the end
        check(go.inner_text() == "Go again", "the stop does not finish")
        return float(page.locator("#br-dist").inner_text().split()[0])

    dry = stop()
    check("before the cone" in note.inner_text(), "a good stop is not praised")
    page.locator("#br-road").select_option("wet")
    wet = stop()
    page.locator('[data-abs="off"]').click()
    locked = stop()
    check(dry < wet < locked, f"wrong order: dry {dry}, wet {wet}, locked {locked}")
    check("Bonk" in note.inner_text() and "could not steer" in note.inner_text(), "locked wheels are not explained")
    check("longer than last time" in note.inner_text(), "no comparison with the last stop")
    go.click()  # and once in real time
    for _ in range(120):
        if go.inner_text() == "Go again":
            break
        page.wait_for_timeout(100)
    check(abs(float(page.locator("#br-dist").inner_text().split()[0]) - locked) < 0.01, "skipping changes the answer")
    # with only the back wheels locked, the front ones could still steer
    page.locator("#br-more summary").click()
    page.locator("#sl-brbal").press("Home")
    page.locator("#sl-brpush").fill("60")
    stop()
    check("back wheels locked" in note.inner_text() and "could not steer" not in note.inner_text(), f"wrong words for the back wheels: {note.inner_text()}")
    # numbers that have stopped changing stay put, so they can be read out and copied
    page.wait_for_timeout(300)
    page.evaluate("() => { document.querySelector('#br-sums').firstChild.dataset.same = '1'; }")
    page.wait_for_timeout(500)
    check(page.evaluate("document.querySelector('#br-sums').firstChild.dataset.same") == "1", "still numbers keep being rebuilt")
    # the 3D picture turns by button
    page.locator(".turn-btns").get_by_role("button", name="Turn left").wait_for()
    page.wait_for_timeout(1000)
    still = picture(page)
    page.get_by_role("button", name="Turn left").press("Enter")
    page.wait_for_timeout(150)
    check(picture(page) != still, "the turn buttons do not turn the road")
    page.locator("#sl-brspeed").press("Home")
    check(page.locator("#br-dist").inner_text() == "-", "old scores stay after a setting changes")


def share(page, url, *_):
    """The engineer's panel, the data file, and a link that brings the same setup back."""
    enter(page, url + "?name=sam#brake-lab?road=wet&speed=95&push=60&balance=50&cone=90&abs=off&road=lava&name=sam")
    page.wait_for_selector("#br-canvas")
    read = "['#br-road', '#sl-brspeed', '#sl-brpush', '#sl-brbal', '#sl-brcone'].map((s) => document.querySelector(s).value).join()"
    wanted = "wet,95,60,50,90"
    check(page.evaluate(read) == wanted, f"the link set {page.evaluate(read)}")
    check(page.locator('[data-abs="off"]').get_attribute("aria-pressed") == "true", "the link did not switch ABS off")
    check("came from a link" in page.locator("#br-note").inner_text(), "nothing says this came from a link")
    check(page.evaluate("location.hash") == "", "the link would open again after Restart")
    check(not page.locator(".guide").is_visible(), "the guide covers a setup someone shared")

    page.locator("#br-more summary").click()
    page.locator("#br-data").click()
    check("Press Go!" in page.locator("#br-shared").inner_text(), "offers data before there is any")
    page.locator("#br-go").click()
    page.locator("#br-go").click()
    check("back wheels went first" in page.locator("#br-note").inner_text(), "rear wheels locking first is not explained")
    wait_until(page, "document.querySelector('#br-when').textContent.includes('hardest moment')", True, "the numbers do not follow the stop")
    with page.expect_download() as saved:
        page.locator("#br-data").click()
    rows = Path(saved.value.path()).read_text().splitlines()
    check(saved.value.suggested_filename == "brake-lab-wet-95kmh-push60-front50-abs-off.csv", saved.value.suggested_filename)
    check(rows[0].startswith("time_s,distance_m") and len(rows) > 50, "the data file is wrong")

    # when the clipboard is refused the link is shown instead
    page.evaluate("() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) }, configurable: true }); }")
    page.locator("#br-link").click()
    page.locator("#br-address:not([hidden])").wait_for()
    link = page.locator("#br-address").input_value()
    check("sam" not in link, "the copied link carries more than the settings")
    page.locator("#sl-brspeed").press("Home")
    check("came from a link" not in page.locator("#br-note").inner_text(), "changed settings still said to come from a link")
    page.locator("#guide-btn").click()
    for _ in range(3):
        page.locator(".guide-next").click()  # to a step that sets the car up itself
    page.evaluate("(h) => { location.hash = h; }", link.split("#")[1])
    wait_until(page, read, wanted, "a link does not work while the site is open")
    check(not page.locator(".guide").is_visible(), "the guide stays over a setup someone shared")
    # a link that arrives on the way into another lab wins
    page.locator("#back-btn").click()
    page.locator('[data-lab="wind-tunnel"]').click()
    page.wait_for_timeout(300)
    page.evaluate("(h) => { location.hash = h; }", link.split("#")[1])
    page.wait_for_selector(".game-transition", state="detached")
    page.wait_for_selector("#br-canvas")
    check(page.evaluate(read) == wanted, "a link opened on the way into a lab is lost")
    check(not page.locator(".guide").is_visible(), "the wrong guide opens over a shared setup")
    page.set_viewport_size({"width": 320, "height": 640})
    page.locator("#br-more summary").click()
    no_sideways_scroll(page, "the engineer's panel")


def flat(page, url, *_):
    """A device without 3D gets the flat pictures, and no buttons that do nothing."""
    page.add_init_script("{ const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...a) { return /webgl/.test(kind) ? null : get.call(this, kind, ...a); }; }")
    enter(page, url)
    for lab, change in (("wind-tunnel", lambda: page.locator("#sl-wind").press("End")), ("brake-lab", lambda: page.locator("#br-go").click())):
        open_lab(page, lab)
        page.locator(".guide-skip").click()
        page.wait_for_timeout(1500)
        check(not page.locator(".turn-btns").is_visible(), f"{lab}: turn buttons shown on a picture that cannot turn")
        before = picture(page)
        change()
        page.wait_for_timeout(300)
        check(picture(page) != before, f"{lab}: the flat picture does not move")
        page.locator("#back-btn").click()


def job(name, browser, shots, root):
    began = time.time()
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=root))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_port}/"
    problems = []
    with sync_playwright() as p:
        args = ["--use-angle=metal"] if browser == "chromium" and sys.platform == "darwin" else []
        window = getattr(p, browser).launch(args=args)
        page = window.new_page(viewport={"width": 1280, "height": 900})
        page.set_default_timeout(15000)
        page.add_init_script(COUNT_LISTENERS)
        expected = "Error creating WebGL context" if name == "flat" else "test: no canvas"
        page.on("pageerror", lambda e: problems.append(f"page error: {e}") if expected not in str(e) else None)
        page.on("console", lambda m: problems.append(f"console: {m.text}") if m.type == "error" and expected not in m.text else None)
        page.on("request", lambda r: problems.append(f"contacts another server: {r.url[:80]}") if not r.url.startswith((url, "data:", "blob:")) else None)
        page.on("response", lambda r: problems.append(f"{r.status} for {r.url}") if r.status >= 400 else None)
        try:
            {"shell": shell, "touch": touch, "keyboard": keyboard, "flat": flat, "brakes": brakes, "share": share}.get(name, play)(page, url, name, shots, browser)
        except Exception as err:  # a failed step should not hide the console errors that explain it
            problems.append(str(err).split("Call log")[0].strip())
        window.close()
    server.shutdown()
    return name, browser, list(dict.fromkeys(problems)), time.time() - began


def main():
    names = ["shell", "touch", "keyboard", "flat", "brakes", "share", *LABS]
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--browser", choices=["chromium", "webkit", "firefox"], action="append")
    ap.add_argument("--only", choices=names, action="append")
    ap.add_argument("--shots")
    ap.add_argument("--jobs", type=int, default=4)
    ap.add_argument("--root", default=str(ROOT), help="folder to test (default: this project)")
    args = ap.parse_args()
    if args.shots:
        Path(args.shots).mkdir(parents=True, exist_ok=True)
    failed = 0
    with ProcessPoolExecutor(args.jobs) as pool:
        runs = [pool.submit(job, n, b, args.shots, args.root) for n in args.only or names for b in args.browser or ["chromium", "webkit"]]
        for run in as_completed(runs):
            name, browser, problems, took = run.result()
            print(f"{'FAIL' if problems else 'ok  '} {browser:8} {name:18} {took:4.0f}s", flush=True)
            for p in problems:
                print(f"       {p}", flush=True)
            failed += bool(problems)
    print("Some browser tests failed." if failed else "All browser tests passed.")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
