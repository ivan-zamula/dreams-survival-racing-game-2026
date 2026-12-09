"""Run AC-01–07 with Playwright and bundled Chromium from the extracted project.

Install the Python 'playwright' package and run 'python -m playwright install chromium'.
Usage: python tests/browser_qa.py --artifacts /path/to/qa-output
"""

import argparse
from datetime import datetime, timedelta, timezone
from hashlib import sha256
from importlib.metadata import version
from pathlib import Path
import platform
import subprocess
import tempfile
import time
from urllib.error import URLError
from urllib.request import urlopen

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]
URL = "http://127.0.0.1:8765/"


def hud(page, distance, fuel, capacity, credits):
    expect(page.locator("#distance")).to_have_text(f"{distance} / 100")
    expect(page.locator("#fuel")).to_have_text(f"{fuel} / {capacity}")
    expect(page.locator("#credits")).to_have_text(str(credits))


def result(page, title, distance, reward):
    expect(page.locator("#result")).to_be_visible()
    expect(page.locator("#outcome")).to_have_text(title)
    expect(page.locator("#run-details")).to_have_text(
        f"{distance} / 100 м · Награда +{reward} кредитов"
    )


def capture(page, artifacts, name):
    # Keep the viewport unchanged so a resize cannot clear the paused canvas.
    page.screenshot(path=artifacts / f"{name}.png")


def touch(cdp, action, point=None):
    points = [] if point is None else [{"x": point[0], "y": point[1]}]
    cdp.send("Input.dispatchTouchEvent", {"type": action, "touchPoints": points})


def wait_for_server(server):
    for _ in range(100):
        if server.poll() is not None:
            raise RuntimeError("The README server could not start; see server.log")
        try:
            with urlopen(URL, timeout=1) as response:
                if response.read() != (ROOT / "index.html").read_bytes():
                    raise RuntimeError("Port 8765 is already serving a different project")
                return
        except URLError:
            time.sleep(0.05)
    raise RuntimeError("The README server did not respond; see server.log")


