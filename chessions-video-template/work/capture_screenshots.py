import os
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

OUT = Path(__file__).resolve().parent.parent / "assets" / "screenshots"
CARDS_OUT = OUT / "cards"
OUT.mkdir(parents=True, exist_ok=True)
CARDS_OUT.mkdir(parents=True, exist_ok=True)


def dismiss_modals(page):
    """Close any promo/sale modal that appears on first visit."""
    page.wait_for_timeout(1200)
    # Try common close buttons or Escape key
    for sel in [
        "button[aria-label*='Close' i]",
        "button:has-text('Close')",
        "button:has-text('Maybe later')",
        "button:has-text('Dismiss')",
        ".modal-close",
        ".close-btn",
        "[data-dismiss='modal']",
    ]:
        try:
            loc = page.locator(sel).first
            if loc.is_visible(timeout=400):
                loc.click(timeout=1000)
                page.wait_for_timeout(400)
        except Exception:
            pass
    try:
        page.keyboard.press("Escape")
        page.wait_for_timeout(400)
    except Exception:
        pass


def hide_scrollbars(page):
    page.add_style_tag(content="""
        ::-webkit-scrollbar { display: none !important; width: 0 !important; height: 0 !important; }
        html, body { scrollbar-width: none !important; }
    """)


def wait_images_loaded(page):
    page.evaluate("""async () => {
        const imgs = Array.from(document.querySelectorAll('img'));
        await Promise.all(imgs.map(img => {
            if (img.complete && img.naturalWidth > 0) return Promise.resolve();
            return new Promise(res => {
                img.addEventListener('load', res, { once: true });
                img.addEventListener('error', res, { once: true });
                setTimeout(res, 6000);
            });
        }));
        if (document.fonts && document.fonts.ready) {
            await document.fonts.ready;
        }
    }""")
    page.wait_for_timeout(600)


