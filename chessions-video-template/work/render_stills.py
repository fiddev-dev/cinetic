import base64
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

sys.path.insert(0, r"D:\cinetic\skills\cinetic-studio\scripts")
import canvas_movie as cm

PROJ = Path(r"D:\cinetic\chessions-video-template")
OUT = PROJ / "work" / "stills"
OUT.mkdir(parents=True, exist_ok=True)

FRAMES = [32, 92, 220, 400, 520, 640, 740, 860, 960, 1120, 1248, 1360, 1472, 1660, 1740, 2090]


def main():
    root, url = cm.source(PROJ / "index.html", None)
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, channel="chrome")
        context = browser.new_context(viewport={"width": 1920, "height": 1080}, device_scale_factor=1)
        page = context.new_page()

        def intercept(route):
            try:
                target = cm.asset(root, route.request.url)
                route.fulfill(path=str(target))
            except Exception as e:
                route.abort()

        page.route("**/*", intercept)
        page.goto(url, wait_until="load")
        spec = page.evaluate(cm.START)
        print("Cinetic contract ready:", spec)

        for n in FRAMES:
            data_url = page.evaluate(f"""() => {{
                window.cinetic.draw({n}, {n});
                return window.cinetic.canvas.toDataURL('image/png');
            }}""")
            raw = base64.b64decode(data_url.split(",", 1)[1])
            out_path = OUT / f"f{n:04d}.png"
            out_path.write_bytes(raw)
        browser.close()
        print(f"Saved {len(FRAMES)} full-res 1920x1080 stills to {OUT}")


if __name__ == "__main__":
    main()
