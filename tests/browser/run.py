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


def still_picture(page):
    """The picture once it has stopped changing. A slow computer draws fewer frames, so it needs longer."""
    before = picture(page)
    for _ in range(60):
        page.wait_for_timeout(400)
        now = picture(page)
        if now == before:
            return now
        before = now
    raise AssertionError("the picture never stands still")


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
    area = page.locator("#jnt-canvas").bounding_box()
    x, y = area["x"] + area["width"] / 3, area["y"] + area["height"] / 2
    fire = """([type, x, y]) => document.querySelector('#jnt-canvas').dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: 'mouse', clientX: x, clientY: y, bubbles: true }))"""
    still = still_picture(page)  # the speed graph has filled up
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x + 80, y, steps=4)
    turned = still_picture(page)
    check(turned != still, "dragging does not turn the joint")
    page.evaluate(fire, ["pointercancel", x + 80, y])
    page.mouse.move(x + 200, y, steps=4)
    check(still_picture(page) == turned, "the joint is stuck to the finger after the browser takes over")
    page.mouse.up()
    page.get_by_role("button", name="Turn left").press("Enter")
    check(still_picture(page) != turned, "the turn buttons do not turn the joint")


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


def surprise(page, url, *_):
    """The Brake Lab's surprise cone: too soon, braking by finger, key and click, no press at all, Tinker, and the robot helper."""
    enter(page, url)
    open_lab(page, "brake-lab")
    page.locator(".guide-skip").click()
    go, note = page.locator("#br-go"), page.locator("#br-note")
    said = "document.querySelector('#br-note').textContent"
    who = lambda name: page.locator(f'[data-who="{name}"]').click()

    def cone():
        page.wait_for_timeout(550)  # just after a stop, a press is taken for a second tap
        go.click()
        check(go.inner_text() == "Wait for it...", "the button says BRAKE before there is anything to brake for")
        for _ in range(300):
            if "Cone!" in note.inner_text():
                check(go.inner_text() == "BRAKE!", "the button does not become the brake")
                return
            page.wait_for_timeout(20)
        raise AssertionError("the cone never pops up")

    def parts():
        return [float(n) for n in re.findall(r"[\d.]+", page.locator("#br-dist").inner_text())]

    def end():
        page.wait_for_timeout(550)
        if go.inner_text() == "Skip to the end":
            go.click()
        check(go.inner_text() == "Go again", f"the stop does not finish: {note.inner_text()}")

    check(not page.locator("#sl-brthink").is_visible(), "Thinking Time shows when nobody is thinking")
    who("you")
    check(page.locator("#sl-brcone").input_value() == "60", "no room to think before the cone")
    go.click()
    page.wait_for_timeout(700)
    go.click()
    check("Too soon" in note.inner_text() and go.inner_text() == "Go!", f"a false start is not caught: {note.inner_text()}")

    cone()
    go.click()  # one press brakes, and does not also skip to the end
    check(go.inner_text() == "Skip to the end", "braking also skips the stop")
    end()
    rolled, braking, total = parts()
    check(0 < rolled < 60 and abs(rolled + braking - total) < 0.11, f"the parts do not add up: {rolled} {braking} {total}")
    check("You pressed" in note.inner_text() and "move your foot" in note.inner_text(), note.inner_text())

    for key in ("Space", "Enter"):
        cone()
        go.press(key)
        check(go.inner_text() == "Skip to the end", f"{key} does not brake, or skips the stop too")
        end()
    # a brake held down, tapped twice, or pressed with a shortcut
    page.locator("#br-road").select_option("ice")  # a long stop, so it cannot finish by itself
    for key in ("Space", "Enter"):
        cone()
        go.focus()
        for _ in range(6):  # the second and later ones are repeats
            page.keyboard.down(key)
            page.wait_for_timeout(120)
        check(go.inner_text() == "Skip to the end", f"holding {key} skips the stop")
        page.keyboard.up(key)
        page.wait_for_timeout(50)
        check(go.inner_text() == "Skip to the end", f"letting go of {key} skips the stop")
        end()
    cone()
    go.dblclick()
    check(go.inner_text() == "Skip to the end", "a second tap skips the stop")
    end()
    page.locator("#br-road").select_option("dry")
    page.wait_for_timeout(550)
    go.click()
    page.wait_for_timeout(700)
    page.evaluate("document.activeElement.blur()")
    page.keyboard.press("Control+KeyS")
    check("Too soon" not in note.inner_text(), "a browser shortcut brakes")
    page.locator('[data-who="line"]').click()
    who("you")

    cone()
    page.wait_for_timeout(400)
    page.evaluate("""() => { const end = performance.now() + 500; while (performance.now() < end); }""")  # a very slow device
    go.click()
    took = float(re.search(r"after ([\d.]+) s", note.inner_text() if "after" in note.inner_text() else (end() or note.inner_text())).group(1))
    check(took > 0.85, f"a slow device makes the player look quicker: {took}")

    cone()
    page.evaluate("document.activeElement.blur()")
    page.keyboard.press("Space")
    check(go.inner_text() == "Skip to the end", "Space does not brake when nothing has focus")
    end()
    cone()
    page.evaluate("document.querySelector('#br-go').click()")  # as a screen reader does
    check(go.inner_text() == "Skip to the end", "a plain click does not brake")
    end()

    cone()  # and nobody presses
    wait_until(page, f"{said}.includes('brakes are on')", True, "the car never stops by itself")
    end()
    check("Nobody pressed" in note.inner_text() and "Bonk" in note.inner_text(), note.inner_text())
    check(abs(parts()[0] - 60) < 0.6, f"the brakes did not go on at the cone: {parts()}")

    who("tinker")
    page.locator("#sl-brthink").press("End")
    go.click()
    end()
    check("Tinker pressed after 3.0 s" in note.inner_text() and abs(parts()[0] - 66.7) < 0.1, note.inner_text())
    who("aeb")
    go.click()
    end()
    check("before the cone" in note.inner_text() and "only a backup" in note.inner_text(), note.inner_text())
    page.locator("#br-road").select_option("ice")
    go.click()
    end()
    check("Bonk" in note.inner_text() and "The driver must look ahead" in note.inner_text(), note.inner_text())
    who("line")
    check("Last time" not in note.inner_text(), "compares stops measured from different places")

    # with less motion the cone still pops up, and braking goes straight to the answer
    page.locator("#back-btn").click()
    page.emulate_media(reduced_motion="reduce")
    open_lab(page, "brake-lab")
    who("you")
    cone()
    go.dblclick()
    check(go.inner_text() == "Go again" and "You pressed" in note.inner_text(), f"less motion: {note.inner_text()}")