def main():
    with sync_playwright() as p:
        browser = None
        for ch in ("chrome", "msedge", None):
            try:
                kw = {"headless": True}
                if ch:
                    kw["channel"] = ch
                browser = p.chromium.launch(**kw)
                print(f"Launched browser with channel={ch}")
                break
            except Exception as e:
                print(f"Channel {ch} unavailable: {e}")
        if browser is None:
            raise RuntimeError("No Chromium/Chrome/Edge browser found")
        context = browser.new_context(
            viewport={"width": 1440, "height": 900},
            device_scale_factor=2,
            color_scheme="dark",
        )
        page = context.new_page()

        # 1. Main Template Gallery (/template)
        print("Navigating to https://chessions.online/template ...")
        page.goto("https://chessions.online/template", wait_until="domcontentloaded", timeout=45000)
        try:
            page.wait_for_selector("#communityGrid > *, .templates-grid > *", timeout=20000)
        except Exception as e:
            print("Grid wait note:", e)
        page.wait_for_timeout(1500)
        dismiss_modals(page)
        hide_scrollbars(page)
        wait_images_loaded(page)

        # Verify sidebar / layout and capture top viewport
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(400)
        page.screenshot(path=str(OUT / "gallery_top.png"), full_page=False)
        print("Saved gallery_top.png")

        # Scroll down to show rows 2-4 of templates
        page.evaluate("window.scrollTo(0, 560)")
        page.wait_for_timeout(500)
        page.screenshot(path=str(OUT / "gallery_mid.png"), full_page=False)
        print("Saved gallery_mid.png")

        # Capture full gallery grid area (scroll back to top first)
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(300)
        page.screenshot(path=str(OUT / "gallery_full.png"), full_page=True)
        print("Saved gallery_full.png")

        # Capture individual template cards (first 12 cards) directly from live DOM
        card_selectors = ["#communityGrid > *", ".templates-grid > *"]
        cards = None
        for sel in card_selectors:
            loc = page.locator(sel)
            cnt = loc.count()
            if cnt >= 4:
                cards = loc
                print(f"Found {cnt} cards with selector {sel}")
                break

        if cards is not None:
            total = min(cards.count(), 12)
            for i in range(total):
                card = cards.nth(i)
                try:
                    card.scroll_into_view_if_needed()
                    page.wait_for_timeout(150)
                    card.screenshot(path=str(CARDS_OUT / f"card_{i+1:02d}.png"))
                except Exception as e:
                    print(f"Card {i+1} error: {e}")
            print(f"Saved {total} individual card screenshots")

        # 2. Switch filter to Premium and capture
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(300)
        try:
            dropdown = page.locator("#sortDropdown, button:has-text('Sort by')").first
            if dropdown.is_visible(timeout=2000):
                dropdown.click()
                page.wait_for_timeout(350)
                page.screenshot(path=str(OUT / "gallery_sort_open.png"), full_page=False)
                print("Saved gallery_sort_open.png")
                prem = page.locator("text=Premium").first
                prem.click()
                page.wait_for_timeout(700)
                wait_images_loaded(page)
                page.screenshot(path=str(OUT / "gallery_premium.png"), full_page=False)
                print("Saved gallery_premium.png")
        except Exception as e:
            print("Sort dropdown capture skipped:", e)

        # 3. Template Preview pages (live real pages with video player + specs)
        previews = [
            ("preview_et", "https://chessions.online/template-preview?template=UF4oCoiAt6rwfUMrtpIf", 4.5),
            ("preview_3d", "https://chessions.online/template-preview?template=nbn8QovBsIfmhl7VD5xZ", 4.0),
            ("preview_trail", "https://chessions.online/template-preview?template=EvZKGkUzlDZIuwyhZElF", 3.5),
        ]

        for name, url, seek_sec in previews:
            print(f"Navigating to {url} ...")
            page.goto(url, wait_until="domcontentloaded", timeout=45000)
            try:
                page.wait_for_selector("button:has-text('Use Template'), video, #templatePreviewVideo", timeout=20000)
            except Exception as e:
                print(f"Preview selector wait note for {name}:", e)
            page.wait_for_timeout(1200)
            dismiss_modals(page)
            hide_scrollbars(page)
            wait_images_loaded(page)
            page.evaluate("window.scrollTo(0, 0)")
            page.wait_for_timeout(400)

            # Save initial preview page (with play overlay / poster)
            page.screenshot(path=str(OUT / f"{name}_initial.png"), full_page=False)

            # Click play preview button if present and seek to a dynamic mid-action frame
            try:
                play_btn = page.locator("button:has-text('Play preview'), .play-overlay, #playPreviewBtn, [aria-label*='Play' i]").first
                if play_btn.is_visible(timeout=2000):
                    play_btn.click()
                    page.wait_for_timeout(1500)
                # Seek video directly to an active chess move frame and pause cleanly
                seeked = page.evaluate(f"""async () => {{
                    const v = document.querySelector('video');
                    if (!v) return false;
                    v.muted = true;
                    try {{ await v.play(); }} catch (e) {{}}
                    await new Promise(r => setTimeout(r, 800));
                    if (v.duration && isFinite(v.duration)) {{
                        const target = Math.min({seek_sec}, Math.max(0.5, v.duration * 0.45));
                        v.currentTime = target;
                        await new Promise(r => {{
                            v.addEventListener('seeked', r, {{ once: true }});
                            setTimeout(r, 2000);
                        }});
                    }}
                    v.pause();
                    return {{ dur: v.duration, cur: v.currentTime, w: v.videoWidth, h: v.videoHeight }};
                }}""")
                print(f"Video state for {name}:", seeked)
                page.wait_for_timeout(350)
                page.screenshot(path=str(OUT / f"{name}_playing.png"), full_page=False)

                # Also capture 3 action frames from the video element directly if available
                if name == "preview_et":
                    vloc = page.locator("video").first
                    for idx, frac in enumerate([0.18, 0.42, 0.62, 0.80], start=1):
                        page.evaluate(f"""async () => {{
                            const v = document.querySelector('video');
                            if (v && v.duration && isFinite(v.duration)) {{
                                v.currentTime = v.duration * {frac};
                                await new Promise(r => {{
                                    v.addEventListener('seeked', r, {{ once: true }});
                                    setTimeout(r, 1500);
                                }});
                                v.pause();
                            }}
                        }}""")
                        page.wait_for_timeout(200)
                        if vloc.is_visible():
                            vloc.screenshot(path=str(OUT / f"et_frame_{idx}.png"))
                    print("Saved 4 live video frames from e.t preview")
            except Exception as e:
                print(f"Preview play/seek for {name} note:", e)

            print(f"Saved {name} screenshots")

        browser.close()
        print("ALL SCREENSHOTS CAPTURED SUCCESSFULLY")


if __name__ == "__main__":
    main()