def play(context, artifacts, mobile=False):
    mode = "mobile" if mobile else "desktop"
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("response", lambda response: errors.append(f"{response.status} {response.url}")
            if response.status >= 400 else None)
    # Advance real application frames deterministically while keeping browser input native.
    now = datetime.now(timezone.utc)
    page.clock.install(time=now)
    page.clock.pause_at(now + timedelta(seconds=2))
    page.goto(URL)
    page.clock.run_for(50)

    cdp = context.new_cdp_session(page)
    if mobile:
        assert page.evaluate("innerWidth === 360 && innerHeight === 800")
        assert page.evaluate("document.documentElement.scrollWidth === innerWidth")

    def advance(ms):
        page.clock.run_for(ms)

    def press_gas(key="Space"):
        if not mobile:
            page.keyboard.down(key)
            return
        button = page.locator("#throttle")
        button.scroll_into_view_if_needed()
        box = button.bounding_box()
        assert box is not None
        point = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
        touch(cdp, "touchStart", point)
        return point

    def release_gas(key="Space"):
        if mobile:
            touch(cdp, "touchEnd")
        else:
            page.keyboard.up(key)

    def activate(selector):
        button = page.locator(selector)
        if mobile:
            button.tap()
        else:
            button.click()

    def mark(message):
        print(f"{mode}: {message}", flush=True)

    expect(page.get_by_role("heading", name="Последний перегон")).to_be_visible()
    expect(page.locator("#road")).to_be_visible()
    expect(page.locator(".instructions")).to_contain_text("удерживайте")
    expect(page.locator("#buy")).to_be_hidden()
    expect(page.locator("#buy")).to_be_disabled()
    if mobile:
        activate("#start")
    else:
        page.keyboard.press("Tab")
        expect(page.locator("#start")).to_be_focused()
        page.keyboard.press("Space")
    advance(300)
    hud(page, 0, 110, 110, 0)
    capture(page, artifacts, f"{mode}-start")
    mark("AC-01/05 start 0 m, 110/110, 0 credits; purchase unavailable")

    press_gas()
    advance(2535)
    release_gas()
    hud(page, 25, 75, 110, 0)
    expect(page.locator("#impact")).to_have_class("impact show")
    advance(55)
    capture(page, artifacts, f"{mode}-impact")
    advance(500)
    hud(page, 25, 75, 110, 0)
    expect(page.locator("#impact")).to_have_class("impact")
    mark("AC-02/03 released at 25 m with visible impact, stationary at 75/110")

    press_gas("ArrowUp")
    advance(135)
    hud(page, 26, 74, 110, 0)
    if mobile:
        page.evaluate("""() => {
            window.qaTouchCancelled = false;
            addEventListener('pointercancel', e => { window.qaTouchCancelled = e.isTrusted; });
        }""")
        touch(cdp, "touchCancel")
        assert page.evaluate("window.qaTouchCancelled"), "No trusted pointercancel received"
    else:
        page.evaluate("""() => {
            window.qaBlurred = false;
            addEventListener('blur', e => { window.qaBlurred = e.isTrusted; });
        }""")
        cdp.send("Emulation.setFocusEmulationEnabled", {"enabled": False})
        other_tab = context.new_page()
        other_tab.bring_to_front()
        expect(page.locator("#throttle")).not_to_have_class("engaged")
        assert page.evaluate("window.qaBlurred && !document.hasFocus()"), "No trusted window blur"
    advance(500)
    hud(page, 26, 74, 110, 0)
    if not mobile:
        page.bring_to_front()
        advance(500)
        hud(page, 26, 74, 110, 0)
        release_gas("ArrowUp")
        other_tab.close()
    mark("AC-02/03/07 next metre costs 1; trusted blur or touchCancel pauses gas")

    press_gas()
    advance(5500)
    result(page, "Топливо закончилось", 80, 80)
    hud(page, 80, 0, 110, 80)
    release_gas()
    if not mobile:
        page.keyboard.down("ArrowUp")
        advance(350)
        page.keyboard.up("ArrowUp")
    hud(page, 80, 0, 110, 80)
    advance(100)
    capture(page, artifacts, f"{mode}-loss")
    mark("AC-04 loss 80 m, 0/110, reward +80, balance 80; terminal HUD stable")

    expect(page.locator(".upgrade")).to_contain_text("Емкость 110 → 140 · 75 кредитов")
    activate("#buy")
    hud(page, 80, 0, 110, 5)
    expect(page.locator("#buy")).to_be_disabled()
    expect(page.locator("#purchase-status")).to_contain_text("Бак куплен")
    advance(100)
    capture(page, artifacts, f"{mode}-purchase")
    activate("#retry")
    hud(page, 0, 140, 140, 5)
    contact = press_gas()
    advance(2535)
    hud(page, 25, 105, 140, 5)
    expect(page.locator("#impact")).to_have_class("impact show")
    advance(7600)
    result(page, "Пост достигнут", 100, 100)
    hud(page, 100, 10, 140, 105)

    if mobile:
        # Keep the contact stationary and place retry beneath the original coordinates.
        # Moving the finger could suppress a click even in the regressed version.
        page.locator("#retry").evaluate("""(button, y) => {
            const rect = button.getBoundingClientRect();
            window.scrollBy(0, rect.top + rect.height / 2 - y);
        }""", contact[1])
        assert page.evaluate(
            "([x, y]) => Boolean(document.elementFromPoint(x, y)?.closest('#retry'))",
            contact,
        ), "Retry is not beneath the held contact"
    release_gas()
    advance(500)
    result(page, "Пост достигнут", 100, 100)
    hud(page, 100, 10, 140, 105)
    capture(page, artifacts, f"{mode}-win")
    expect(page.locator("#buy")).to_be_disabled()
    if mobile:
        assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
    activate("#retry")
    hud(page, 0, 140, 140, 105)
    expect(page.locator("#result")).to_be_hidden()
    mark("AC-05/06/07 purchase once, second impact charged, win 100 m and 10/140, "
         "+100 and balance 105; releasing gas kept result; explicit retry reset to 140/140")
    assert not errors, errors


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--artifacts", type=Path)
    parser.add_argument("--chromium-executable", type=Path)
    args = parser.parse_args()
    artifacts = args.artifacts or Path(tempfile.mkdtemp(prefix="dreams-browser-qa-"))
    artifacts.mkdir(parents=True, exist_ok=True)
    print(f"Evidence: {artifacts.resolve()}")
    print(f"Python {platform.python_version()}, Playwright {version('playwright')}")
    for name in ("index.html", "style.css", "main.mjs", "game.mjs", "scene.mjs"):
        print(f"{sha256((ROOT / name).read_bytes()).hexdigest()}  {name}")

    with (artifacts / "server.log").open("w") as log:
        server = subprocess.Popen(
            ["python3", "-m", "http.server", "8765", "--bind", "127.0.0.1"],
            cwd=ROOT, stdout=log, stderr=subprocess.STDOUT,
        )
        try:
            wait_for_server(server)
            with sync_playwright() as playwright:
                browser = playwright.chromium.launch(channel="chromium", executable_path=args.chromium_executable)
                print(f"Chromium {browser.version} (headless)")
                desktop = browser.new_context(viewport={"width": 1280, "height": 900})
                play(desktop, artifacts)
                desktop.close()
                mobile = browser.new_context(viewport={"width": 360, "height": 800},
                                             is_mobile=True, has_touch=True, device_scale_factor=1)
                play(mobile, artifacts, mobile=True)
                browser.close()
        finally:
            server.terminate()
            try:
                server.wait(timeout=5)
            except subprocess.TimeoutExpired:
                server.kill()
                server.wait()
    print("PASS AC-01–07 browser checks; local server stopped")


if __name__ == "__main__":
    main()