def differential(page, url, *_):
    """The differential: corners, one wheel on ice, each kind of gears, and back to the joints."""
    enter(page, url)
    open_lab(page, "drivetrain-joints")
    page.locator(".guide-skip").click()
    pick, note = page.locator("#jnt-type"), page.locator("#df-note")
    check(page.locator("#jnt-canvas").is_visible() and page.locator("#df-canvas").count() == 0, "the differential loads before anyone asks for it")
    pick.select_option("diff")
    check(page.locator("#df-canvas").is_visible() and not page.locator("#jnt-canvas").is_visible(), "the joint does not make way")
    turns = lambda: [float(page.locator(f"#df-{n}").inner_text().split()[0]) for n in ("left", "right", "ring")]
    gears = lambda name: page.locator(f'[data-gears="{name}"]').click()

    left, right, ring = turns()
    check(left > right and abs(left + right - 2 * ring) < 0.11, f"turning right: {left} {right} {ring}")
    page.locator("#sl-dfsteer").press("Home")
    left, right, ring = turns()
    check(left < right and abs(left + right - 2 * ring) < 0.11, f"turning left: {left} {right} {ring}")
    check("left" in page.locator("#sl-dfsteer").get_attribute("aria-valuetext"), "the steering slider has no readable value")
    gears("locked")
    left, right, ring = turns()
    check(left == right == ring and "fight" in note.inner_text(), note.inner_text())

    page.locator("#sl-dfsteer").fill("0")
    gears("open")
    page.locator("#df-road-l").select_option("ice")
    left, right, ring = turns()
    check(right == 0 and abs(left - 2 * ring) < 0.11 and "Stuck" in note.inner_text(), f"one wheel on ice: {left} {right} {ring}")
    for name in ("lsd", "locked"):
        gears(name)
        check("climbs" in note.inner_text(), f"{name}: {note.inner_text()}")
    page.locator("#df-road-r").select_option("snow")
    page.locator("#sl-dfhill").fill("12")
    gears("open")
    check("Even Locked" in note.inner_text(), f"offers Locked when it cannot help: {note.inner_text()}")
    page.locator("#sl-dfhill").fill("8")
    page.locator("#df-road-r").select_option("ice")
    check("Both wheels spin" in note.inner_text(), note.inner_text())

    page.locator(".turn-btns").get_by_role("button", name="Turn left").last.wait_for()
    before = page.evaluate("document.querySelector('#df-canvas').toDataURL()")
    page.wait_for_timeout(300)
    check(page.evaluate("document.querySelector('#df-canvas').toDataURL()") != before, "nothing turns")
    page.locator("#df-more summary").click()
    check(page.locator("#df-bars .is-short").count() == 3, "the bars do not show all three stuck")
    page.set_viewport_size({"width": 320, "height": 640})
    no_sideways_scroll(page, "the differential")
    pick.select_option("rzeppa")
    check(page.locator("#jnt-canvas").is_visible() and not page.locator("#df-canvas").is_visible(), "the joints do not come back")


