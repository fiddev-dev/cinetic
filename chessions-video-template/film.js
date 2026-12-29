(() => {
  'use strict';

  const W = 1920;
  const H = 1080;
  const FPS = 60;
  const TOTAL_FRAMES = 2176; // 36.267s @ 60 fps = 68 beats @ 112.5 BPM (32 f/beat)

  // Official Chessions /template Palette
  const C = {
    bg: '#0B0E14',
    pageBg: '#121212',
    surface: '#161B22',
    surfaceHi: '#1E242E',
    border: 'rgba(241, 245, 249, 0.11)',
    borderHi: 'rgba(241, 245, 249, 0.22)',
    ink: '#F8FAFC',
    inkSoft: '#CBD5E1',
    muted: '#94A3B8',
    blue: '#2563EB',
    blueHi: '#3B82F6',
    sky: '#38BDF8',
    teal: '#1ABC9C',
    gold: '#FBBF24',
    emerald: '#22C55E',
  };

  // Timeline (integer beat-locked frames @ 112.5 BPM = 32 f/beat)
  const T = {
    // Beat 1: Hook & Real Card Fan (0..352)
    b1Start: 0,
    slotSplit: 68,
    fanStart: 112,
    dockStart: 304,

    // Beat 2: Real Live Gallery /template (352..672)
    b2Start: 352,
    scrollStart: 444,
    scrollMid: 528,
    scrollBack: 590,
    cardClick: 640,

    // Beat 3: Real Live Preview /template-preview (672..1056)
    b3Start: 672,
    spec1: 792,
    spec2: 840,
    spec3: 888,
    posterWiden: 936,

    // Beat 4: Style Switch Spectacle 1:1 <-> 16:9 3D (1056..1408)
    b4Start: 1056,
    switch3d: 1184,
    switchTrail: 1312,

    // Beat 5: Use Template Macro Click -> Studio Workflow & WebCodecs Export (1408..1792)
    b5Start: 1408,
    useClick: 1472,
    workflowIn: 1504,
    mainMoveTap: 1568,
    exportStart: 1608,
    exportDone: 1728,

    // Beat 6: Closing Brand Lockup (1792..2176)
    b6Start: 1792,
    lockupFoldEnd: 1864,
    stillHoldStart: 2076,
    end: TOTAL_FRAMES,
  };

  // ---------------- Math & Cinetic Exponential Curves ----------------
  const clamp = (v, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const invLerp = (a, b, v) => clamp((v - a) / (b - a));

  function easeOutExpo(t) {
    t = clamp(t);
    return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
  }
  function easeInExpo(t) {
    t = clamp(t);
    return t <= 0 ? 0 : Math.pow(2, 10 * (t - 1));
  }
  function easeInOutExpo(t) {
    t = clamp(t);
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    return t < 0.5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2;
  }
  function easeOutCubic(t) {
    t = clamp(t);
    return 1 - Math.pow(1 - t, 3);
  }
  function easeInOutCubic(t) {
    t = clamp(t);
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }
  function easeOutQuart(t) {
    t = clamp(t);
    return 1 - Math.pow(1 - t, 4);
  }
  function arrive(f, start, dur) {
    return easeOutExpo((f - start) / dur);
  }
  function travel(f, start, dur) {
    return easeInOutCubic((f - start) / dur);
  }
  function logMix(a, b, t) {
    return a * Math.pow(b / a, clamp(t));
  }

  // ---------------- Asset Preloader ----------------
  const ASSETS = {
    galleryFull: null,
    galleryTop: null,
    previewEt: null,
    preview3d: null,
    previewTrail: null,
    logo: null,
    cards: [],
    clips: {
      et: [],
      d3: [],
      trail: [],
    },
  };

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = 'sync';
      img.onload = () => {
        if (typeof img.decode === 'function') {
          img.decode().then(() => resolve(img)).catch(() => resolve(img));
        } else {
          resolve(img);
        }
      };
      img.onerror = () => reject(new Error('Failed to load ' + src));
      img.src = src;
    });
  }

  function loadSequence(dir, count, step = 1) {
    const promises = [];
    for (let i = 1; i <= count; i += step) {
      const idx = String(i).padStart(3, '0');
      promises.push(loadImage(`${dir}/f_${idx}.jpg`));
    }
    return Promise.all(promises);
  }

  async function loadAllAssets() {
    const [
      galleryFull,
      galleryTop,
      previewEt,
      preview3d,
      previewTrail,
      logo,
      cards,
      clipEt,
      clip3d,
      clipTrail,
    ] = await Promise.all([
      loadImage('assets/screenshots/gallery_full.png'),
      loadImage('assets/screenshots/gallery_top.png'),
      loadImage('assets/screenshots/preview_et_playing.png'),
      loadImage('assets/screenshots/preview_3d_playing.png'),
      loadImage('assets/screenshots/preview_trail_playing.png'),
      loadImage('assets/chessions-logo.svg'),
      Promise.all([
        'assets/screenshots/cards/card_01.png',
        'assets/screenshots/cards/card_03.png',
        'assets/screenshots/cards/card_02.png',
        'assets/screenshots/cards/card_04.png',
        'assets/screenshots/cards/card_06.png',
        'assets/screenshots/cards/card_08.png',
        'assets/screenshots/cards/card_11.png',
        'assets/screenshots/cards/card_12.png',
      ].map(loadImage)),
      loadSequence('assets/clips/et', 140, 1),
      loadSequence('assets/clips/3d', 84, 1),
      loadSequence('assets/clips/trail', 116, 1),
    ]);

    ASSETS.galleryFull = galleryFull;
    ASSETS.galleryTop = galleryTop;
    ASSETS.previewEt = previewEt;
    ASSETS.preview3d = preview3d;
    ASSETS.previewTrail = previewTrail;
    ASSETS.logo = logo;
    ASSETS.cards = cards;
    ASSETS.clips.et = clipEt;
    ASSETS.clips.d3 = clip3d;
    ASSETS.clips.trail = clipTrail;
  }

  // ---------------- Drawing Helpers ----------------
  function rrect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function drawStudioGround(ctx, f, accentAlpha = 0.0) {
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle architectural 8x8 reference grid drifting imperceptibly for depth
    ctx.save();
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.026)';
    ctx.lineWidth = 1;
    const step = 96;
    const ox = ((f * 0.12) % step);
    for (let x = -step + ox; x < W + step; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 0; y < H + step; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    ctx.restore();

    if (accentAlpha > 0.001) {
      const grad = ctx.createRadialGradient(W * 0.5, H * 0.48, 40, W * 0.5, H * 0.48, 860);
      grad.addColorStop(0, `rgba(37, 99, 235, ${0.14 * accentAlpha})`);
      grad.addColorStop(1, 'rgba(37, 99, 235, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
    }
  }

  function drawRoundedImage(ctx, img, x, y, w, h, r, cover = true) {
    if (!img) return;
    ctx.save();
    rrect(ctx, x, y, w, h, r);
    ctx.clip();
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    let sx = 0, sy = 0, sw = iw, sh = ih;
    if (cover) {
      const scale = Math.max(w / iw, h / ih);
      sw = w / scale;
      sh = h / scale;
      sx = (iw - sw) * 0.5;
      sy = (ih - sh) * 0.5;
      ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
    } else {
      const scale = Math.min(w / iw, h / ih);
      const dw = iw * scale;
      const dh = ih * scale;
      ctx.fillStyle = '#06080D';
      ctx.fillRect(x, y, w, h);
      ctx.drawImage(img, x + (w - dw) * 0.5, y + (h - dh) * 0.5, dw, dh);
    }
    ctx.restore();
  }

  // Draw desktop screenshot frame with realistic studio depth and crisp rim
  function drawPageFrame(ctx, drawContent, x, y, w, h, radius = 16, shadowAlpha = 0.62) {
    ctx.save();
    ctx.shadowColor = `rgba(0, 0, 0, ${shadowAlpha})`;
    ctx.shadowBlur = 64;
    ctx.shadowOffsetY = 26;
    ctx.fillStyle = '#121212';
    rrect(ctx, x, y, w, h, radius);
    ctx.fill();
    ctx.restore();

    ctx.save();
    rrect(ctx, x, y, w, h, radius);
    ctx.clip();
    drawContent(x, y, w, h);
    ctx.restore();

    // Subtle crisp top-lit bezel
    ctx.save();
    rrect(ctx, x, y, w, h, radius);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.13)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  // Draw live Chessions preview page (screenshot + live animated clip inside the exact player viewport!)
  function drawLivePreviewPage(ctx, screenshotImg, clipArr, clipFrameIdx, opts = {}) {
    const {
      x = 0,
      y = 0,
      w = 1440,
      h = 900,
      isWidescreen = false,
      timeSec = 13.5,
      totalSec = 27,
      useBtnPress = 0,
      highlightSpecIdx = -1,
    } = opts;

    // 1. Base authentic Retina desktop screenshot (2880x1800 -> w x h)
    ctx.drawImage(screenshotImg, 0, 0, screenshotImg.naturalWidth, screenshotImg.naturalHeight, x, y, w, h);

    const sx = w / 1440;
    const sy = h / 900;

    // 2. Live animated video clip composited pixel-perfectly over the real video viewport!
    // Measured CSS rect of player card on 1440x900: left=273, top=108.5, width=514, height=567.45
    // Video viewport sits cleanly above the scrubber bar (y=572 CSS)
    const clipImg = clipArr[clamp(Math.floor(clipFrameIdx), 0, clipArr.length - 1)];
    if (clipImg) {
      const vx = x + 274 * sx;
      const vy = y + 109 * sy;
      const vw = 512 * sx;
      const vh = 463 * sy;

      ctx.save();
      rrect(ctx, vx, vy, vw, vh, 10 * sx);
      ctx.clip();
      ctx.fillStyle = '#06080D';
      ctx.fillRect(vx, vy, vw, vh);

      if (isWidescreen) {
        // 16:9 widescreen preview centered cleanly inside player card
        const dw = vw;
        const dh = dw * (9 / 16);
        const dy = vy + (vh - dh) * 0.5;
        ctx.drawImage(clipImg, vx, dy, dw, dh);
      } else {
        // 1:1 square preview fitted inside player card
        const side = Math.min(vw, vh);
        const dx = vx + (vw - side) * 0.5;
        const dy = vy + (vh - side) * 0.5;
        ctx.drawImage(clipImg, dx, dy, side, side);
      }

      // Preserve the subtle PREMIUM badge on top-left when widescreen/trail
      if (opts.premiumBadge) {
        const bx = vx + 14 * sx;
        const by = vy + 14 * sy;
        const bw = 96 * sx;
        const bh = 28 * sy;
        ctx.fillStyle = 'rgba(18, 18, 22, 0.84)';
        rrect(ctx, bx, by, bw, bh, 7 * sx);
        ctx.fill();
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
        ctx.lineWidth = 1.2 * sx;
        ctx.stroke();
        ctx.fillStyle = C.gold;
        ctx.font = `600 ${11.5 * sx}px Inter, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('★ PREMIUM', bx + bw * 0.5, by + bh * 0.52);
      }
      ctx.restore();

      // 3. Live progress bar fill & timestamp matching active clip playback!
      const barX = x + 290 * sx;
      const barY = y + 574.5 * sy;
      const barW = 480 * sx;
      const barH = 4 * sy;
      const frac = clamp(timeSec / totalSec);

      // Clean track & animated fill
      ctx.save();
      ctx.fillStyle = '#1E2532';
      rrect(ctx, barX, barY, barW, barH, 2 * sy);
      ctx.fill();
      ctx.fillStyle = C.sky;
      rrect(ctx, barX, barY, barW * frac, barH, 2 * sy);
      ctx.fill();
      // Scrubber thumb
      ctx.beginPath();
      ctx.arc(barX + barW * frac, barY + barH * 0.5, 5.5 * sx, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();

      // Overwrite "0:00 / 0:27" cleanly with live timecode
      const tBoxX = x + 285 * sx;
      const tBoxY = y + 588 * sy;
      ctx.fillStyle = '#07090E';
      ctx.fillRect(tBoxX, tBoxY, 105 * sx, 22 * sy);
      const secInt = Math.floor(timeSec);
      const timeStr = `0:${String(secInt).padStart(2, '0')} / 0:${String(totalSec).padStart(2, '0')}`;
      ctx.fillStyle = '#CBD5E1';
      ctx.font = `500 ${12.5 * sx}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(timeStr, tBoxX + 4 * sx, tBoxY + 11 * sy);
      ctx.restore();
    }

    // 4. Optional subtle highlight ring on real preset specs (right panel)
    if (highlightSpecIdx >= 0) {
      // Exact measured positions on preview_et_playing.png (1440x900 CSS)
      const specBoxes = [
        { x: 824, y: 173, w: 256, h: 30 }, // Moves 11 · Main Move #6 · Effects 11
        { x: 828, y: 396, w: 398, h: 98 }, // Board classic / Pieces alpha / Ratio 1:1
        { x: 828, y: 492, w: 398, h: 96 }, // Capture fade_expand / Camera Follow / Blur Off
      ];
      const sb = specBoxes[highlightSpecIdx];
      if (sb) {
        ctx.save();
        rrect(ctx, x + sb.x * sx, y + sb.y * sy, sb.w * sx, sb.h * sy, 10 * sx);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.78)';
        ctx.lineWidth = 2.2 * sx;
        ctx.stroke();
        ctx.restore();
      }
    }

    // 5. Optional real Use Template button press reaction
    // Non-premium (preview_et): y=215 CSS; Premium (preview_trail): y=243 CSS (shifted down by PREMIUM badge)
    if (useBtnPress > 0.001) {
      const btnY = opts.premiumBadge ? 243 : 215;
      const bx = x + 828 * sx;
      const by = y + btnY * sy;
      const bw = 400 * sx;
      const bh = 44 * sy;
      ctx.save();
      const dip = useBtnPress * 2.5 * sy;
      rrect(ctx, bx - 4 * sx, by - 4 * sy + dip, bw + 8 * sx, bh + 8 * sy, 12 * sx);
      ctx.strokeStyle = `rgba(96, 165, 250, ${0.85 * useBtnPress})`;
      ctx.lineWidth = 3 * sx;
      ctx.stroke();

      // Subtle bright press flash inside button
      rrect(ctx, bx, by + dip, bw, bh, 9 * sx);
      ctx.fillStyle = `rgba(255, 255, 255, ${0.18 * useBtnPress})`;
      ctx.fill();
      ctx.restore();
    }
  }

  // Crafted vector cursor with subtle shadow and click ripple
  function drawCursor(ctx, x, y, press = 0, ripple = 0, scale = 1.0) {
    ctx.save();
    if (ripple > 0.001 && ripple < 1) {
      const r = lerp(6, 46, easeOutCubic(ripple));
      const a = (1 - ripple) * 0.72;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(56, 189, 248, ${a})`;
      ctx.lineWidth = 2.6 * (1 - ripple * 0.5);
      ctx.stroke();
    }

    ctx.translate(x, y);
    const s = scale * (1 - 0.12 * press);
    ctx.scale(s, s);
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 5;

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 27);
    ctx.lineTo(7.2, 20.8);
    ctx.lineTo(12.2, 31.5);
    ctx.lineTo(16.4, 29.6);
    ctx.lineTo(11.3, 18.9);
    ctx.lineTo(20.2, 18.6);
    ctx.closePath();

    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.1;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();
  }

  // Draw clean single-line editorial copy (no kickers, no ALL CAPS, regular/medium Inter)
  function drawEditorialLine(ctx, text, y, opts = {}) {
    const {
      size = 64,
      weight = 500,
      color = C.ink,
      alpha = 1,
      yOffset = 0,
      clipH = 90,
      x = W * 0.5,
      align = 'center',
    } = opts;
    if (alpha <= 0.001) return;
    ctx.save();
    ctx.globalAlpha = clamp(alpha);
    ctx.beginPath();
    ctx.rect(0, y - clipH * 0.62, W, clipH * 1.24);
    ctx.clip();
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px Inter, sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + yOffset);
    ctx.restore();
  }

  // =========================================================================
  // BEAT 1 (f 0 .. 352): Kinetic Slot Headline -> 5 Real Template Cards Fan -> Dock
  // =========================================================================
  function drawBeat1(ctx, f) {
    const splitP = travel(f, T.slotSplit, 44);     // 68 -> 112
    const fanP = arrive(f, T.fanStart, 64);        // 112 -> 176
    const dockP = travel(f, T.dockStart, 48);      // 304 -> 352

    drawStudioGround(ctx, f, 0.65 * (1 - dockP));

    // When docking into Beat 2 (f 304..352), smoothly reveal the real gallery page behind card 1!
    const pageScale = 1.08;
    const pageW = 1440 * pageScale; // 1555.2
    const pageH = 900 * pageScale;  // 972
    const pageX = (W - pageW) * 0.5;
    const pageY = (H - pageH) * 0.5;

    // Exact target rect of Card 1 on the desktop gallery frame
    // CSS card1: x=240, y=228, w=276.5, h=276.5 @ 1440x900
    const slot1X = pageX + 240 * pageScale;
    const slot1Y = pageY + 228 * pageScale;
    const slot1W = 276.5 * pageScale;
    const slot1H = 276.5 * pageScale;

    if (dockP > 0.01) {
      ctx.save();
      ctx.globalAlpha = easeOutCubic(dockP);
      const introS = logMix(0.94, 1.0, dockP);
      ctx.translate(W * 0.5, H * 0.5);
      ctx.scale(introS, introS);
      ctx.translate(-W * 0.5, -H * 0.5);
      drawPageFrame(ctx, (px, py, pw, ph) => {
        ctx.drawImage(
          ASSETS.galleryFull,
          0, 0, 2880, 1800,
          px, py, pw, ph
        );
      }, pageX, pageY, pageW, pageH, 16, 0.55);
      ctx.restore();
    }

    // Phase A (f 0..150): Kinetic line "Great moves deserve" | [CARD SLOT] | "great edits"
    if (f < 178) {
      const enterP = arrive(f, 0, 26); // Already moving at frame 0!
      const leaveLineP = travel(f, 118, 44);
      const lineAlpha = (1 - leaveLineP);
      const baseDrift = (f - 30) * 0.14;
      const lineY = H * 0.5 - leaveLineP * 54;

      ctx.save();
      ctx.font = '500 66px Inter, sans-serif';
      const leftStr = 'Great moves deserve ';
      const rightStr = 'great edits';
      const leftW = ctx.measureText(leftStr).width;
      const rightW = ctx.measureText(rightStr).width;
      const totalW = leftW + rightW;
      const startX = (W - totalW) * 0.5 + baseDrift;

      // Opening horizontal gap splits symmetrically using fast expo-out ahead of card_01 (mathematically zero overlap!)
      const openP = arrive(f, T.slotSplit, 38);
      const cardPreviewW = f >= 74 ? lerp(120, 404, arrive(f, 74, 34)) : 0;
      const halfGap = Math.max(openP * 244, cardPreviewW > 0 ? cardPreviewW * 0.5 + 44 : 0);
      const leftX = Math.min(
        lerp(startX, W * 0.5 - halfGap - leftW, openP),
        cardPreviewW > 0 ? W * 0.5 - cardPreviewW * 0.5 - 42 - leftW : W
      );
      const rightX = Math.max(
        lerp(startX + leftW, W * 0.5 + halfGap, openP),
        cardPreviewW > 0 ? W * 0.5 + cardPreviewW * 0.5 + 42 : -W
      );

      // Masked vertical reveal at f 0..26 (single crisp ink colour — no two-colour statement!)
      ctx.globalAlpha = clamp(lineAlpha);
      ctx.beginPath();
      ctx.rect(0, lineY - 56, W, 112);
      ctx.clip();

      const enterY = (1 - enterP) * 48;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = C.ink;
      ctx.fillText(leftStr, leftX, lineY + enterY);
      ctx.fillStyle = C.ink;
      ctx.fillText(rightStr, rightX, lineY + enterY);
      ctx.restore();
    }

    // Phase B (f 74..352): 5 Real Chessions Template Cards Fanning in Depth!
    if (f >= 74) {
      const card0Appear = arrive(f, 74, 34);
      const idleDrift = Math.sin((f - 112) * 0.025) * 6;

      // Flanking cards (4 real cards from chessions.online/template)
      const flanks = [
        { img: ASSETS.cards[4], dx: -600, dy: 42, rot: -0.10, scale: 0.72, delay: 22 },
        { img: ASSETS.cards[5], dx: 600, dy: 42, rot: 0.10, scale: 0.72, delay: 26 },
        { img: ASSETS.cards[1], dx: -330, dy: 16, rot: -0.055, scale: 0.86, delay: 8 },
        { img: ASSETS.cards[2], dx: 330, dy: 16, rot: 0.055, scale: 0.86, delay: 12 },
      ];

      for (const fl of flanks) {
        const p = arrive(f, T.fanStart + fl.delay, 44);
        const exitFlank = travel(f, T.dockStart - 8, 34);
        if (p <= 0.001 || exitFlank >= 0.999) continue;

        const baseSize = 376;
        const sz = baseSize * fl.scale * lerp(0.84, 1.0, p) * lerp(1.0, 0.86, exitFlank);
        const cx = W * 0.5 + fl.dx * p * lerp(1.0, 1.32, exitFlank);
        const cy = H * 0.49 + fl.dy * p + idleDrift * (fl.dx < 0 ? -0.6 : 0.6) + exitFlank * 40;
        const rot = fl.rot * p * (1 + exitFlank * 0.4);
        const alpha = clamp(p * 1.4) * (1 - exitFlank);

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(cx, cy);
        ctx.rotate(rot);
        ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
        ctx.shadowBlur = 38;
        ctx.shadowOffsetY = 18;
        drawRoundedImage(ctx, fl.img, -sz * 0.5, -sz * 0.5, sz, sz, 18, true);
        rrect(ctx, -sz * 0.5, -sz * 0.5, sz, sz, 18);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      }

      // Hero center card (card_01: e.t Knight !!) -> docks 1:1 into gallery slot 1!
      const heroBaseW = lerp(120, 404, card0Appear);
      const heroBaseH = heroBaseW;
      const heroCx = lerp(W * 0.5, slot1X + slot1W * 0.5, dockP);
      const heroCy = lerp(H * 0.48 + idleDrift * 0.4, slot1Y + slot1H * 0.5, dockP);
      const heroW = lerp(heroBaseW, slot1W, dockP);
      const heroH = lerp(heroBaseH, slot1H, dockP);
      const heroR = lerp(20, 14, dockP);

      ctx.save();
      ctx.globalAlpha = clamp(card0Appear * 1.6);
      ctx.shadowColor = `rgba(0, 0, 0, ${0.62 * (1 - dockP * 0.85)})`;
      ctx.shadowBlur = 50 * (1 - dockP * 0.8);
      ctx.shadowOffsetY = 22 * (1 - dockP * 0.8);
      drawRoundedImage(
        ctx,
        ASSETS.cards[0],
        heroCx - heroW * 0.5,
        heroCy - heroH * 0.5,
        heroW,
        heroH,
        heroR,
        true
      );
      rrect(ctx, heroCx - heroW * 0.5, heroCy - heroH * 0.5, heroW, heroH, heroR);
      ctx.strokeStyle = `rgba(56, 189, 248, ${lerp(0.45, 0.08, dockP)})`;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // Subtle concise promise line below the 5-card fan (f 156..312)
    if (f >= 152 && f < 328) {
      const inP = arrive(f, 156, 26);
      const outP = travel(f, 292, 30);
      drawEditorialLine(ctx, 'Skip manual keyframing', H * 0.86, {
        size: 52,
        weight: 500,
        color: C.ink,
        alpha: clamp(inP) * (1 - outP),
        yOffset: (1 - inP) * 34 + outP * 28,
      });
    }
  }

  // =========================================================================
  // BEAT 2 (f 352 .. 672): Real chessions.online/template Gallery + Scroll + Click
  // =========================================================================
  function drawBeat2(ctx, f) {
    drawStudioGround(ctx, f, 0.2);

    const pageScale = 1.08;
    const pageW = 1440 * pageScale;
    const pageH = 900 * pageScale;
    const pageX = (W - pageW) * 0.5;
    const pageY = (H - pageH) * 0.5;

    // Smooth vertical scroll through real gallery_full.png (2880px wide)
    // Scroll down to reveal rows 2-4 (All Game, Premium, Music, 3D Bishop, Queen), then smoothly back to row 1!
    const downP = travel(f, T.scrollStart, 84); // 444 -> 528
    const upP = travel(f, T.scrollMid + 14, 56); // 542 -> 598
    const scrollCssY = lerp(0, 520, downP) * (1 - upP);
    const srcScrollY = scrollCssY * 2; // 2x Retina pixels

    // Gentle camera push-in toward card 1 right before the click (f 580..656)
    const focusP = travel(f, 580, 62);
    const camZoom = logMix(1.0, 1.24, focusP);
    const camTx = lerp(0, 290, focusP);
    const camTy = lerp(0, 96, focusP);
    const idleCreep = (f - T.b2Start) * 0.00018;

    // Card 1 screen coordinates inside the 1440x900 page
    const card1PxX = pageX + 240 * pageScale;
    const card1PxY = pageY + (228 - scrollCssY) * pageScale;
    const card1PxW = 276.5 * pageScale;
    const card1PxH = 276.5 * pageScale;

    // Hover & click states
    const cursorMoveP = travel(f, 578, 56);
    const hoverP = clamp(invLerp(618, 636, f));
    const clickPulse = Math.exp(-Math.pow((f - T.cardClick) / 7, 2)) * (f >= T.cardClick - 4 ? 1 : 0);
    const clickRipple = f >= T.cardClick ? clamp((f - T.cardClick) / 28) : 0;

    // Expand transition into Beat 3 (f 650..672)
    const expandP = travel(f, 650, 22);

    ctx.save();
    ctx.translate(W * 0.5, H * 0.5);
    ctx.scale(camZoom + idleCreep, camZoom + idleCreep);
    ctx.translate(-W * 0.5 + camTx, -H * 0.5 + camTy);

    // Draw real scrollable Chessions /template screenshot
    drawPageFrame(ctx, (px, py, pw, ph) => {
      const fullImg = ASSETS.galleryFull;
      // Draw scrolled main area from gallery_full.png
      const maxSy = Math.max(0, fullImg.naturalHeight - 1800);
      const sy = clamp(srcScrollY, 0, maxSy);
      ctx.drawImage(fullImg, 0, sy, 2880, 1800, px, py, pw, ph);

      // Keep the left Chessions sidebar fixed as on the live website!
      const sideW = 200 * pageScale;
      ctx.drawImage(ASSETS.galleryTop, 0, 0, 400, 1800, px, py, sideW, ph);
    }, pageX, pageY, pageW, pageH, 16, 0.65);

    // Hover & press elevation on Card 1 (real card_01 crisp overlay so it lifts cleanly!)
    if (hoverP > 0.001) {
      const lift = hoverP * 5 - clickPulse * 4;
      const grow = 1 + hoverP * 0.025 - clickPulse * 0.02;
      const cx = card1PxX + card1PxW * 0.5;
      const cy = card1PxY + card1PxH * 0.5 - lift;
      const w = card1PxW * grow;
      const h = card1PxH * grow;

      ctx.save();
      ctx.shadowColor = 'rgba(37, 99, 235, 0.42)';
      ctx.shadowBlur = 32 * hoverP;
      ctx.shadowOffsetY = 12 * hoverP;
      drawRoundedImage(ctx, ASSETS.cards[0], cx - w * 0.5, cy - h * 0.5, w, h, 14, true);
      rrect(ctx, cx - w * 0.5, cy - h * 0.5, w, h, 14);
      ctx.strokeStyle = `rgba(56, 189, 248, ${0.85 * hoverP})`;
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.restore();
    }

    // Crafted pointer gliding smoothly to Card 1 and clicking at f 640
    if (f >= 572) {
      const startX = pageX + pageW * 0.68;
      const startY = pageY + pageH * 0.64;
      const targetX = card1PxX + card1PxW * 0.56;
      const targetY = card1PxY + card1PxH * 0.52;
      const curX = lerp(startX, targetX, cursorMoveP);
      const curY = lerp(startY, targetY, cursorMoveP) - Math.sin(cursorMoveP * Math.PI) * 34;
      const curAlpha = arrive(f, 572, 16) * (1 - expandP);
      ctx.save();
      ctx.globalAlpha = clamp(curAlpha);
      drawCursor(ctx, curX, curY, clickPulse, clickRipple, 1.05);
      ctx.restore();
    }
    ctx.restore();

    // Carried-card zoom morph out of Beat 2 into Beat 3 (f 650..672)
    if (expandP > 0.001) {
      // Morph card_01 cleanly toward the preview player box at Beat 3 start!
      const b3PageW = 1440 * 1.12;
      const b3PageH = 900 * 1.12;
      const b3PageX = (W - b3PageW) * 0.5;
      const b3PageY = (H - b3PageH) * 0.5;
      const dstX = b3PageX + 275 * 1.12;
      const dstY = b3PageY + 110 * 1.12;
      const dstW = 510 * 1.12;
      const dstH = 456 * 1.12;

      // Approximate screen-space rect of card1 under camZoom
      const sCx = W * 0.5 + ((card1PxX + card1PxW * 0.5) - W * 0.5 + camTx) * camZoom;
      const sCy = H * 0.5 + ((card1PxY + card1PxH * 0.5) - H * 0.5 + camTy) * camZoom;
      const sW = card1PxW * camZoom;
      const sH = card1PxH * camZoom;

      const x = lerp(sCx - sW * 0.5, dstX, expandP);
      const y = lerp(sCy - sH * 0.5, dstY, expandP);
      const w = lerp(sW, dstW, expandP);
      const h = lerp(sH, dstH, expandP);

      // Smoothly bring in the real preview_et_playing background around the morphing card
      ctx.save();
      ctx.globalAlpha = easeInOutCubic(expandP);
      drawStudioGround(ctx, f, 0.25);
      drawPageFrame(ctx, (px, py, pw, ph) => {
        drawLivePreviewPage(ctx, ASSETS.previewEt, ASSETS.clips.et, 0, {
          x: px, y: py, w: pw, h: ph, timeSec: 11.5, totalSec: 27,
        });
      }, b3PageX, b3PageY, b3PageW, b3PageH, 16, 0.65);
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = 1 - easeInExpo(clamp((expandP - 0.55) / 0.45));
      drawRoundedImage(ctx, ASSETS.cards[0], x, y, w, h, 14, true);
      ctx.restore();
    }
  }

  // =========================================================================
  // BEAT 3 (f 672 .. 1056): Real template-preview (e.t) + Live Playback + Macro Specs
  // =========================================================================
  function drawBeat3(ctx, f) {
    drawStudioGround(ctx, f, 0.28);

    const localF = f - T.b3Start; // 0..384
    const pageScale = 1.12;
    const pageW = 1440 * pageScale;
    const pageH = 900 * pageScale;
    const pageX = (W - pageW) * 0.5;
    const pageY = (H - pageH) * 0.5;

    // Live playback of real e.t animation clip (140 frames @ 20fps = 7s; map across 384 frames = 6.4s)
    // Peak brilliant knight !! spotlight lands right around localF = 240..300 (f 912..972, Poster Frame = f 960!)
    const clipIdx = clamp(Math.floor((localF / 384) * 136), 0, ASSETS.clips.et.length - 1);
    const liveSec = 11.5 + (clipIdx / 20);

    // Camera choreography:
    // 672..768: Clean establishing shot of full real template-preview page (subtle push 1.00 -> 1.05)
    // 768..920: Smooth glide right & zoom (1.22x) to inspect real preset specs (Board classic, Pieces alpha, Camera Follow)
    // 920..1056: Widen gracefully back to Poster Frame (1.06x) as the brilliant Knight !! hits spotlight!
    const macroIn = travel(f, 756, 56);
    const macroOut = travel(f, 912, 60);
    const macroAmt = macroIn * (1 - macroOut);

    const baseZoom = logMix(1.0, 1.06, clamp(localF / 384));
    const camZoom = logMix(baseZoom, 1.18, macroAmt);
    const camTx = lerp(0, -150, macroAmt) + lerp(14, -6, clamp(localF / 384));
    const camTy = lerp(0, 26, macroAmt);

    // Highlight real specs sequentially synced to TTS 03_preview
    let specIdx = -1;
    if (f >= T.spec1 && f < T.spec2) specIdx = 0;      // Moves 11 / Main Move #6 / Effects 11
    else if (f >= T.spec2 && f < T.spec3) specIdx = 1; // Board classic / Pieces alpha / Ratio 1:1
    else if (f >= T.spec3 && f < 938) specIdx = 2;     // Capture fade_expand / Camera Follow

    ctx.save();
    ctx.translate(W * 0.5, H * 0.5);
    ctx.scale(camZoom, camZoom);
    ctx.translate(-W * 0.5 + camTx, -H * 0.5 + camTy);

    drawPageFrame(ctx, (px, py, pw, ph) => {
      drawLivePreviewPage(ctx, ASSETS.previewEt, ASSETS.clips.et, clipIdx, {
        x: px,
        y: py,
        w: pw,
        h: ph,
        isWidescreen: false,
        timeSec: liveSec,
        totalSec: 27,
        highlightSpecIdx: specIdx,
      });
    }, pageX, pageY, pageW, pageH, 16, 0.68);
    ctx.restore();
  }

  // =========================================================================
  // BEAT 4 (f 1056 .. 1408): Style Switch Spectacle (1:1 Reels <-> 16:9 3D Bishop)
  // =========================================================================
  function drawBeat4(ctx, f) {
    // Sub-beat 4A (1056..1184): Dual Live 1:1 Reels/Shorts Showcase (e.t + Ghost Trail)
    if (f < T.switch3d) {
      drawStudioGround(ctx, f, 0.45);
      const lf = f - T.b4Start; // 0..128
      const inP = arrive(f, T.b4Start, 26);
      const drift = (lf / 128) * 18;

      const cardSize = 576;
      const gap = 88;
      const leftX = W * 0.5 - gap * 0.5 - cardSize - (1 - inP) * 90 + drift * 0.4;
      const rightX = W * 0.5 + gap * 0.5 + (1 - inP) * 90 - drift * 0.4;
      const cardY = 236;

      // Live frames from both 1:1 templates playing side-by-side!
      const etIdx = clamp(Math.floor(42 + lf * 0.65), 0, ASSETS.clips.et.length - 1);
      const trIdx = clamp(Math.floor(10 + lf * 0.72), 0, ASSETS.clips.trail.length - 1);

      const drawReelTile = (img, x, y, title, meta, badgeText, badgeColor) => {
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.62)';
        ctx.shadowBlur = 46;
        ctx.shadowOffsetY = 22;
        drawRoundedImage(ctx, img, x, y, cardSize, cardSize, 20, true);
        rrect(ctx, x, y, cardSize, cardSize, 20);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.lineWidth = 1.8;
        ctx.stroke();

        // Top-left authentic format pill
        ctx.shadowColor = 'transparent';
        ctx.fillStyle = 'rgba(11, 14, 20, 0.82)';
        rrect(ctx, x + 20, y + 20, 144, 38, 10);
        ctx.fill();
        ctx.strokeStyle = badgeColor;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = badgeColor;
        ctx.font = '600 15px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(badgeText, x + 92, y + 39.5);

        // Clean label directly on the dark ground below card (no unneeded plate)
        ctx.fillStyle = C.ink;
        ctx.font = '500 28px Inter, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(title, x + 4, y + cardSize + 44);
        ctx.fillStyle = C.muted;
        ctx.font = '400 22px "JetBrains Mono", monospace';
        ctx.textAlign = 'right';
        ctx.fillText(meta, x + cardSize - 4, y + cardSize + 44);
        ctx.restore();
      };

      drawReelTile(ASSETS.clips.et[etIdx], leftX, cardY, 'Classic Brilliant', '1:1 · 11 moves', 'FREE · 1:1', C.sky);
      drawReelTile(ASSETS.clips.trail[trIdx], rightX, cardY, 'Ghost Trail & Halo', '1:1 · Music', 'PREMIUM · 1:1', C.gold);

      // Single centered editorial line above the dual reels
      drawEditorialLine(ctx, 'Square reels to widescreen 3D', 124, {
        size: 56,
        weight: 500,
        color: C.ink,
        alpha: arrive(f, T.b4Start + 6, 22),
        yOffset: (1 - arrive(f, T.b4Start + 6, 22)) * 28,
      });
      return;
    }

    // Sub-beat 4B (1184..1312): 16:9 Cinematic 3D Bishop Spectacle!
    if (f < T.switchTrail) {
      const lf = f - T.switch3d; // 0..128
      const wipeP = arrive(f, T.switch3d, 22);
      const expandToFull = travel(f, T.switch3d + 16, 42);
      const subtleZoom = logMix(1.0, 1.07, clamp(lf / 128));

      drawStudioGround(ctx, f, 0.55);

      // Play the jaw-dropping 16:9 3D angled glowing bishop clip (frames 0..83)
      const d3Idx = clamp(Math.floor((lf / 128) * 76), 0, ASSETS.clips.d3.length - 1);
      const clipImg = ASSETS.clips.d3[d3Idx];

      // Wipe reveal from left-to-right opening into big 16:9 stage
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W * wipeP, H);
      ctx.clip();

      const w = lerp(1360, 1664, expandToFull) * subtleZoom;
      const h = w * (9 / 16);
      const x = (W - w) * 0.5;
      const y = (H - h) * 0.5 - 12;

      ctx.save();
      ctx.shadowColor = 'rgba(37, 99, 235, 0.34)';
      ctx.shadowBlur = 72;
      ctx.shadowOffsetY = 24;
      drawRoundedImage(ctx, clipImg, x, y, w, h, lerp(22, 16, expandToFull), true);
      rrect(ctx, x, y, w, h, lerp(22, 16, expandToFull));
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.36)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      // Authentic minimal metadata bar tucked cleanly at bottom-left inside safe area (measured width, zero overflow)
      const metaAlpha = arrive(f, T.switch3d + 14, 24);
      ctx.save();
      ctx.globalAlpha = metaAlpha;
      const pillX = Math.max(154, x + 28);
      const pillY = Math.min(H - 120, y + h - 68);
      ctx.font = '500 16px "JetBrains Mono", monospace';
      const detailStr = '16:9  ·  27 moves  ·  Camera Follow';
      const pillW = Math.ceil(132 + ctx.measureText(detailStr).width + 24);
      ctx.fillStyle = 'rgba(11, 14, 20, 0.86)';
      rrect(ctx, pillX, pillY, pillW, 44, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = C.gold;
      ctx.font = '600 15px Inter, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('★ PREMIUM', pillX + 18, pillY + 22.5);
      ctx.fillStyle = C.inkSoft;
      ctx.font = '500 16px "JetBrains Mono", monospace';
      ctx.fillText(detailStr, pillX + 126, pillY + 22.5);
      ctx.restore();

      ctx.restore();
      return;
    }

    // Sub-beat 4C (1312..1408): Smooth Return into Real preview_trail_playing.png Page
    drawStudioGround(ctx, f, 0.25);
    const lf = f - T.switchTrail; // 0..96
    const inP = arrive(f, T.switchTrail, 30);
    const pageScale = 1.12;
    const pageW = 1440 * pageScale;
    const pageH = 900 * pageScale;
    const pageX = (W - pageW) * 0.5;
    const pageY = (H - pageH) * 0.5;

    const trIdx = clamp(Math.floor(44 + lf * 0.55), 0, ASSETS.clips.trail.length - 1);
    const s = logMix(0.94, 1.02, inP);

    ctx.save();
    ctx.translate(W * 0.5, H * 0.5);
    ctx.scale(s, s);
    ctx.translate(-W * 0.5, -H * 0.5);
    drawPageFrame(ctx, (px, py, pw, ph) => {
      drawLivePreviewPage(ctx, ASSETS.previewTrail, ASSETS.clips.trail, trIdx, {
        x: px,
        y: py,
        w: pw,
        h: ph,
        isWidescreen: false,
        premiumBadge: true,
        timeSec: 10.5 + lf / 30,
        totalSec: 25,
      });
    }, pageX, pageY, pageW, pageH, 16, 0.68);
    ctx.restore();
  }

  // =========================================================================
  // BEAT 5 (f 1408 .. 1792): Macro Use Template Click -> 3-Step Studio Workflow & Export
  // =========================================================================
  function drawBeat5(ctx, f) {
    drawStudioGround(ctx, f, 0.30);

    // Phase 5A (1408..1516): Macro push onto real blue "Use Template" button & click at f 1472
    const handoffP = travel(f, T.workflowIn - 12, 34); // 1492 -> 1526

    if (handoffP < 0.999) {
      const pushP = travel(f, T.b5Start, 54); // 1408 -> 1462
      const pageScale = 1.12;
      const pageW = 1440 * pageScale;
      const pageH = 900 * pageScale;
      const pageX = (W - pageW) * 0.5;
      const pageY = (H - pageH) * 0.5;

      // Exact center of real "Use Template" button on Premium preview_trail (x=828..1228, y=243..287 CSS)
      const btnCx = pageX + 1028 * pageScale;
      const btnCy = pageY + 265 * pageScale;

      const camZoom = logMix(1.02, 1.62, pushP);
      const camTx = lerp(0, W * 0.5 - btnCx + 120, pushP);
      const camTy = lerp(0, H * 0.5 - btnCy + 40, pushP);

      const clickPulse = Math.exp(-Math.pow((f - T.useClick) / 6.5, 2)) * (f >= T.useClick - 4 ? 1 : 0);
      const clickRipple = f >= T.useClick ? clamp((f - T.useClick) / 28) : 0;
      const curP = travel(f, T.b5Start + 10, 48);

      const trIdx = clamp(Math.floor(96 + (f - T.b5Start) * 0.25), 0, ASSETS.clips.trail.length - 1);

      ctx.save();
      ctx.globalAlpha = 1 - handoffP;
      ctx.translate(W * 0.5, H * 0.5);
      ctx.scale(camZoom * lerp(1.0, 1.08, handoffP), camZoom * lerp(1.0, 1.08, handoffP));
      ctx.translate(-W * 0.5 + camTx, -H * 0.5 + camTy);

      drawPageFrame(ctx, (px, py, pw, ph) => {
        drawLivePreviewPage(ctx, ASSETS.previewTrail, ASSETS.clips.trail, trIdx, {
          x: px,
          y: py,
          w: pw,
          h: ph,
          isWidescreen: false,
          premiumBadge: true,
          timeSec: 14.0 + (f - T.b5Start) / 30,
          totalSec: 25,
          useBtnPress: clickPulse,
        });
      }, pageX, pageY, pageW, pageH, 16, 0.68);

      const curX = lerp(btnCx - 240, btnCx + 18, curP);
      const curY = lerp(btnCy + 190, btnCy + 4, curP) - Math.sin(curP * Math.PI) * 28;
      drawCursor(ctx, curX, curY, clickPulse, clickRipple, 0.92);
      ctx.restore();
    }

    // Phase 5B (1492..1792): Clean Studio Apply & WebCodecs Export Card
    if (handoffP > 0.001) {
      const inP = easeOutExpo(handoffP);
      const lf = Math.max(0, f - T.workflowIn);
      const drift = (lf / 288) * 14;

      // Studio container (clean Chessions dark UI, 1480 x 740 centered with generous safe margin)
      const cw = 1480;
      const ch = 720;
      const cx = (W - cw) * 0.5;
      const cy = (H - ch) * 0.5;

      // Exit fold prep right before Beat 6 (1764..1792)
      const exitP = travel(f, 1764, 28);

      ctx.save();
      ctx.globalAlpha = clamp(inP * 1.4);
      const scale = logMix(0.93, 1.0, inP) * logMix(1.0, 1.02, clamp(lf / 288));
      ctx.translate(W * 0.5, H * 0.5);
      ctx.scale(scale, scale);
      ctx.translate(-W * 0.5, -H * 0.5);

      // Outer studio card panel (fades out cleanly at exitP while the live video tile carries into Beat 6!)
      ctx.save();
      ctx.globalAlpha = 1 - exitP;
      ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
      ctx.shadowBlur = 64;
      ctx.shadowOffsetY = 26;
      ctx.fillStyle = '#141821';
      rrect(ctx, cx, cy, cw, ch, 22);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = C.borderHi;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Top bar inside studio card
      ctx.fillStyle = '#1A202C';
      rrect(ctx, cx, cy, cw, 64, 22);
      ctx.fill();
      ctx.fillRect(cx, cy + 40, cw, 24);
      ctx.strokeStyle = C.border;
      ctx.beginPath();
      ctx.moveTo(cx, cy + 64);
      ctx.lineTo(cx + cw, cy + 64);
      ctx.stroke();

      // Chessions mark + title in studio header
      if (ASSETS.logo) {
        ctx.drawImage(ASSETS.logo, cx + 28, cy + 16, 32, 32);
      }
      ctx.fillStyle = C.ink;
      ctx.font = '600 20px Inter, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('Chessions Animation Studio', cx + 72, cy + 32);
      ctx.fillStyle = C.muted;
      ctx.font = '500 16px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.fillText('Template: e.t  ·  WebCodecs MP4', cx + cw - 30, cy + 32);

      // Right Panel: 3-Step Apply & Browser Export Workflow (authentic to Chessions)
      const rx = cx + 676;
      const rw = cw - 720;

      // Step 1: Select Main Move (interactive move strip with #6 Nf5!! locked in Teal!)
      const tapP = arrive(f, T.mainMoveTap, 24);
      ctx.fillStyle = C.ink;
      ctx.font = '600 26px Inter, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('1. Choose your Main Move', rx, cy + 132);

      const moves = [
        { num: '#4', san: 'Bc4', inRange: true },
        { num: '#5', san: 'Nc6', inRange: true },
        { num: '#6', san: 'Nf5!!', main: true, inRange: true },
        { num: '#7', san: 'g6', inRange: true },
        { num: '#8', san: 'Qg4', inRange: false },
      ];
      const chipW = 136;
      const chipH = 74;
      const chipGap = 14;
      const chipY = cy + 164;

      for (let i = 0; i < moves.length; i++) {
        const m = moves[i];
        const mx = rx + i * (chipW + chipGap);
        const isSelected = m.main && tapP > 0.01;

        ctx.save();
        rrect(ctx, mx, chipY, chipW, chipH, 12);
        if (isSelected) {
          ctx.fillStyle = `rgba(26, 188, 156, ${0.18 + 0.10 * tapP})`;
          ctx.fill();
          ctx.strokeStyle = C.teal;
          ctx.lineWidth = 2.4;
          ctx.stroke();
        } else if (m.inRange && tapP > 0.25) {
          ctx.fillStyle = 'rgba(37, 99, 235, 0.12)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
          ctx.lineWidth = 1.4;
          ctx.stroke();
        } else {
          ctx.fillStyle = '#1B2230';
          ctx.fill();
          ctx.strokeStyle = C.border;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }

        ctx.fillStyle = isSelected ? C.teal : C.muted;
        ctx.font = '500 15px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(m.num, mx + chipW * 0.5, chipY + 24);
        ctx.fillStyle = C.ink;
        ctx.font = '600 22px "JetBrains Mono", monospace';
        ctx.fillText(m.san, mx + chipW * 0.5, chipY + 51);
        ctx.restore();
      }

      // Highlighted "In Move" range status line
      ctx.fillStyle = tapP > 0.3 ? C.sky : C.muted;
      ctx.font = '500 18px Inter, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(
        tapP > 0.3 ? 'In Move range synced · 11 template effects aligned to #6 Nf5!!' : 'Select key tactical move to align template effects',
        rx,
        cy + 272
      );

      // Divider
      ctx.strokeStyle = C.border;
      ctx.beginPath();
      ctx.moveTo(rx, cy + 312);
      ctx.lineTo(rx + rw, cy + 312);
      ctx.stroke();

      // Step 2: Bundled Preset Summary Chips (exact specs from real page)
      ctx.fillStyle = C.ink;
      ctx.font = '600 26px Inter, sans-serif';
      ctx.fillText('2. Preset Applied Automatically', rx, cy + 362);

      const specs = ['Board: Classic', 'Pieces: Alpha', 'Camera: Follow', 'Effects: 11'];
      const sw = 172;
      const sGap = 14;
      for (let i = 0; i < specs.length; i++) {
        const sx = rx + i * (sw + sGap);
        const sy = cy + 394;
        ctx.fillStyle = '#1B2230';
        rrect(ctx, sx, sy, sw, 48, 10);
        ctx.fill();
        ctx.strokeStyle = C.border;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = C.inkSoft;
        ctx.font = '500 17px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(specs[i], sx + sw * 0.5, sy + 24.5);
      }

      // Divider
      ctx.strokeStyle = C.border;
      ctx.beginPath();
      ctx.moveTo(rx, cy + 480);
      ctx.lineTo(rx + rw, cy + 480);
      ctx.stroke();

      // Step 3: WebCodecs Browser Export Progress Bar
      const expP = easeInOutCubic(invLerp(T.exportStart, T.exportDone, f));
      const isDone = f >= T.exportDone;
      const pct = Math.round(expP * 100);

      ctx.fillStyle = C.ink;
      ctx.font = '600 26px Inter, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('3. Export in Browser (WebCodecs)', rx, cy + 530);

      ctx.fillStyle = isDone ? C.emerald : C.sky;
      ctx.font = '600 22px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.fillText(isDone ? '100% · MP4 Ready' : `${pct}%`, rx + rw, cy + 530);

      const barY = cy + 566;
      const barH = 22;
      ctx.fillStyle = '#1E2635';
      rrect(ctx, rx, barY, rw, barH, 11);
      ctx.fill();

      if (expP > 0.002) {
        const fillW = Math.max(barH, rw * expP);
        ctx.fillStyle = isDone ? C.emerald : C.blueHi;
        rrect(ctx, rx, barY, fillW, barH, 11);
        ctx.fill();
      }

      ctx.fillStyle = C.muted;
      ctx.font = '400 18px Inter, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(
        isDone ? 'Ready for YouTube Shorts, Reels & TikTok — no external editor needed' : 'Encoding 60 fps H.264 locally via WebCodecs...',
        rx,
        cy + 622
      );
      ctx.restore(); // end outer studio panel fade

      // Left Live Output Video Preview Tile (CARRIED directly into Beat 6 Brand Lockup!)
      // Use crisp brilliant-knight spotlight range (frames 92..138) so preview is razor-sharp throughout Beat 5
      const tileSize = 572;
      const tileX = cx + 52 + drift * 0.25;
      const tileY = cy + 104;
      const etIdx = clamp(Math.floor(92 + (lf / 288) * 44), 0, ASSETS.clips.et.length - 1);

      // Carry tile smoothly toward center during exitP (1764..1792)
      const carriedW = lerp(tileSize, 320, exitP);
      const carriedH = carriedW;
      const carriedX = lerp(tileX, (W - carriedW) * 0.5, exitP);
      const carriedY = lerp(tileY, H * 0.38 - carriedH * 0.5, exitP);

      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
      ctx.shadowBlur = 40;
      ctx.shadowOffsetY = 16;
      drawRoundedImage(ctx, ASSETS.clips.et[etIdx], carriedX, carriedY, carriedW, carriedH, lerp(16, 26, exitP), true);
      rrect(ctx, carriedX, carriedY, carriedW, carriedH, lerp(16, 26, exitP));
      ctx.strokeStyle = isDone ? 'rgba(34, 197, 94, 0.65)' : 'rgba(56, 189, 248, 0.35)';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.restore();

      ctx.restore();
    }
  }

  // =========================================================================
  // BEAT 6 (f 1792 .. 2176): Geometric Fold into Official Chessions Mark & Clean Hold
  // =========================================================================
  function drawBeat6(ctx, f) {
    // Freeze motion cleanly on the closing hold (f >= 2076, 1.67s clean still hold!)
    const eff = Math.min(f, T.stillHoldStart);
    const lf = eff - T.b6Start; // 0..284

    drawStudioGround(ctx, eff * 0.2, 0.50);

    const foldP = easeInOutExpo(invLerp(0, 68, lf));    // 1792 -> 1860
    const wordP = arrive(eff, T.b6Start + 44, 38);      // 1836 -> 1874
    const lineP = arrive(eff, T.b6Start + 82, 36);      // 1874 -> 1910
    const urlP = arrive(eff, T.b6Start + 114, 34);      // 1906 -> 1940

    // Center mark position
    const markSize = lerp(320, 124, foldP);
    const markCx = W * 0.5;
    const markCy = lerp(H * 0.38, H * 0.355, foldP);

    // 1. Outgoing live chess preview tile folding smoothly into the Bastion Rook app tile
    if (foldP < 0.99) {
      const halfFlip = clamp(foldP * 2);
      const scaleX = Math.max(0.02, Math.abs(Math.cos(foldP * Math.PI * 0.5)));
      ctx.save();
      ctx.globalAlpha = 1 - easeInExpo(foldP);
      ctx.translate(markCx, markCy);
      ctx.scale(scaleX, 1);
      drawRoundedImage(
        ctx,
        ASSETS.clips.et[ASSETS.clips.et.length - 1],
        -markSize * 0.5,
        -markSize * 0.5,
        markSize,
        markSize,
        lerp(26, 28, halfFlip),
        true
      );
      ctx.restore();
    }

    // 2. Official Chessions Bastion Rook Mark unfolding at center
    if (foldP > 0.25) {
      const rookP = easeOutExpo(invLerp(0.25, 1.0, foldP));
      const rSize = lerp(104, 128, rookP);

      ctx.save();
      ctx.globalAlpha = clamp(rookP * 1.4);
      ctx.translate(markCx, markCy);
      ctx.shadowColor = 'rgba(37, 99, 235, 0.42)';
      ctx.shadowBlur = 44;
      ctx.shadowOffsetY = 14;
      if (ASSETS.logo) {
        ctx.drawImage(ASSETS.logo, -rSize * 0.5, -rSize * 0.5, rSize, rSize);
      }
      ctx.restore();
    }

    // 3. Official Wordmark: "Chess" (#F8FAFC) + "ions" (#3B82F6) optically centered
    if (wordP > 0.001) {
      const wy = H * 0.505;
      ctx.save();
      ctx.globalAlpha = clamp(wordP * 1.3);
      ctx.beginPath();
      ctx.rect(0, wy - 56, W, 112);
      ctx.clip();

      ctx.font = '700 84px Inter, sans-serif';
      const wChess = ctx.measureText('Chess').width;
      const wIons = ctx.measureText('ions').width;
      const startX = (W - (wChess + wIons)) * 0.5;
      const yOff = (1 - wordP) * 44;

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = C.ink;
      ctx.fillText('Chess', startX, wy + yOff);
      ctx.fillStyle = C.blueHi;
      ctx.fillText('ions', startX + wChess, wy + yOff);
      ctx.restore();
    }

    // 4. Clean single closing line (regular/medium, generous reading window)
    if (lineP > 0.001) {
      drawEditorialLine(ctx, 'Turn your best moves into standout videos', H * 0.612, {
        size: 40,
        weight: 400,
        color: C.inkSoft,
        alpha: lineP,
        yOffset: (1 - lineP) * 26,
      });
    }

    // 5. Direct feature URL
    if (urlP > 0.001) {
      const uy = H * 0.692;
      ctx.save();
      ctx.globalAlpha = clamp(urlP);
      ctx.beginPath();
      ctx.rect(0, uy - 34, W, 68);
      ctx.clip();
      ctx.font = '500 28px "JetBrains Mono", monospace';
      ctx.fillStyle = C.sky;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('chessions.online/template', W * 0.5, uy + (1 - urlP) * 22);
      ctx.restore();
    }
  }

  // ---------------- Master Draw Router ----------------
  function drawFrame(ctx, f, n) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    if (n < T.b2Start) {
      drawBeat1(ctx, f);
    } else if (n < T.b3Start) {
      drawBeat2(ctx, f);
    } else if (n < T.b4Start) {
      drawBeat3(ctx, f);
    } else if (n < T.b5Start) {
      drawBeat4(ctx, f);
    } else if (n < T.b6Start) {
      drawBeat5(ctx, f);
    } else {
      drawBeat6(ctx, f);
    }
    ctx.restore();
  }

  // ---------------- Cinetic Render Hook & Local Preview Player ----------------
  const canvas = document.getElementById('screen');
  const ctx = canvas.getContext('2d', { alpha: false });
  const isRender = new URLSearchParams(location.search).get('cinetic') === 'render';

  const readyPromise = Promise.all([
    document.fonts ? Promise.all([
      document.fonts.load('400 40px Inter'),
      document.fonts.load('500 66px Inter'),
      document.fonts.load('600 26px Inter'),
      document.fonts.load('700 84px Inter'),
      document.fonts.load('400 22px "JetBrains Mono"'),
      document.fonts.load('500 22px "JetBrains Mono"'),
      document.fonts.load('600 22px "JetBrains Mono"'),
      document.fonts.ready,
    ]) : Promise.resolve(),
    loadAllAssets(),
  ]);

  if (isRender) {
    document.body.classList.add('render-mode');
    window.cinetic = {
      canvas,
      fps: FPS,
      frames: TOTAL_FRAMES,
      cuts: [T.b4Start, T.switch3d, T.switchTrail],
      ready: readyPromise,
      draw(f, n) {
        drawFrame(ctx, f, n);
      },
    };
  } else {
    const playBtn = document.getElementById('playBtn');
    const scrub = document.getElementById('scrub');
    const timeLbl = document.getElementById('timeLbl');
    let cur = 0;
    let playing = false;
    let lastTs = 0;

    function updateUI() {
      scrub.value = String(Math.floor(cur));
      const sec = cur / FPS;
      const mm = String(Math.floor(sec / 60)).padStart(2, '0');
      const ss = (sec % 60).toFixed(2).padStart(5, '0');
      timeLbl.textContent = `${mm}:${ss} / f ${Math.floor(cur)}`;
    }

    function renderNow() {
      drawFrame(ctx, cur, Math.floor(cur));
      updateUI();
    }

    function tick(ts) {
      if (!playing) return;
      if (!lastTs) lastTs = ts;
      const dt = (ts - lastTs) / 1000;
      lastTs = ts;
      cur += dt * FPS;
      if (cur >= TOTAL_FRAMES) {
        cur = 0;
      }
      renderNow();
      requestAnimationFrame(tick);
    }

    readyPromise.then(() => {
      renderNow();
      playBtn.addEventListener('click', () => {
        playing = !playing;
        playBtn.textContent = playing ? 'Pause' : 'Play';
        if (playing) {
          lastTs = 0;
          requestAnimationFrame(tick);
        }
      });
      scrub.addEventListener('input', () => {
        cur = parseInt(scrub.value, 10) || 0;
        renderNow();
      });
    });
  }
})();
