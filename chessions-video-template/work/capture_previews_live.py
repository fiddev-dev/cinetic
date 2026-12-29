from pathlib import Path
from playwright.sync_api import sync_playwright

OUT = Path(__file__).resolve().parent.parent / "assets" / "screenshots"
SEQ_OUT = OUT / "seq"
SEQ_OUT.mkdir(parents=True, exist_ok=True)


def hide_scrollbars(page):
    page.add_style_tag(content="""
        ::-webkit-scrollbar { display: none !important; width: 0 !important; height: 0 !important; }
        html, body { scrollbar-width: none !important; }
    """)


def dismiss_modals(page):
    page.wait_for_timeout(1000)
    try:
        page.keyboard.press("Escape")
        page.wait_for_timeout(300)
    except Exception:
        pass
    # Force-hide any discount modal if still present
    page.evaluate("""() => {
        document.querySelectorAll('[id*="discount" i], [class*="discount" i]').forEach(el => {
            if (el.classList.contains('modal') || el.id.toLowerCase().includes('modal')) {
                el.style.display = 'none';
            }
        });
    }""")


def capture_preview_action(page, slug, url, target_times, seq_range=None):
    print(f"Loading {slug}: {url}")
    page.goto(url, wait_until="domcontentloaded", timeout=45000)
    page.wait_for_selector("video", timeout=20000)
    dismiss_modals(page)
    hide_scrollbars(page)
    page.wait_for_timeout(800)

    # Ensure video is loaded completely via fetch/buffer or clicking play
    info = page.evaluate("""async () => {
        const v = document.querySelector('video');
        if (!v) return null;
        v.muted = true;
        v.preload = 'auto';
        // Click play button if visible to trigger site's own source loader
        const btns = Array.from(document.querySelectorAll('button'));
        const playBtn = btns.find(b => /play/i.test(b.innerText || b.getAttribute('aria-label') || '') || b.querySelector('.fa-play'));
        if (playBtn) playBtn.click();
        try { await v.play(); } catch (e) {}
        // Wait until duration and readyState >= 2
        for (let i = 0; i < 40; i++) {
            if (v.readyState >= 2 && v.duration && isFinite(v.duration) && v.duration > 1) break;
            await new Promise(r => setTimeout(r, 250));
        }
        v.pause();
        return { src: v.currentSrc, dur: v.duration, ready: v.readyState, w: v.videoWidth, h: v.videoHeight };
    }""")
    print(f"  Video info for {slug}:", info)

    # Capture full-page preview shots at multiple candidate timestamps
    for idx, t_sec in enumerate(target_times, start=1):
        actual = page.evaluate(f"""async () => {{
            const v = document.querySelector('video');
            if (!v || !v.duration) return -1;
            const target = Math.min(Math.max(0.5, {t_sec}), v.duration - 0.3);
            v.currentTime = target;
            await new Promise(r => {{
                const done = () => r();
                v.addEventListener('seeked', done, {{ once: true }});
                setTimeout(done, 3000);
            }});
            // Wait 2 animation frames so canvas/video frame paints
            await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
            return v.currentTime;
        }}""")
        page.wait_for_timeout(200)
        page.screenshot(path=str(OUT / f"{slug}_t{idx}.png"), full_page=False)
        print(f"  Saved {slug}_t{idx}.png (t={actual:.2f}s)")

    # Capture clean video-element sequence frames if requested
    if seq_range is not None:
        t0, t1, count = seq_range
        vloc = page.locator("video").first
        sub = SEQ_OUT / slug
        sub.mkdir(parents=True, exist_ok=True)
        for i in range(count):
            t_sec = t0 + (t1 - t0) * (i / max(1, count - 1))
            page.evaluate(f"""async () => {{
                const v = document.querySelector('video');
                if (!v || !v.duration) return;
                v.currentTime = Math.min({t_sec}, v.duration - 0.15);
                await new Promise(r => {{
                    v.addEventListener('seeked', r, {{ once: true }});
                    setTimeout(r, 2000);
                }});
                await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
            }}""")
            page.wait_for_timeout(80)
            vloc.screenshot(path=str(sub / f"f_{i:02d}.png"))
        print(f"  Saved {count} live video frames to {sub}")


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, channel="chrome")
        context = browser.new_context(
            viewport={"width": 1440, "height": 900},
            device_scale_factor=2,
            color_scheme="dark",
        )
        page = context.new_page()

        # 1. Capture live preview frames for 3 diverse templates
        capture_preview_action(
            page,
            "preview_et",
            "https://chessions.online/template-preview?template=UF4oCoiAt6rwfUMrtpIf",
            [11.0, 15.5, 19.5],
            seq_range=(10.5, 17.5, 14),
        )
        capture_preview_action(
            page,
            "preview_3d",
            "https://chessions.online/template-preview?template=nbn8QovBsIfmhl7VD5xZ",
            [12.0, 17.5, 22.0],
            seq_range=(14.0, 20.0, 10),
        )
        capture_preview_action(
            page,
            "preview_trail",
            "https://chessions.online/template-preview?template=EvZKGkUzlDZIuwyhZElF",
            [10.0, 14.5, 18.5],
            seq_range=(11.0, 16.5, 10),
        )

        # 2. Capture exact bounding boxes of key UI elements on /template and /template-preview
        page.goto("https://chessions.online/template", wait_until="domcontentloaded", timeout=45000)
        page.wait_for_selector("#communityGrid > *", timeout=20000)
        dismiss_modals(page)
        hide_scrollbars(page)
        page.wait_for_timeout(800)
        boxes = page.evaluate("""() => {
            const c1 = document.querySelector('#communityGrid > *');
            const sort = document.querySelector('#sortDropdown, .sort-dropdown');
            const h1 = document.querySelector('h1');
            const r = el => el ? el.getBoundingClientRect().toJSON() : null;
            return { card1: r(c1), sort: r(sort), h1: r(h1) };
        }""")
        print("Gallery UI boxes (CSS px @ 1440x900):", boxes)

        page.goto("https://chessions.online/template-preview?template=UF4oCoiAt6rwfUMrtpIf", wait_until="domcontentloaded", timeout=45000)
        page.wait_for_selector("video", timeout=20000)
        dismiss_modals(page)
        hide_scrollbars(page)
        page.wait_for_timeout(600)
        pboxes = page.evaluate("""() => {
            const v = document.querySelector('video');
            const btn = Array.from(document.querySelectorAll('button')).find(b => /use template/i.test(b.innerText || ''));
            const r = el => el ? el.getBoundingClientRect().toJSON() : null;
            return { video: r(v), useTemplateBtn: r(btn) };
        }""")
        print("Preview UI boxes (CSS px @ 1440x900):", pboxes)

        browser.close()
        print("DONE LIVE PREVIEWS")


if __name__ == "__main__":
    main()