def trip(page, url, *_):
    """The Battery Trip Lab: run out, slow down on the way, a new trip, the mountain, and less motion."""
    enter(page, url)
    open_lab(page, "battery-trip")
    page.locator(".guide-skip").click()
    go, note = page.locator("#bt-go"), page.locator("#bt-note")
    left = lambda: float(re.search(r"\d+", page.locator("#bt-left").inner_text()).group())

    def end():
        go.click()
        go.click()  # skip to the end
        check(go.inner_text() == "Go again", "the trip does not finish")

    end()
    check("Out of charge" in note.inner_text() and left() == 0, f"110 km/h should run out: {note.inner_text()}")
    page.locator("#sl-btspeed").fill("80")
    check(go.inner_text() == "Go!" and left() == 80, "a new setting does not start a new trip")
    end()
    check("You made it" in note.inner_text() and "Last time" in note.inner_text(), note.inner_text())
    slow = left()

    page.locator("#sl-btspeed").fill("110")
    go.click()
    page.wait_for_timeout(1500)
    page.locator("#sl-btspeed").fill("70")
    check(go.inner_text() == "Skip to the end" and 40 < left() < 80, f"changing speed on the way starts again: {left()}")
    go.click()
    check("You made it" in note.inner_text() and left() < 60, "slowing down on the way does not save the trip")
    go.click()
    page.locator("#sl-bttemp").fill("-10")
    check(go.inner_text() == "Go!", "other settings do not start a new trip")

    page.locator("#sl-bttemp").fill("15")
    page.locator("#sl-btspeed").fill("80")
    page.locator("#sl-btmountain").press("End")
    end()
    check("kWh back" in note.inner_text() and left() < slow, note.inner_text())
    caught = left()
    page.locator('[data-regen="off"]').click()
    end()
    check(left() < caught, "catching energy makes no difference")

    # a whole trip in real time gives the same answer as skipping
    page.locator("#sl-btspeed").fill("130")
    page.locator("#sl-btdistance").press("Home")
    end()
    skipped = left()
    go.click()
    for _ in range(250):
        if go.inner_text() == "Go again":
            break
        page.wait_for_timeout(100)
    check(go.inner_text() == "Go again" and left() == skipped, f"skipping changes the answer: {left()} {skipped}")
    page.locator("#bt-more summary").click()
    page.locator("#sl-btspeed").fill("20")
    page.wait_for_timeout(400)
    go.click()
    first = page.locator("#bt-bars").inner_text()
    page.wait_for_timeout(1500)
    check(page.locator("#bt-bars").inner_text() != first and "leaving the battery" in page.locator("#bt-power").inner_text(), "More numbers stands still during a trip")
    page.locator("#bt-pause").click()
    page.wait_for_timeout(100)
    stood = page.locator("#bt-time").inner_text()
    page.wait_for_timeout(500)
    check(page.locator("#bt-time").inner_text() == stood and "Paused" in note.inner_text(), "Pause does not stop the trip")
    page.locator("#bt-pause").click()
    page.wait_for_timeout(500)
    check(page.locator("#bt-time").inner_text() != stood, "Carry on does not carry on")
    go.click()
    check(not page.locator("#bt-pause").is_visible(), "Pause stays when the trip is over")
    wait_until(page, "document.querySelectorAll('#bt-bars .df-bar').length > 4", True, "no energy bars")
    page.set_viewport_size({"width": 320, "height": 640})
    no_sideways_scroll(page, "the battery numbers")

    page.locator("#back-btn").click()
    page.emulate_media(reduced_motion="reduce")
    open_lab(page, "battery-trip")
    go.click()
    page.wait_for_timeout(500)
    check(go.inner_text() == "Skip to the end" and page.locator("#bt-pause").is_visible(), "less motion: no time to change Speed")
    go.click()
    check(go.inner_text() == "Go again", "less motion: the trip does not finish")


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
    for lab, change in (("wind-tunnel", lambda: page.locator("#sl-wind").press("End")), ("brake-lab", lambda: page.locator("#br-go").click()), ("battery-trip", lambda: page.locator("#bt-go").click())):
        open_lab(page, lab)
        page.locator(".guide-skip").click()
        page.wait_for_timeout(1500)
        check(not page.locator(".turn-btns").is_visible(), f"{lab}: turn buttons shown on a picture that cannot turn")
        before = picture(page)
        change()
        page.wait_for_timeout(300)
        check(picture(page) != before, f"{lab}: the flat picture does not move")
        page.locator("#back-btn").click()
    open_lab(page, "drivetrain-joints")
    page.locator(".guide-skip").click()
    page.locator("#jnt-type").select_option("diff")
    page.wait_for_timeout(500)
    turn = "document.querySelector('#df-canvas').toDataURL()"
    before = page.evaluate(turn)
    page.wait_for_timeout(300)
    check(page.evaluate(turn) != before, "the flat differential does not turn")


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
            {"shell": shell, "touch": touch, "keyboard": keyboard, "flat": flat, "brakes": brakes, "surprise": surprise, "differential": differential, "trip": trip, "share": share}.get(name, play)(page, url, name, shots, browser)
        except Exception as err:  # a failed step should not hide the console errors that explain it
            problems.append(str(err).split("Call log")[0].strip())
        window.close()
    server.shutdown()
    return name, browser, list(dict.fromkeys(problems)), time.time() - began


def main():
    names = ["shell", "touch", "keyboard", "flat", "brakes", "surprise", "differential", "trip", "share", *LABS]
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
