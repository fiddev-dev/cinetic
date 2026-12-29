(() => {
  'use strict';

  const W = 1920;
  const H = 1080;
  const FPS = 60;
  const TOTAL_FRAMES = 1800; // 30.00s @ 60 fps

  // Official Chessions Palette
  const C = {
    lightBg: '#F8FAFC',
    lightInk: '#0F172A',
    lightMuted: '#475569',
    darkBg: '#0D1117',
    surface: '#161B22',
    surfaceHi: '#1F2630',
    border: 'rgba(241, 245, 249, 0.10)',
    borderHi: 'rgba(241, 245, 249, 0.18)',
    ink: '#F1F5F9',
    muted: '#8B949E',
    blue: '#2563EB',
    blueHi: '#60A5FA',
    blueGlow: 'rgba(37, 99, 235, 0.28)',
    emerald: '#22C55E',
    woodLight: '#E8CFAF',
    woodDark: '#8C5B3C',
    woodFrame: '#4A2F1F',
    digLight: '#E2E8F0',
    digDark: '#4B6B94',
  };

  // Verified legal Italian/Fried-Liver tactical position (White plays 1. Bxf7+ +3.4)
  const FEN_RANKS = [
    'r1bq1rk1',
    'ppp2ppp',
    '2np4',
    '2b1p1N1',
    '2B1P3',
    '3P4',
    'PPP2PPP',
    'R1BQ1RK1',
  ];
  const FEN_SUFFIX = ' w - - 0 8';
  const FULL_FEN = FEN_RANKS.join('/') + FEN_SUFFIX;

  function parseFen(ranks) {
    const pieces = [];
    for (let r = 0; r < 8; r++) {
      let c = 0;
      for (const ch of ranks[r]) {
        if (ch >= '1' && ch <= '8') {
          c += parseInt(ch, 10);
        } else {
          const isWhite = ch === ch.toUpperCase();
          pieces.push({
            type: ch.toUpperCase(),
            color: isWhite ? 'w' : 'b',
            code: (isWhite ? 'w' : 'b') + ch.toUpperCase(),
            file: c,     // 0..7 (a..h)
            rank: r,     // 0..7 (8..1 top to bottom)
          });
          c++;
        }
      }
    }
    return pieces;
  }

  const PIECES = parseFen(FEN_RANKS);

  // Secondary position for 2D screenshot & book diagram cards (Queen's Gambit)
  const SAMPLE_2D_PIECES = parseFen([
    'rnbqk2r', 'ppp1bppp', '4pn2', '3p4', '2PP4', '2N2N2', 'PP2PPPP', 'R1BQKB1R',
  ]);
  const SAMPLE_BOOK_PIECES = parseFen([
    '6k1', '5ppp', '4p3', '3pP3', '2qP4', '2P3P1', '4Q1KP', '8',
  ]);

  // ---------------- Math & Easing (Cinetic exponential curves) ----------------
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

  // Exact projective 2D homography mapping unit square [0,1]^2 -> quad [TL, TR, BR, BL]
  function buildHomography(quad) {
    const [p0, p1, p2, p3] = quad; // TL(0,0), TR(1,0), BR(1,1), BL(0,1)
    const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, dx3 = p0.x - p1.x + p2.x - p3.x;
    const dy1 = p1.y - p2.y, dy2 = p3.y - p2.y, dy3 = p0.y - p1.y + p2.y - p3.y;
    const det = dx1 * dy2 - dx2 * dy1 || 1e-9;
    const g = (dx3 * dy2 - dx2 * dy3) / det;
    const h = (dx1 * dy3 - dx3 * dy1) / det;
    const a = p1.x - p0.x + g * p1.x;
    const b = p3.x - p0.x + h * p3.x;
    const c = p0.x;
    const d = p1.y - p0.y + g * p1.y;
    const e = p3.y - p0.y + h * p3.y;
    const f = p0.y;
    return function project(u, v) {
      const denom = g * u + h * v + 1;
      return {
        x: (a * u + b * v + c) / denom,
        y: (d * u + e * v + f) / denom,
        scale: 1 / denom,
      };
    };
  }

  // ---------------- Drawing Helpers ----------------
  function roundRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function fillRoundRect(ctx, x, y, w, h, r, fill, stroke, strokeW = 1) {
    roundRectPath(ctx, x, y, w, h, r);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = strokeW;
      ctx.stroke();
    }
  }

  function lerpColor(hexA, hexB, t) {
    t = clamp(t);
    const a = parseInt(hexA.slice(1), 16);
    const b = parseInt(hexB.slice(1), 16);
    const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
    const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
    const r = Math.round(lerp(ar, br, t));
    const g = Math.round(lerp(ag, bg, t));
    const bl = Math.round(lerp(ab, bb, t));
    return `rgb(${r},${g},${bl})`;
  }

  // ---------------- Staunton Vector Chess Pieces ----------------
  // Crisp tournament silhouettes centered around (0, 0), normalized to unit size s
  function drawPieceSilhouette(ctx, type, s) {
    ctx.beginPath();
    switch (type) {
      case 'P': {
        // Pawn: crisp head + tapered collar + flared base
        ctx.arc(0, -0.25 * s, 0.145 * s, 0, Math.PI * 2);
        ctx.moveTo(-0.11 * s, -0.10 * s);
        ctx.quadraticCurveTo(-0.08 * s, 0.06 * s, -0.22 * s, 0.28 * s);
        ctx.lineTo(-0.27 * s, 0.36 * s);
        ctx.lineTo(0.27 * s, 0.36 * s);
        ctx.lineTo(0.22 * s, 0.28 * s);
        ctx.quadraticCurveTo(0.08 * s, 0.06 * s, 0.11 * s, -0.10 * s);
        ctx.closePath();
        break;
      }
      case 'R': {
        // Architectural Rook with clean battlements
        ctx.moveTo(-0.24 * s, -0.34 * s);
        ctx.lineTo(-0.12 * s, -0.34 * s);
        ctx.lineTo(-0.12 * s, -0.24 * s);
        ctx.lineTo(-0.05 * s, -0.24 * s);
        ctx.lineTo(-0.05 * s, -0.34 * s);
        ctx.lineTo(0.05 * s, -0.34 * s);
        ctx.lineTo(0.05 * s, -0.24 * s);
        ctx.lineTo(0.12 * s, -0.24 * s);
        ctx.lineTo(0.12 * s, -0.34 * s);
        ctx.lineTo(0.24 * s, -0.34 * s);
        ctx.lineTo(0.24 * s, -0.16 * s);
        ctx.lineTo(0.17 * s, -0.10 * s);
        ctx.lineTo(0.20 * s, 0.24 * s);
        ctx.lineTo(0.29 * s, 0.32 * s);
        ctx.lineTo(0.29 * s, 0.38 * s);
        ctx.lineTo(-0.29 * s, 0.38 * s);
        ctx.lineTo(-0.29 * s, 0.32 * s);
        ctx.lineTo(-0.20 * s, 0.24 * s);
        ctx.lineTo(-0.17 * s, -0.10 * s);
        ctx.lineTo(-0.24 * s, -0.16 * s);
        ctx.closePath();
        break;
      }
      case 'N': {
        // Sculpted Knight silhouette
        ctx.moveTo(-0.27 * s, 0.38 * s);
        ctx.lineTo(0.27 * s, 0.38 * s);
        ctx.lineTo(0.24 * s, 0.26 * s);
        ctx.quadraticCurveTo(0.27 * s, -0.08 * s, 0.14 * s, -0.26 * s);
        ctx.lineTo(0.07 * s, -0.37 * s);
        ctx.lineTo(-0.02 * s, -0.28 * s);
        ctx.quadraticCurveTo(-0.18 * s, -0.24 * s, -0.29 * s, -0.07 * s);
        ctx.quadraticCurveTo(-0.30 * s, 0.02 * s, -0.21 * s, 0.04 * s);
        ctx.lineTo(-0.07 * s, -0.03 * s);
        ctx.quadraticCurveTo(-0.12 * s, 0.14 * s, -0.24 * s, 0.26 * s);
        ctx.closePath();
        break;
      }
      case 'B': {
        // Bishop mitre + finial + flared base
        ctx.arc(0, -0.34 * s, 0.055 * s, 0, Math.PI * 2);
        ctx.moveTo(0, -0.28 * s);
        ctx.bezierCurveTo(0.19 * s, -0.18 * s, 0.21 * s, 0.04 * s, 0.11 * s, 0.16 * s);
        ctx.lineTo(0.24 * s, 0.28 * s);
        ctx.lineTo(0.29 * s, 0.38 * s);
        ctx.lineTo(-0.29 * s, 0.38 * s);
        ctx.lineTo(-0.24 * s, 0.28 * s);
        ctx.lineTo(-0.11 * s, 0.16 * s);
        ctx.bezierCurveTo(-0.21 * s, 0.04 * s, -0.19 * s, -0.18 * s, 0, -0.28 * s);
        ctx.closePath();
        break;
      }
      case 'Q': {
        // Queen 5-point crown + body
        ctx.moveTo(-0.27 * s, 0.38 * s);
        ctx.lineTo(0.27 * s, 0.38 * s);
        ctx.lineTo(0.23 * s, 0.22 * s);
        ctx.lineTo(0.32 * s, -0.20 * s);
        ctx.lineTo(0.16 * s, -0.02 * s);
        ctx.lineTo(0.14 * s, -0.28 * s);
        ctx.lineTo(0.04 * s, -0.04 * s);
        ctx.lineTo(0, -0.33 * s);
        ctx.lineTo(-0.04 * s, -0.04 * s);
        ctx.lineTo(-0.14 * s, -0.28 * s);
        ctx.lineTo(-0.16 * s, -0.02 * s);
        ctx.lineTo(-0.32 * s, -0.20 * s);
        ctx.lineTo(-0.23 * s, 0.22 * s);
        ctx.closePath();
        break;
      }
      case 'K': {
        // King cross + noble shoulders + base
        ctx.rect(-0.035 * s, -0.42 * s, 0.07 * s, 0.17 * s);
        ctx.rect(-0.11 * s, -0.37 * s, 0.22 * s, 0.065 * s);
        ctx.moveTo(-0.27 * s, 0.38 * s);
        ctx.lineTo(0.27 * s, 0.38 * s);
        ctx.lineTo(0.23 * s, 0.22 * s);
        ctx.bezierCurveTo(0.34 * s, 0.02 * s, 0.28 * s, -0.23 * s, 0.06 * s, -0.20 * s);
        ctx.lineTo(0, -0.14 * s);
        ctx.lineTo(-0.06 * s, -0.20 * s);
        ctx.bezierCurveTo(-0.28 * s, -0.23 * s, -0.34 * s, 0.02 * s, -0.23 * s, 0.22 * s);
        ctx.closePath();
        break;
      }
    }
  }

  function drawPiece(ctx, piece, x, y, size, mode = 'digital', woodBlend = 0) {
    // woodBlend: 0 = pure digital, 1 = pure 3D physical wooden piece
    ctx.save();
    ctx.translate(x, y);

    const isW = piece.color === 'w';
    if (woodBlend > 0.01) {
      // 3D physical cast shadow toward lower-right (studio key light top-left)
      ctx.save();
      ctx.globalAlpha *= 0.36 * woodBlend;
      ctx.translate(size * 0.18, size * 0.24);
      ctx.scale(1.12, 0.45);
      ctx.fillStyle = '#120A06';
      ctx.beginPath();
      ctx.ellipse(0, 0, size * 0.34, size * 0.34, 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Physical piece rises vertically from the tilted square center
      ctx.translate(0, -size * 0.16 * woodBlend);
    }

    // Subtle elevation shadow for digital piece
    ctx.save();
    ctx.translate(0, size * 0.04);
    ctx.fillStyle = isW ? 'rgba(15,23,42,0.22)' : 'rgba(0,0,0,0.34)';
    drawPieceSilhouette(ctx, piece.type, size);
    ctx.fill();
    ctx.restore();

    // Main fill gradient (blends warm maple/rosewood with crisp digital white/obsidian)
    const g = ctx.createLinearGradient(-size * 0.32, -size * 0.35, size * 0.34, size * 0.38);
    if (isW) {
      g.addColorStop(0, lerpColor('#FFFFFF', '#FFF6E8', woodBlend));
      g.addColorStop(0.65, lerpColor('#F1F5F9', '#E5CBA5', woodBlend));
      g.addColorStop(1, lerpColor('#CBD5E1', '#B89568', woodBlend));
    } else {
      g.addColorStop(0, lerpColor('#334155', '#5C4334', woodBlend));
      g.addColorStop(0.55, lerpColor('#1E293B', '#332219', woodBlend));
      g.addColorStop(1, lerpColor('#0F172A', '#1B110C', woodBlend));
    }
    ctx.fillStyle = g;
    drawPieceSilhouette(ctx, piece.type, size);
    ctx.fill();

    // Crisp rim stroke
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1.2, size * 0.036);
    ctx.strokeStyle = isW
      ? lerpColor('#1E293B', '#593D26', woodBlend)
      : lerpColor('#94A3B8', '#140C08', woodBlend);
    ctx.stroke();

    // Detail accents for clarity (eye on Knight, collar line on Base, cross/crown gleam)
    ctx.strokeStyle = isW ? 'rgba(15,23,42,0.42)' : 'rgba(241,245,249,0.38)';
    ctx.lineWidth = Math.max(1, size * 0.028);
    ctx.beginPath();
    ctx.moveTo(-0.22 * size, 0.30 * size);
    ctx.lineTo(0.22 * size, 0.30 * size);
    ctx.stroke();

    if (piece.type === 'B') {
      ctx.beginPath();
      ctx.moveTo(-0.07 * size, -0.10 * size);
      ctx.lineTo(0.08 * size, -0.20 * size);
      ctx.stroke();
    } else if (piece.type === 'N') {
      ctx.fillStyle = isW ? '#1E293B' : '#E2E8F0';
      ctx.beginPath();
      ctx.arc(-0.09 * size, -0.14 * size, size * 0.032, 0, Math.PI * 2);
      ctx.fill();
    } else if (piece.type === 'Q') {
      ctx.fillStyle = isW ? '#FFFFFF' : '#CBD5E1';
      for (const [cx, cy] of [[-0.32, -0.22], [-0.14, -0.30], [0, -0.35], [0.14, -0.30], [0.32, -0.22]]) {
        ctx.beginPath();
        ctx.arc(cx * size, cy * size, size * 0.033, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  // ---------------- Projective Board Renderer (3D Wood <-> 2D Digital Morph!) ----------------
  // quad = [TL(a8), TR(h8), BR(h1), BL(a1)]
  function drawProjectedBoard(ctx, quad, opts = {}) {
    const {
      pieces = PIECES,
      woodBlend = 1.0,           // 1 = warm 3D wood photo, 0 = crisp digital Chessions board
      showFrame = true,
      showCoords = false,
      gridAlpha = 0,
      cornerCount = 0,           // 0..4 (a1, a8, h8, h1)
      cornerPulse = 0,
      scanV = -1,                // 0..1 vertical sweep top->bottom
      scanActive = false,
      highlightRank = -1,        // 0..7 (8..1)
      highlightSquares = [],     // [{file, rank, color}]
      showDetectedTags = false,
      pieceAlpha = 1,
    } = opts;

    const proj = buildHomography(quad);

    // 1. Optional wooden bezel / physical board frame around the 8x8 playing surface
    if (showFrame && woodBlend > 0.02) {
      const m = 0.075 * woodBlend;
      const outer = [
        proj(-m, -m),
        proj(1 + m, -m),
        proj(1 + m, 1 + m),
        proj(-m, 1 + m),
      ];
      // Table drop shadow beneath physical wooden board
      ctx.save();
      ctx.globalAlpha *= woodBlend;
      ctx.beginPath();
      ctx.moveTo(outer[0].x + 12, outer[0].y + 24);
      ctx.lineTo(outer[1].x + 12, outer[1].y + 24);
      ctx.lineTo(outer[2].x + 18, outer[2].y + 38);
      ctx.lineTo(outer[3].x + 18, outer[3].y + 38);
      ctx.closePath();
      ctx.fillStyle = 'rgba(8, 10, 14, 0.42)';
      ctx.filter = 'blur(18px)';
      ctx.fill();
      ctx.filter = 'none';

      // Extruded wood thickness along front edge (BL -> BR)
      const thick = 18 * woodBlend;
      ctx.beginPath();
      ctx.moveTo(outer[3].x, outer[3].y);
      ctx.lineTo(outer[2].x, outer[2].y);
      ctx.lineTo(outer[2].x, outer[2].y + thick);
      ctx.lineTo(outer[3].x, outer[3].y + thick);
      ctx.closePath();
      ctx.fillStyle = '#2B1A10';
      ctx.fill();

      // Right edge thickness
      ctx.beginPath();
      ctx.moveTo(outer[1].x, outer[1].y);
      ctx.lineTo(outer[2].x, outer[2].y);
      ctx.lineTo(outer[2].x, outer[2].y + thick);
      ctx.lineTo(outer[1].x, outer[1].y + thick * 0.72);
      ctx.closePath();
      ctx.fillStyle = '#382215';
      ctx.fill();

      // Top walnut bezel face
      ctx.beginPath();
      ctx.moveTo(outer[0].x, outer[0].y);
      ctx.lineTo(outer[1].x, outer[1].y);
      ctx.lineTo(outer[2].x, outer[2].y);
      ctx.lineTo(outer[3].x, outer[3].y);
      ctx.closePath();
      const fg = ctx.createLinearGradient(outer[0].x, outer[0].y, outer[2].x, outer[2].y);
      fg.addColorStop(0, '#62402A');
      fg.addColorStop(0.5, '#4A2F1F');
      fg.addColorStop(1, '#321E13');
      ctx.fillStyle = fg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 224, 185, 0.16)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }

    // 2. Draw all 64 squares using exact homography projection
    const sqLight = lerpColor(C.digLight, C.woodLight, woodBlend);
    const sqDark = lerpColor(C.digDark, C.woodDark, woodBlend);

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const u0 = c / 8, u1 = (c + 1) / 8;
        const v0 = r / 8, v1 = (r + 1) / 8;
        const a = proj(u0, v0), b = proj(u1, v0), d = proj(u1, v1), e = proj(u0, v1);
        const isLight = (r + c) % 2 === 0;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(d.x, d.y);
        ctx.lineTo(e.x, e.y);
        ctx.closePath();
        ctx.fillStyle = isLight ? sqLight : sqDark;
        ctx.fill();

        // Subtle deterministic wood grain variation when woodBlend > 0
        if (woodBlend > 0.05) {
          const grain = ((r * 7 + c * 13) % 5 - 2) * 0.015 * woodBlend;
          if (grain !== 0) {
            ctx.fillStyle = grain > 0 ? `rgba(255,244,225,${grain})` : `rgba(24,12,4,${-grain})`;
            ctx.fill();
          }
        }

        // Rank highlight during FEN sync
        if (highlightRank === r) {
          ctx.fillStyle = 'rgba(37, 99, 235, 0.28)';
          ctx.fill();
        }
      }
    }

    // Custom square highlights (e.g., c4 and f7 during Stockfish arrow)
    for (const hs of highlightSquares) {
      const a = proj(hs.file / 8, hs.rank / 8);
      const b = proj((hs.file + 1) / 8, hs.rank / 8);
      const d = proj((hs.file + 1) / 8, (hs.rank + 1) / 8);
      const e = proj(hs.file / 8, (hs.rank + 1) / 8);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(d.x, d.y); ctx.lineTo(e.x, e.y);
      ctx.closePath();
      ctx.fillStyle = hs.color;
      ctx.fill();
    }

    // Studio directional light sheen across wooden board
    if (woodBlend > 0.05) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(quad[0].x, quad[0].y);
      ctx.lineTo(quad[1].x, quad[1].y);
      ctx.lineTo(quad[2].x, quad[2].y);
      ctx.lineTo(quad[3].x, quad[3].y);
      ctx.closePath();
      const lg = ctx.createLinearGradient(quad[0].x, quad[0].y, quad[2].x, quad[2].y);
      lg.addColorStop(0, `rgba(255, 245, 224, ${0.15 * woodBlend})`);
      lg.addColorStop(0.5, 'rgba(255, 245, 224, 0)');
      lg.addColorStop(1, `rgba(10, 6, 4, ${0.22 * woodBlend})`);
      ctx.fillStyle = lg;
      ctx.fill();
      ctx.restore();
    }

    // Digital coordinates inside edge squares
    if (showCoords && woodBlend < 0.5) {
      const ca = 1 - woodBlend * 2;
      ctx.save();
      ctx.globalAlpha *= ca;
      const sqW = Math.hypot(quad[1].x - quad[0].x, quad[1].y - quad[0].y) / 8;
      const fSize = Math.max(10, Math.round(sqW * 0.19));
      ctx.font = `600 ${fSize}px 'Inter', sans-serif`;
      const files = 'abcdefgh';
      for (let i = 0; i < 8; i++) {
        // Rank numbers on a-file (tight top-left corner of square)
        const pRank = proj(0.008, i / 8 + 0.012);
        ctx.fillStyle = (i % 2 === 0) ? C.digDark : C.digLight;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(String(8 - i), pRank.x, pRank.y);
        // File letters on rank 1 (tight bottom-right corner of square)
        const pFile = proj((i + 1) / 8 - 0.010, 0.992);
        ctx.fillStyle = ((7 + i) % 2 === 0) ? C.digDark : C.digLight;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'bottom';
        ctx.fillText(files[i], pFile.x, pFile.y);
      }
      ctx.restore();
    }

    // 3. Projected 8x8 Computer-Vision Grid Overlay
    if (gridAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha *= gridAlpha;
      ctx.strokeStyle = 'rgba(96, 165, 250, 0.72)';
      ctx.lineWidth = 1.6;
      for (let i = 0; i <= 8; i++) {
        const t = i / 8;
        const a = proj(t, 0), b = proj(t, 1);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        const c = proj(0, t), d = proj(1, t);
        ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.stroke();
      }
      // Crisp outer quad border
      ctx.strokeStyle = C.blueHi;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(quad[0].x, quad[0].y);
      ctx.lineTo(quad[1].x, quad[1].y);
      ctx.lineTo(quad[2].x, quad[2].y);
      ctx.lineTo(quad[3].x, quad[3].y);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    // 4. Draw Chess Pieces back-to-front (rank 0 -> 7) for proper 3D occlusion!
    if (pieceAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha *= pieceAlpha;
      const sorted = [...pieces].sort((a, b) => a.rank - b.rank || a.file - b.file);
      for (const p of sorted) {
        const u = (p.file + 0.5) / 8;
        const v = (p.rank + 0.5) / 8;
        const center = proj(u, v);
        const rightEdge = proj((p.file + 1) / 8, v);
        const leftEdge = proj(p.file / 8, v);
        const sqPx = Math.hypot(rightEdge.x - leftEdge.x, rightEdge.y - leftEdge.y);
        const pieceScale = lerp(0.79, 0.86, woodBlend);
        const yOff = lerp(-sqPx * 0.02, 0, woodBlend);
        drawPiece(ctx, p, center.x, center.y + yOff, sqPx * pieceScale, woodBlend > 0.5 ? 'wood' : 'digital', woodBlend);

        // Neural scan piece detection bounding reticle + crisp code badge
        if (showDetectedTags && scanV >= 0) {
          const dist = scanV - v;
          if (dist >= -0.02) {
            const fresh = clamp(1 - dist / 0.26);
            const settled = 0.24;
            const alpha = Math.max(settled, fresh * 0.98);
            const boxR = sqPx * 0.44;
            ctx.save();
            ctx.globalAlpha *= alpha;
            ctx.strokeStyle = fresh > 0.35 ? '#93C5FD' : '#3B82F6';
            ctx.lineWidth = fresh > 0.35 ? 2.4 : 1.4;
            // Corner brackets around detected piece
            const bx = center.x - boxR, by = center.y - boxR - sqPx * 0.14 * woodBlend;
            const bw = boxR * 2, bh = boxR * 2;
            const arm = Math.max(7, bw * 0.24);
            ctx.beginPath();
            ctx.moveTo(bx, by + arm); ctx.lineTo(bx, by); ctx.lineTo(bx + arm, by);
            ctx.moveTo(bx + bw - arm, by); ctx.lineTo(bx + bw, by); ctx.lineTo(bx + bw, by + arm);
            ctx.moveTo(bx + bw, by + bh - arm); ctx.lineTo(bx + bw, by + bh); ctx.lineTo(bx + bw - arm, by + bh);
            ctx.moveTo(bx + arm, by + bh); ctx.lineTo(bx, by + bh); ctx.lineTo(bx, by + bh - arm);
            ctx.stroke();

            // Piece label pill when freshly detected
            if (fresh > 0.08) {
              const tagW = 38, tagH = 20;
              fillRoundRect(ctx, bx, by - tagH - 4, tagW, tagH, 5, '#2563EB', 'rgba(255,255,255,0.28)', 1);
              ctx.fillStyle = '#FFFFFF';
              ctx.font = `600 12px 'JetBrains Mono', monospace`;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(p.code, bx + tagW / 2, by - tagH / 2 - 3.5);
            }
            ctx.restore();
          }
        }
      }
      ctx.restore();
    }

    // 5. Sweeping Lusquare Neural Scan Beam (follows exact perspective row!)
    if (scanActive && scanV >= 0 && scanV <= 1.05) {
      const sv = clamp(scanV, 0, 1);
      const pL = proj(0, sv), pR = proj(1, sv);
      const prevV = clamp(sv - 0.12, 0, 1);
      const pL0 = proj(0, prevV), pR0 = proj(1, prevV);

      ctx.save();
      // Trailing translucent blue veil behind scan line
      ctx.beginPath();
      ctx.moveTo(pL0.x, pL0.y);
      ctx.lineTo(pR0.x, pR0.y);
      ctx.lineTo(pR.x, pR.y);
      ctx.lineTo(pL.x, pL.y);
      ctx.closePath();
      const sg = ctx.createLinearGradient(pL0.x, pL0.y, pL.x, pL.y);
      sg.addColorStop(0, 'rgba(37, 99, 235, 0)');
      sg.addColorStop(1, 'rgba(37, 99, 235, 0.34)');
      ctx.fillStyle = sg;
      ctx.fill();

      // Glowing crisp beam core
      ctx.shadowColor = '#3B82F6';
      ctx.shadowBlur = 18;
      ctx.strokeStyle = '#93C5FD';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(pL.x, pL.y);
      ctx.lineTo(pR.x, pR.y);
      ctx.stroke();
      ctx.restore();
    }

    // 6. 4-Corner Perspective Lock Anchors: a1 (BL) -> a8 (TL) -> h8 (TR) -> h1 (BR)
    if (cornerCount > 0) {
      const order = [
        { pt: quad[3], label: 'a1', ox: -32, oy: 24 },
        { pt: quad[0], label: 'a8', ox: -32, oy: -24 },
        { pt: quad[1], label: 'h8', ox: 32, oy: -24 },
        { pt: quad[2], label: 'h1', ox: 32, oy: 24 },
      ];
      const count = Math.min(4, Math.floor(cornerCount));
      // Connecting perimeter segments as corners lock in
      if (count >= 2) {
        ctx.save();
        ctx.strokeStyle = C.blueHi;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(order[0].pt.x, order[0].pt.y);
        for (let i = 1; i < count; i++) ctx.lineTo(order[i].pt.x, order[i].pt.y);
        if (count === 4) ctx.closePath();
        ctx.stroke();
        ctx.restore();
      }
      for (let i = 0; i < count; i++) {
        const item = order[i];
        const age = clamp(cornerCount - i);
        const pop = easeOutExpo(age);
        const r = lerp(28, 12, pop);
        ctx.save();
        // Expanding soft ring on lock
        if (age < 0.95) {
          ctx.strokeStyle = `rgba(96, 165, 250, ${(1 - age) * 0.85})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(item.pt.x, item.pt.y, 14 + age * 28, 0, Math.PI * 2);
          ctx.stroke();
        }
        // Solid anchor reticle
        ctx.fillStyle = '#0D1117';
        ctx.strokeStyle = '#60A5FA';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(item.pt.x, item.pt.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(item.pt.x, item.pt.y, 4.2, 0, Math.PI * 2);
        ctx.fill();

        // Crisp coordinate pill (a1, a8, h8, h1)
        const tx = item.pt.x + item.ox;
        const ty = item.pt.y + item.oy;
        fillRoundRect(ctx, tx - 22, ty - 14, 44, 28, 7, C.blue, 'rgba(255,255,255,0.22)', 1);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `600 15px 'JetBrains Mono', monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(item.label, tx, ty + 0.5);
        ctx.restore();
      }
    }
  }

  // ---------------- Crafted UI Components ----------------
  function drawLogoMark(ctx, img, x, y, size) {
    if (img && img.complete && img.naturalWidth > 0) {
      ctx.drawImage(img, x, y, size, size);
    } else {
      fillRoundRect(ctx, x, y, size, size, size * 0.22, C.surface, C.border, 1.5);
      fillRoundRect(ctx, x + size * 0.28, y + size * 0.22, size * 0.44, size * 0.56, 6, C.blue);
    }
  }

  function drawChessionsWordmark(ctx, x, y, fontSize, darkMode = true, align = 'left') {
    ctx.save();
    ctx.font = `700 ${fontSize}px 'Inter', sans-serif`;
    ctx.textBaseline = 'middle';
    const w1 = ctx.measureText('Chess').width;
    const w2 = ctx.measureText('ions').width;
    let sx = x;
    if (align === 'center') sx = x - (w1 + w2) / 2;
    else if (align === 'right') sx = x - (w1 + w2);
    ctx.textAlign = 'left';
    ctx.fillStyle = darkMode ? C.ink : C.lightInk;
    ctx.fillText('Chess', sx, y);
    ctx.fillStyle = C.blue;
    ctx.fillText('ions', sx + w1, y);
    ctx.restore();
    return w1 + w2;
  }

  function drawAppHeader(ctx, logoImg, activeTab = 'Image to FEN') {
    // Top bar inside Chessions app window
    ctx.fillStyle = '#11161E';
    ctx.fillRect(0, 0, W, 76);
    ctx.fillStyle = C.border;
    ctx.fillRect(0, 75, W, 1);

    // Logo + Wordmark
    drawLogoMark(ctx, logoImg, 54, 18, 40);
    drawChessionsWordmark(ctx, 108, 39, 25, true, 'left');

    // Clean top navigation
    const tabs = ['Analysis', 'Import Game', 'Image to FEN', 'Puzzles'];
    ctx.font = `500 16px 'Inter', sans-serif`;
    ctx.textBaseline = 'middle';
    let tx = 310;
    for (const tab of tabs) {
      const tw = ctx.measureText(tab).width;
      const isAct = tab === activeTab;
      if (isAct) {
        fillRoundRect(ctx, tx - 14, 20, tw + 28, 36, 9, 'rgba(37, 99, 235, 0.16)', 'rgba(37, 99, 235, 0.45)', 1);
      }
      ctx.fillStyle = isAct ? '#93C5FD' : '#8B949E';
      ctx.textAlign = 'left';
      ctx.fillText(tab, tx, 38.5);
      tx += tw + 46;
    }

    // Right badge: Powered by Lusquare 1.0
    const badgeW = 224, badgeH = 34;
    const bx = W - 54 - badgeW;
    fillRoundRect(ctx, bx, 21, badgeW, badgeH, 17, 'rgba(37, 99, 235, 0.12)', 'rgba(96, 165, 250, 0.30)', 1);
    ctx.fillStyle = C.blueHi;
    ctx.beginPath();
    ctx.arc(bx + 18, 38, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `500 14px 'Inter', sans-serif`;
    ctx.fillStyle = '#DBEAFE';
    ctx.textAlign = 'left';
    ctx.fillText('Powered by Lusquare 1.0', bx + 32, 38.5);
  }

  function drawCursor(ctx, x, y, press = 0) {
    ctx.save();
    ctx.translate(x, y);
    const sc = 1 - 0.14 * press;
    ctx.scale(sc, sc);
    if (press > 0.05) {
      ctx.strokeStyle = `rgba(96, 165, 250, ${(1 - press) * 0.9})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 12 + press * 24, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 29);
    ctx.lineTo(8, 22.5);
    ctx.lineTo(13.5, 33);
    ctx.lineTo(17.5, 31);
    ctx.lineTo(12, 20.5);
    ctx.lineTo(22, 20.5);
    ctx.closePath();
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#0D1117';
    ctx.stroke();
    ctx.restore();
  }

  function drawSubtleGridBg(ctx, f, dark = true) {
    ctx.fillStyle = dark ? C.darkBg : C.lightBg;
    ctx.fillRect(0, 0, W, H);
    const step = 64;
    const driftX = (f * 0.22) % step;
    const driftY = (f * 0.14) % step;
    ctx.save();
    ctx.fillStyle = dark ? 'rgba(148, 163, 184, 0.06)' : 'rgba(15, 23, 42, 0.055)';
    for (let x = -step + driftX; x < W + step; x += step) {
      for (let y = -step + driftY; y < H + step; y += step) {
        ctx.fillRect(x, y, 2, 2);
      }
    }
    ctx.restore();
  }

  // Helper to construct a tilted 3D tabletop wooden board quad centered at (cx, cy) with size s
  function make3DQuad(cx, cy, s, tilt = 1.0) {
    // tilt=1 -> realistic 3/4 tilted camera angle; tilt=0 -> flat square
    const half = s / 2;
    const topW = lerp(half, half * 0.78, tilt);
    const botW = lerp(half, half * 1.12, tilt);
    const topY = lerp(-half, -half * 0.72, tilt);
    const botY = lerp(half, half * 0.84, tilt);
    const skewTop = lerp(0, -s * 0.045, tilt);
    const skewBot = lerp(0, s * 0.035, tilt);
    return [
      { x: cx - topW + skewTop, y: cy + topY }, // TL (a8)
      { x: cx + topW + skewTop, y: cy + topY + 14 * tilt }, // TR (h8)
      { x: cx + botW + skewBot, y: cy + botY }, // BR (h1)
      { x: cx - botW + skewBot, y: cy + botY - 12 * tilt }, // BL (a1)
    ];
  }

  function lerpQuad(qA, qB, t) {
    return qA.map((p, i) => ({ x: lerp(p.x, qB[i].x, t), y: lerp(p.y, qB[i].y, t) }));
  }

  // Draw a small self-contained photo card (warm studio tabletop + 3D board)
  function draw3DPhotoCard(ctx, x, y, w, h, f, extraOpts = {}) {
    ctx.save();
    roundRectPath(ctx, x, y, w, h, extraOpts.radius ?? 20);
    ctx.clip();

    // Warm desk surface gradient
    const bg = ctx.createRadialGradient(x + w * 0.34, y + h * 0.25, 20, x + w * 0.5, y + h * 0.55, w * 0.85);
    bg.addColorStop(0, '#362B24');
    bg.addColorStop(0.55, '#211B17');
    bg.addColorStop(1, '#120F0D');
    ctx.fillStyle = bg;
    ctx.fillRect(x, y, w, h);

    // Subtle tabletop wood planks
    ctx.strokeStyle = 'rgba(255, 232, 205, 0.04)';
    ctx.lineWidth = 1.5;
    for (let py = y + 40; py < y + h; py += 58) {
      ctx.beginPath(); ctx.moveTo(x, py); ctx.lineTo(x + w, py + 12); ctx.stroke();
    }

    const driftX = Math.sin(f * 0.025) * 4;
    const driftY = Math.cos(f * 0.02) * 3;
    const s = Math.min(w, h) * (extraOpts.boardScale ?? 0.68);
    const quad = make3DQuad(x + w * 0.5 + driftX, y + h * 0.51 + driftY, s, extraOpts.tilt ?? 1.0);
    drawProjectedBoard(ctx, quad, {
      pieces: PIECES,
      woodBlend: 1.0,
      showFrame: true,
      ...extraOpts.boardOpts,
    });

    ctx.restore();

    // Crisp card border
    roundRectPath(ctx, x, y, w, h, extraOpts.radius ?? 20);
    ctx.strokeStyle = extraOpts.borderColor ?? 'rgba(255,255,255,0.14)';
    ctx.lineWidth = extraOpts.borderWidth ?? 1.5;
    ctx.stroke();
  }

  // Draw 2D Screenshot card (clean web board)
  function draw2DScreenshotCard(ctx, x, y, w, h) {
    ctx.save();
    fillRoundRect(ctx, x, y, w, h, 18, '#1B222C', 'rgba(241,245,249,0.16)', 1.5);
    // Mini browser bar
    ctx.fillStyle = '#26303E';
    roundRectPath(ctx, x, y, w, 34, 18);
    ctx.fill();
    ctx.fillRect(x, y + 18, w, 16);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = ['#EF4444', '#F59E0B', '#22C55E'][i];
      ctx.beginPath(); ctx.arc(x + 18 + i * 16, y + 17, 4.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#94A3B8';
    ctx.font = `500 12px 'Inter', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('2D Screenshot · PNG', x + w / 2, y + 17.5);

    const bSize = Math.min(w - 48, h - 72);
    const bx = x + (w - bSize) / 2, by = y + 48 + (h - 60 - bSize) / 2;
    const q = [
      { x: bx, y: by }, { x: bx + bSize, y: by },
      { x: bx + bSize, y: by + bSize }, { x: bx, y: by + bSize },
    ];
    drawProjectedBoard(ctx, q, { pieces: SAMPLE_2D_PIECES, woodBlend: 0, showFrame: false, showCoords: true });
    ctx.restore();
  }

  // Draw Book Diagram card (editorial print monochrome page)
  function drawBookDiagramCard(ctx, x, y, w, h) {
    ctx.save();
    fillRoundRect(ctx, x, y, w, h, 18, '#F5F1E8', 'rgba(15,23,42,0.18)', 1.5);
    ctx.fillStyle = '#1E293B';
    ctx.font = `600 13px 'Inter', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Diagram 42 · White to move', x + w / 2, y + 26);

    const bSize = Math.min(w - 56, h - 86);
    const bx = x + (w - bSize) / 2, by = y + 46;
    const sq = bSize / 8;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#FAF7F0' : '#D6CFC2';
        ctx.fillRect(bx + c * sq, by + r * sq, sq, sq);
      }
    }
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 2;
    ctx.strokeRect(bx, by, bSize, bSize);
    for (const p of SAMPLE_BOOK_PIECES) {
      drawPiece(ctx, p, bx + (p.file + 0.5) * sq, by + (p.rank + 0.5) * sq, sq * 0.82, 'digital', 0);
    }
    ctx.fillStyle = '#64748B';
    ctx.font = `500 12px 'JetBrains Mono', monospace`;
    ctx.fillText('1. Qg4+ Kh8  2. Qg7#', x + w / 2, by + bSize + 22);
    ctx.restore();
  }

  // ---------------- SCENE 1: Opening Hook & Seam Reveal (f = 0..270) ----------------
  function drawScene1(ctx, f, n, logoImg) {
    drawSubtleGridBg(ctx, f, false);

    // Subtle light vignette breath
    const pOpen = arrive(f, 0, 28);
    const pSeam = travel(f, 76, 40);      // Opens seam between "See a brilliant" and "position?"
    const pExpand = travel(f, 122, 42);   // Expands captured 3D board card to hero size
    const pSnap = invLerp(178, 186, f);   // Crisp camera shutter blink at f=180
    const pSub = arrive(f, 184, 24);      // "No manual setup." enters cleanly

    // Measure centered opening headline ("See a brilliant" [SEAM] "position?")
    ctx.save();
    ctx.font = `500 72px 'Inter', sans-serif`;
    ctx.textBaseline = 'middle';
    const leftTxt = 'See a brilliant';
    const rightTxt = 'position?';
    const wL = ctx.measureText(leftTxt).width;
    const wR = ctx.measureText(rightTxt).width;
    const baseGap = 20;
    const seamW = lerp(0, 340, pSeam);
    const totalW = wL + baseGap + seamW + wR;

    // Text gracefully rises slightly & fades out as board expands to hero
    const textFade = 1 - easeOutCubic(invLerp(126, 152, f));
    if (textFade > 0.01) {
      const startX = W / 2 - totalW / 2;
      const baseY = H / 2;
      const enterDy = (1 - pOpen) * 44;

      ctx.save();
      ctx.globalAlpha = textFade;
      // Clip mask at baseline for crisp "under an edge" reveal (Cinetic Studio!)
      ctx.beginPath();
      ctx.rect(0, baseY - 62, W, 118);
      ctx.clip();

      ctx.fillStyle = C.lightInk;
      ctx.textAlign = 'left';
      ctx.fillText(leftTxt, startX, baseY + enterDy);
      ctx.fillStyle = C.blue;
      ctx.fillText(rightTxt, startX + wL + baseGap + seamW, baseY + enterDy);
      ctx.restore();
    }
    ctx.restore();

    // Seam Photo Card -> expands into Hero 3D Wooden Chessboard Photo!
    if (pSeam > 0.005) {
      const seamCenterX = W / 2 + (wL - wR) / 2;
      const cx = lerp(seamCenterX, W / 2, pExpand);
      const cy = lerp(H / 2, H / 2 - 26, pExpand);
      const cw = lerp(lerp(18, 296, pSeam), 940, pExpand);
      const ch = lerp(lerp(14, 210, pSeam), 610, pExpand);
      const rx = cx - cw / 2;
      const ry = cy - ch / 2;

      ctx.save();
      ctx.shadowColor = 'rgba(15, 23, 42, 0.20)';
      ctx.shadowBlur = lerp(18, 46, pExpand);
      ctx.shadowOffsetY = lerp(8, 24, pExpand);
      draw3DPhotoCard(ctx, rx, ry, cw, ch, f, {
        radius: lerp(14, 24, pExpand),
        boardScale: lerp(0.84, 0.72, pExpand),
      });
      ctx.restore();

      // Viewfinder focus brackets appear as board reaches hero size
      const vfAlpha = easeOutCubic(invLerp(148, 172, f)) * (1 - invLerp(246, 266, f));
      if (vfAlpha > 0.01) {
        const inset = lerp(52, 34, arrive(f, 152, 24));
        const bx = rx + inset, by = ry + inset, bw = cw - inset * 2, bh = ch - inset * 2;
        const arm = 36;
        ctx.save();
        ctx.globalAlpha = vfAlpha;
        ctx.strokeStyle = f >= 180 ? C.blueHi : 'rgba(255,255,255,0.82)';
        ctx.lineWidth = f >= 180 ? 3.2 : 2.2;
        ctx.beginPath();
        ctx.moveTo(bx, by + arm); ctx.lineTo(bx, by); ctx.lineTo(bx + arm, by);
        ctx.moveTo(bx + bw - arm, by); ctx.lineTo(bx + bw, by); ctx.lineTo(bx + bw, by + arm);
        ctx.moveTo(bx + bw, by + bh - arm); ctx.lineTo(bx + bw, by + bh); ctx.lineTo(bx + bw - arm, by + bh);
        ctx.moveTo(bx + arm, by + bh); ctx.lineTo(bx, by + bh); ctx.lineTo(bx, by + bh - arm);
        ctx.stroke();

        // Crisp shutter curtain blink inside ONLY the photo card at f=180..186 (never full-screen flash!)
        if (f >= 180 && f < 187) {
          const sa = Math.sin(((f - 180) / 7) * Math.PI);
          roundRectPath(ctx, rx, ry, cw, ch, 24);
          ctx.fillStyle = `rgba(13, 17, 23, ${sa * 0.65})`;
          ctx.fill();
        }

        // Captured badge pill cleanly centered at top inside viewfinder (zero bracket overlap!)
        if (f >= 181) {
          const ba = arrive(f, 181, 16);
          const pw = 184, ph = 36;
          const px = rx + (cw - pw) / 2, py = ry + 26;
          ctx.globalAlpha = vfAlpha * ba;
          fillRoundRect(ctx, px, py, pw, ph, 18, 'rgba(13, 17, 23, 0.84)', 'rgba(96,165,250,0.48)', 1.2);
          ctx.fillStyle = C.blueHi;
          ctx.beginPath(); ctx.arc(px + 20, py + 18, 4.5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#F1F5F9';
          ctx.font = `500 14px 'Inter', sans-serif`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText('Board captured', px + 34, py + 18.5);
        }
        ctx.restore();
      }
    }

    // Promise caption cleanly centered below the captured photo
    if (f >= 182) {
      const subY = 895;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, subY - 46, W, 92);
      ctx.clip();
      ctx.font = `500 54px 'Inter', sans-serif`;
      ctx.fillStyle = C.lightInk;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Stop setting up pieces by hand.', W / 2, subY + (1 - pSub) * 52);
      ctx.restore();
    }

    // Advancing dark obsidian wipe into Scene 2 (f = 248..270) — cleanly covers frame before Scene 2 UI enters!
    if (f >= 248) {
      const pw = easeInOutExpo((f - 248) / 22);
      const wipeY = lerp(H, 0, pw);
      ctx.save();
      ctx.fillStyle = C.darkBg;
      ctx.fillRect(0, wipeY, W, H - wipeY + 2);
      // Thin brand blue leading edge
      ctx.fillStyle = C.blue;
      ctx.fillRect(0, wipeY - 3, W, 4);
      ctx.restore();
    }
  }

  // ---------------- SCENE 2: Multi-Input & Chessions UI (f = 270..585) ----------------
  function drawScene2(ctx, f, n, logoImg) {
    drawSubtleGridBg(ctx, f, true);

    const enter = arrive(f, 270, 26);

    // Subtle macro push & recenter of the 3D board at end of Scene 2 (f = 567..585) for zero-jump join to Scene 3!
    const push = easeInOutCubic(invLerp(567, 585, f));

    ctx.save();
    ctx.globalAlpha = 1 - push;
    drawAppHeader(ctx, logoImg, 'Image to FEN');
    ctx.restore();

    ctx.save();

    // Left Control Column (vertically balanced against dropzone center y = 558)
    const leftX = 96 - (1 - enter) * 32 - push * 140;
    ctx.save();
    ctx.globalAlpha = enter * (1 - push);

    ctx.fillStyle = C.ink;
    ctx.font = `600 48px 'Inter', sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Scan Any Chessboard', leftX, 224);
    ctx.fillStyle = C.blueHi;
    ctx.fillText('to FEN', leftX, 282);

    ctx.fillStyle = C.muted;
    ctx.font = `400 20px 'Inter', sans-serif`;
    ctx.fillText('2D screenshots, book diagrams, or real 3D photos.', leftX, 356);

    // Mode detection selector pills (Auto switches to Real Board at f=440!)
    const pillY = 428;
    fillRoundRect(ctx, leftX, pillY, 440, 58, 14, C.surface, C.border, 1.5);
    const activeIdx = f < 368 ? 0 : (f < 440 ? 1 : 2);
    const modeLabels = ['2D Board', 'Diagram', 'Real Board'];
    const segW = 428 / 3;
    const slideIdx = f < 360 ? 0 : (f < 376 ? easeOutExpo((f - 360) / 16) : (f < 436 ? 1 : (f < 452 ? 1 + easeOutExpo((f - 436) / 16) : 2)));
    fillRoundRect(ctx, leftX + 6 + slideIdx * segW, pillY + 6, segW, 46, 10, C.blue);
    ctx.font = `600 16px 'Inter', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i === activeIdx ? '#FFFFFF' : C.muted;
      ctx.fillText(modeLabels[i], leftX + 6 + (i + 0.5) * segW, pillY + 30);
    }

    // Auto-detection info card
    const infoY = 514;
    fillRoundRect(ctx, leftX, infoY, 440, 178, 16, C.surface, C.border, 1.5);
    const statusText = f < 368
      ? '2D digital board recognized'
      : (f < 440 ? 'Printed chess diagram recognized' : 'Real 3D physical board detected');
    const detailText = f < 440
      ? 'Auto-crop 8×8 grid ready'
      : '4-corner perspective lock ready (a1 → h1)';

    ctx.fillStyle = C.emerald;
    ctx.beginPath(); ctx.arc(leftX + 26, infoY + 34, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.ink;
    ctx.font = `600 18px 'Inter', sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText(statusText, leftX + 42, infoY + 34.5);

    ctx.fillStyle = C.muted;
    ctx.font = `400 15px 'Inter', sans-serif`;
    ctx.fillText(detailText, leftX + 24, infoY + 72);

    const chips = ['Ctrl+V Paste', 'Drag & Drop', 'Lusquare 1.0'];
    let cxp = leftX + 24;
    for (const ch of chips) {
      ctx.font = `500 13px 'Inter', sans-serif`;
      const cw = ctx.measureText(ch).width + 24;
      fillRoundRect(ctx, cxp, infoY + 112, cw, 34, 8, '#0D1117', C.borderHi, 1);
      ctx.fillStyle = '#CBD5E1';
      ctx.textAlign = 'center';
      ctx.fillText(ch, cxp + cw / 2, infoY + 129.5);
      cxp += cw + 10;
    }

    // Primary CTA Button: Detect Position (pressed by cursor at f = 567!)
    const btnX = leftX, btnY = 724, btnW = 440, btnH = 66;
    const pressP = f >= 565 && f < 576 ? Math.sin(((f - 565) / 11) * Math.PI) : 0;
    const hoverP = easeOutCubic(invLerp(544, 562, f));
    ctx.save();
    ctx.translate(btnX + btnW / 2, btnY + btnH / 2);
    ctx.scale(1 - 0.03 * pressP, 1 - 0.03 * pressP);
    const btnCol = lerpColor(C.blue, '#3B82F6', hoverP);
    if (hoverP > 0.1) {
      ctx.shadowColor = 'rgba(37, 99, 235, 0.45)';
      ctx.shadowBlur = 24 * hoverP;
    }
    fillRoundRect(ctx, -btnW / 2, -btnH / 2, btnW, btnH, 14, btnCol);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `600 20px 'Inter', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(f >= 567 ? 'Scanning position…' : 'Detect Position', 0, 1);
    ctx.restore();
    ctx.restore();

    // Right Dropzone Container (fades out cleanly as 3D board expands into Scene 3!)
    const dzX = 680, dzY = 156, dzW = 1130, dzH = 804;
    ctx.save();
    ctx.globalAlpha = (1 - push);
    fillRoundRect(ctx, dzX, dzY, dzW, dzH, 24, C.surface, C.border, 1.5);
    ctx.setLineDash([8, 8]);
    roundRectPath(ctx, dzX + 20, dzY + 20, dzW - 40, dzH - 40, 16);
    ctx.strokeStyle = 'rgba(96, 165, 250, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Passing input showcase inside dropzone
    const cardW = 760, cardH = 540;
    const centerX = dzX + dzW / 2;
    const centerY = dzY + dzH / 2;

    if (push < 0.01) {
      ctx.save();
      roundRectPath(ctx, dzX + 22, dzY + 22, dzW - 44, dzH - 44, 16);
      ctx.clip();

      if (f < 390) {
        const pIn = arrive(f, 276, 26);
        const pOut = easeInExpo(invLerp(356, 386, f));
        const cx = centerX + (1 - pIn) * 420 - pOut * 620;
        const sc = lerp(0.92, 1.0, pIn) * lerp(1.0, 0.88, pOut);
        ctx.save();
        ctx.globalAlpha = pIn * (1 - pOut);
        ctx.translate(cx, centerY);
        ctx.scale(sc, sc);
        draw2DScreenshotCard(ctx, -cardW / 2, -cardH / 2, cardW, cardH);
        ctx.restore();
      }

      if (f >= 358 && f < 464) {
        const pIn = arrive(f, 360, 26);
        const pOut = easeInExpo(invLerp(430, 460, f));
        const cx = centerX + (1 - pIn) * 520 - pOut * 620;
        const sc = lerp(0.92, 1.0, pIn) * lerp(1.0, 0.88, pOut);
        ctx.save();
        ctx.globalAlpha = pIn * (1 - pOut);
        ctx.translate(cx, centerY);
        ctx.scale(sc, sc);
        drawBookDiagramCard(ctx, -cardW / 2, -cardH / 2, cardW, cardH);
        ctx.restore();
      }
      ctx.restore();
    }

    // Card 3: Real 3D Board Photo — enters dropzone at f=434, then expands smoothly into Scene 3 hero plate!
    if (f >= 434) {
      const pIn = arrive(f, 434, 28);
      const cx = lerp(centerX + (1 - pIn) * 560, W / 2, push);
      const cy = lerp(centerY, H / 2 + 12, push);
      const cw = lerp(cardW * lerp(0.92, 1.0, pIn), 1220, push);
      const ch = lerp(cardH * lerp(0.92, 1.0, pIn), 790, push);
      ctx.save();
      draw3DPhotoCard(ctx, cx - cw / 2, cy - ch / 2, cw, ch, f, {
        radius: lerp(20, 26, push),
        boardScale: lerp(0.72, 0.81, push),
        borderColor: push > 0.2 ? 'rgba(241,245,249,0.14)' : 'rgba(96, 165, 250, 0.55)',
        borderWidth: lerp(2, 1.5, push),
      });
      if (push < 0.85) {
        ctx.globalAlpha = 1 - push * 1.2;
        fillRoundRect(ctx, cx - cw / 2 + 20, cy - ch / 2 + 20, 174, 34, 17, 'rgba(13,17,23,0.82)', 'rgba(96,165,250,0.45)', 1);
        ctx.fillStyle = '#DBEAFE';
        ctx.font = `500 13px 'Inter', sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Real 3D Board · JPG', cx - cw / 2 + 107, cy - ch / 2 + 37.5);
      }
      ctx.restore();
    }

    // Precision Cursor glides to Detect Position button (updated btnY = 724 -> center 757) and clicks at f=567
    if (f >= 518 && f < 582) {
      const pMove = easeInOutCubic(invLerp(522, 560, f));
      const pExit = easeInExpo(invLerp(574, 582, f));
      const curX = lerp(920, 316, pMove);
      const curY = lerp(840, 757, pMove) - Math.sin(pMove * Math.PI) * 38;
      const press = f >= 565 && f < 574 ? Math.sin(((f - 565) / 9) * Math.PI) : 0;
      ctx.save();
      ctx.globalAlpha = easeOutCubic(invLerp(518, 528, f)) * (1 - pExit);
      drawCursor(ctx, curX, curY, press);
      ctx.restore();
    }

    ctx.restore();
  }

  // ---------------- SCENE 3: THE SPECTACLE — 4-Corner Lock, 8x8 Scan & Unwarp (f = 585..960) ----------------
  function drawScene3(ctx, f, n, logoImg) {
    drawSubtleGridBg(ctx, f, true);

    // Subtle radial ambient pool behind the scanning board
    const pool = ctx.createRadialGradient(W / 2, H / 2, 80, W / 2, H / 2, 760);
    pool.addColorStop(0, 'rgba(37, 99, 235, 0.14)');
    pool.addColorStop(1, 'rgba(13, 17, 23, 0)');
    ctx.fillStyle = pool;
    ctx.fillRect(0, 0, W, H);

    // Timing inside Scene 3:
    // f = 585..612: Macro settle on tilted 3D wooden board
    // f = 612, 628, 644, 660: 4 corners lock (a1 -> a8 -> h8 -> h1)
    // f = 678..722: 8x8 perspective grid fades/draws in
    // f = 726..858: Lusquare neural scan beam sweeps rank 8 -> rank 1, tagging pieces
    // f = 870..954: PERSPECTIVE UNWARP MORPH (3D tilted wood -> flat 2D digital board!)
    // f = 928..960: Slides right into exact Split View slot of Scene 4!
    const pSettle = arrive(f, 585, 26);
    const pUnwarp = easeInOutExpo(invLerp(870, 932, f));
    const pDockRight = easeInOutCubic(invLerp(926, 960, f));

    // Corner count progresses smoothly at 612, 628, 644, 660
    let cornerCount = 0;
    if (f >= 612) cornerCount = 1 + clamp((f - 612) / 14);
    if (f >= 628) cornerCount = 2 + clamp((f - 628) / 14);
    if (f >= 644) cornerCount = 3 + clamp((f - 644) / 14);
    if (f >= 660) cornerCount = 4;
    if (pUnwarp > 0.35) cornerCount = 0; // Reticles cleanly release during unwarp

    const gridAlpha = easeOutCubic(invLerp(676, 718, f)) * (1 - easeOutCubic(invLerp(878, 912, f)));
    const scanP = invLerp(726, 858, f);
    const scanActive = f >= 726 && f <= 864;

    // Board geometry: centered perfectly inside the 1220x790 warm tabletop photo plate (zero-jump from Scene 2!)
    const driftX = Math.sin(f * 0.025) * 4 * (1 - pUnwarp);
    const driftY = Math.cos(f * 0.020) * 3 * (1 - pUnwarp);
    const q3d = make3DQuad(W / 2 + driftX, H / 2 + 18 + driftY, 640, 1.0);
    const qFlatCenter = make3DQuad(W / 2, H / 2 + 12, 620, 0.0);
    // Exact symmetric destination of Digital FEN board in Scene 4 (right half of centered split result!)
    const s4Size = 536;
    const s4X = 1020, s4Y = 204;
    const qScene4Right = [
      { x: s4X, y: s4Y },
      { x: s4X + s4Size, y: s4Y },
      { x: s4X + s4Size, y: s4Y + s4Size },
      { x: s4X, y: s4Y + s4Size },
    ];

    const qMorphed = lerpQuad(q3d, qFlatCenter, pUnwarp);
    const quad = lerpQuad(qMorphed, qScene4Right, pDockRight);
    const woodBlend = 1 - easeInOutCubic(invLerp(878, 926, f));

    // Warm tabletop photo plate behind the board (matches draw3DPhotoCard surface seamlessly!)
    const plateAlpha = (1 - easeOutCubic(invLerp(874, 918, f)));
    if (plateAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = plateAlpha;
      const pw = 1220, ph = 790;
      const px = W / 2 - pw / 2, py = H / 2 - ph / 2 + 12;
      roundRectPath(ctx, px, py, pw, ph, 26);
      ctx.save();
      ctx.clip();
      const bg = ctx.createRadialGradient(px + pw * 0.34, py + ph * 0.25, 20, px + pw * 0.5, py + ph * 0.55, pw * 0.85);
      bg.addColorStop(0, '#362B24');
      bg.addColorStop(0.55, '#211B17');
      bg.addColorStop(1, '#120F0D');
      ctx.fillStyle = bg;
      ctx.fillRect(px, py, pw, ph);
      ctx.strokeStyle = 'rgba(255, 232, 205, 0.04)';
      ctx.lineWidth = 1.5;
      for (let ty = py + 40; ty < py + ph; ty += 58) {
        ctx.beginPath(); ctx.moveTo(px, ty); ctx.lineTo(px + pw, ty + 12); ctx.stroke();
      }
      ctx.restore();
      roundRectPath(ctx, px, py, pw, ph, 26);
      ctx.strokeStyle = 'rgba(241,245,249,0.14)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }

    drawProjectedBoard(ctx, quad, {
      pieces: PIECES,
      woodBlend,
      showFrame: true,
      showCoords: pUnwarp > 0.4,
      gridAlpha,
      cornerCount,
      scanV: scanActive ? scanP : (f > 858 && f < 886 ? 1.0 : -1),
      scanActive,
      showDetectedTags: f >= 726 && f < 886,
    });

    // Clean, minimal telemetry HUD at top (disappears cleanly before Scene 4 dock)
    const hudAlpha = arrive(f, 594, 20) * (1 - easeOutCubic(invLerp(920, 948, f)));
    if (hudAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = hudAlpha;
      const phaseLabel = f < 676
        ? 'Locking 4 board corners (a1 → a8 → h8 → h1)'
        : (f < 866 ? 'Lusquare 1.0 · Reading 64 squares' : 'Unwarping to Digital FEN Board');
      const sqRead = f < 726 ? 0 : Math.min(64, Math.floor(scanP * 64));
      const pillW = 540, pillH = 48;
      const px = W / 2 - pillW / 2, py = 46;
      fillRoundRect(ctx, px, py, pillW, pillH, 24, 'rgba(22, 27, 34, 0.92)', 'rgba(96, 165, 250, 0.35)', 1.5);
      ctx.fillStyle = C.blueHi;
      ctx.beginPath(); ctx.arc(px + 24, py + 24, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = C.ink;
      ctx.font = `500 17px 'Inter', sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(phaseLabel, px + 40, py + 24.5);

      if (f >= 726 && f < 874) {
        ctx.fillStyle = C.blueHi;
        ctx.font = `600 16px 'JetBrains Mono', monospace`;
        ctx.textAlign = 'right';
        ctx.fillText(`${sqRead}/64`, px + pillW - 22, py + 24.5);
      }
      ctx.restore();
    }
  }

  // ---------------- SCENE 4: Split Result & Rank-by-Rank FEN Decode (f = 960..1305) ----------------
  function drawScene4(ctx, f, n, logoImg) {
    drawSubtleGridBg(ctx, f, true);

    const enter = arrive(f, 960, 26);
    const leaveToSF = easeInOutCubic(invLerp(1282, 1305, f));

    ctx.save();
    ctx.globalAlpha = enter;
    drawAppHeader(ctx, logoImg, 'Image to FEN');
    ctx.restore();

    // Perfectly centered symmetric split layout: 616 + 40 + 616 = 1272 -> left = 324, right = 980, digX = 1020
    const leftCardX = 324 - (1 - enter) * 50 - leaveToSF * 140;
    const cardY = 148;
    const cardW = 616, cardH = 626;
    const rightCardX = 980;

    // Left Panel: Original Real Board Photo with subtle quad lock confirmation
    ctx.save();
    ctx.globalAlpha = enter * (1 - leaveToSF);
    fillRoundRect(ctx, leftCardX, cardY, cardW, cardH, 20, C.surface, C.border, 1.5);
    ctx.fillStyle = C.muted;
    ctx.font = `500 15px 'Inter', sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('Real board photo', leftCardX + 24, cardY + 30);

    // Matched badge
    fillRoundRect(ctx, leftCardX + cardW - 178, cardY + 14, 154, 30, 15, 'rgba(34, 197, 94, 0.14)', 'rgba(34, 197, 94, 0.40)', 1);
    ctx.fillStyle = '#86EFAC';
    ctx.font = `600 13px 'Inter', sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('64/64 matched', leftCardX + cardW - 101, cardY + 29.5);

    draw3DPhotoCard(ctx, leftCardX + 24, cardY + 56, cardW - 48, 536, f, {
      radius: 14,
      boardScale: 0.72,
      boardOpts: { gridAlpha: 0.28 },
    });
    ctx.restore();

    // Right Panel: Digital FEN Board (stays anchored & glides to Scene 5 symmetric Stockfish position!)
    const digX = lerp(1020, 349, leaveToSF);
    const digY = lerp(204, 186, leaveToSF);
    const digS = lerp(536, 668, leaveToSF);

    ctx.save();
    ctx.globalAlpha = enter * (1 - leaveToSF);
    fillRoundRect(ctx, rightCardX, cardY, cardW, cardH, 20, C.surface, 'rgba(96, 165, 250, 0.30)', 1.5);
    ctx.fillStyle = C.ink;
    ctx.font = `600 15px 'Inter', sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('Digital FEN board', rightCardX + 24, cardY + 30);
    ctx.fillStyle = C.blueHi;
    ctx.font = `500 13px 'Inter', sans-serif`;
    ctx.textAlign = 'right';
    ctx.fillText('White to move', rightCardX + cardW - 24, cardY + 30);
    ctx.restore();

    // Synchronized rank-by-rank FEN decode (f = 1008 .. 1152, 18 frames per rank!)
    let decodedRanks = 0;
    let activeRank = -1;
    if (f >= 1008) {
      const idx = Math.floor((f - 1008) / 18);
      decodedRanks = Math.min(8, idx + 1);
      if (idx < 8) activeRank = idx;
    }

    const digQuad = [
      { x: digX, y: digY },
      { x: digX + digS, y: digY },
      { x: digX + digS, y: digY + digS },
      { x: digX, y: digY + digS },
    ];
    drawProjectedBoard(ctx, digQuad, {
      pieces: PIECES,
      woodBlend: 0,
      showFrame: false,
      showCoords: true,
      highlightRank: activeRank,
    });

    // Bottom FEN Output & Action Bar (centered: x = 324, w = 1272)
    const barX = 324, barY = 806 + (1 - enter) * 28, barW = 1272, barH = 152;
    ctx.save();
    ctx.globalAlpha = enter * (1 - leaveToSF);
    fillRoundRect(ctx, barX, barY, barW, barH, 20, C.surface, C.borderHi, 1.5);

    ctx.fillStyle = C.muted;
    ctx.font = `500 14px 'Inter', sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('Generated FEN Notation', barX + 28, barY + 30);

    // FEN String Box
    const fenBoxX = barX + 28, fenBoxY = barY + 52, fenBoxW = 848, fenBoxH = 68;
    fillRoundRect(ctx, fenBoxX, fenBoxY, fenBoxW, fenBoxH, 12, '#0D1117', 'rgba(96, 165, 250, 0.30)', 1.5);

    // Draw each decoded FEN rank token with active blue highlight on the currently decoding rank!
    ctx.font = `500 18.5px 'JetBrains Mono', monospace`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    let fx = fenBoxX + 20;
    const fy = fenBoxY + fenBoxH / 2 + 1;
    for (let r = 0; r < decodedRanks; r++) {
      const seg = FEN_RANKS[r] + (r < 7 ? '/' : '');
      const isCur = r === activeRank;
      ctx.fillStyle = isCur ? '#60A5FA' : C.ink;
      ctx.fillText(seg, fx, fy);
      fx += ctx.measureText(seg).width;
    }
    if (decodedRanks === 8 && f >= 1152) {
      ctx.fillStyle = '#94A3B8';
      ctx.fillText(FEN_SUFFIX, fx, fy);
    }

    // Copy FEN button (clicked at f = 1179)
    const copyX = barX + 900, copyY = fenBoxY, copyW = 152, copyH = 68;
    const copied = f >= 1179;
    fillRoundRect(
      ctx, copyX, copyY, copyW, copyH, 12,
      copied ? 'rgba(34, 197, 94, 0.16)' : '#1F2630',
      copied ? 'rgba(34, 197, 94, 0.55)' : C.borderHi, 1.5
    );
    ctx.fillStyle = copied ? '#86EFAC' : C.ink;
    ctx.font = `600 17px 'Inter', sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(copied ? 'Copied ✓' : 'Copy FEN', copyX + copyW / 2, copyY + copyH / 2 + 1);

    // Primary CTA Button: Analysis -> Stockfish (clicked at f = 1275!)
    const anX = barX + 1068, anY = fenBoxY, anW = 176, anH = 68;
    const anHover = easeOutCubic(invLerp(1248, 1270, f));
    const anPress = f >= 1273 && f < 1283 ? Math.sin(((f - 1273) / 10) * Math.PI) : 0;
    ctx.save();
    ctx.translate(anX + anW / 2, anY + anH / 2);
    ctx.scale(1 - 0.04 * anPress, 1 - 0.04 * anPress);
    if (anHover > 0.1) {
      ctx.shadowColor = 'rgba(37, 99, 235, 0.55)';
      ctx.shadowBlur = 22 * anHover;
    }
    fillRoundRect(ctx, -anW / 2, -anH / 2, anW, anH, 12, lerpColor(C.blue, '#3B82F6', anHover));
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `600 18px 'Inter', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Analysis →', 0, 1);
    ctx.restore();
    ctx.restore();

    // Precision Cursor: Copy FEN (f=1179) -> Analysis (f=1275)
    if (f >= 1148 && f < 1296) {
      let curX, curY, press = 0;
      if (f < 1218) {
        const p = easeInOutCubic(invLerp(1152, 1175, f));
        curX = lerp(1180, copyX + copyW / 2, p);
        curY = lerp(740, copyY + copyH / 2, p);
        if (f >= 1177 && f < 1185) press = Math.sin(((f - 1177) / 8) * Math.PI);
      } else {
        const p = easeInOutCubic(invLerp(1224, 1268, f));
        curX = lerp(copyX + copyW / 2, anX + anW / 2, p);
        curY = lerp(copyY + copyH / 2, anY + anH / 2, p) - Math.sin(p * Math.PI) * 18;
        if (f >= 1273 && f < 1282) press = Math.sin(((f - 1273) / 9) * Math.PI);
      }
      const cAlpha = easeOutCubic(invLerp(1148, 1158, f)) * (1 - easeOutCubic(invLerp(1284, 1296, f)));
      ctx.save();
      ctx.globalAlpha = cAlpha;
      drawCursor(ctx, curX, curY, press);
      ctx.restore();
    }
  }

  // ---------------- SCENE 5: One-Click Stockfish Analysis Payoff (f = 1305..1545) ----------------
  function drawScene5(ctx, f, n, logoImg) {
    drawSubtleGridBg(ctx, f, true);

    const enter = arrive(f, 1305, 28);
    const pFold = easeInOutExpo(invLerp(1514, 1545, f));

    ctx.save();
    ctx.globalAlpha = 1 - pFold;
    drawAppHeader(ctx, logoImg, 'Analysis');
    ctx.restore();

    // Board stays continuously anchored at (349, 186, 668) from Scene 4 handoff (100% symmetric: 271 left / 271 right!)
    const bS = lerp(668, 152, pFold);
    const bX = lerp(349, W / 2 - bS / 2, pFold);
    const bY = lerp(186, H / 2 - 124 - bS / 2, pFold);

    // Eval Bar to the left of board
    const evalP = easeOutExpo(invLerp(1322, 1396, f));
    const whiteShare = lerp(0.50, 0.78, evalP); // +3.4 winning advantage for White
    const ebX = 271, ebY = 186, ebW = 46, ebH = 668;

    ctx.save();
    ctx.globalAlpha = enter * (1 - pFold);
    fillRoundRect(ctx, ebX, ebY, ebW, ebH, 10, '#1E242E', C.borderHi, 1.5);
    ctx.save();
    roundRectPath(ctx, ebX, ebY, ebW, ebH, 10);
    ctx.clip();
    const wH = ebH * whiteShare;
    ctx.fillStyle = '#F1F5F9';
    ctx.fillRect(ebX, ebY + ebH - wH, ebW, wH);
    ctx.restore();
    // Eval text readout at bottom of white bar
    const evalNum = lerp(0.0, 3.4, evalP);
    ctx.fillStyle = '#0D1117';
    ctx.font = `700 14px 'JetBrains Mono', monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`+${evalNum.toFixed(1)}`, ebX + ebW / 2, ebY + ebH - 12);
    ctx.restore();

    // Digital FEN Board (same position!)
    const sqHighlights = f >= 1364 && pFold < 0.25 ? [
      { file: 2, rank: 4, color: 'rgba(37, 99, 235, 0.34)' }, // c4
      { file: 5, rank: 1, color: 'rgba(34, 197, 94, 0.42)' }, // f7
    ] : [];

    const bQuad = [
      { x: bX, y: bY },
      { x: bX + bS, y: bY },
      { x: bX + bS, y: bY + bS },
      { x: bX, y: bY + bS },
    ];
    ctx.save();
    ctx.globalAlpha = 1 - easeInExpo(invLerp(1532, 1545, f));
    drawProjectedBoard(ctx, bQuad, {
      pieces: PIECES,
      woodBlend: 0,
      showFrame: false,
      showCoords: pFold < 0.2,
      highlightSquares: sqHighlights,
      pieceAlpha: 1 - pFold * 1.3,
    });
    ctx.restore();

    // Crisp Stockfish Best Move Arrow: c4 (file 2, rank 4) -> f7 (file 5, rank 1)
    const arrowP = easeOutExpo(invLerp(1364, 1404, f));
    if (arrowP > 0.01 && pFold < 0.4) {
      const sq = bS / 8;
      const sx = bX + 2.5 * sq, sy = bY + 4.5 * sq;
      const ex = bX + 5.5 * sq, ey = bY + 1.5 * sq;
      const cx = lerp(sx, ex, arrowP);
      const cy = lerp(sy, ey, arrowP);
      const angle = Math.atan2(ey - sy, ex - sx);
      const headLen = 28;
      const shaftEndX = cx - Math.cos(angle) * headLen * 0.72;
      const shaftEndY = cy - Math.sin(angle) * headLen * 0.72;

      ctx.save();
      ctx.globalAlpha = (1 - pFold * 2.5) * 0.94;
      ctx.strokeStyle = C.emerald;
      ctx.lineWidth = 15;
      ctx.lineCap = 'round';
      ctx.shadowColor = 'rgba(34, 197, 94, 0.42)';
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(shaftEndX, shaftEndY);
      ctx.stroke();

      // Arrowhead
      ctx.fillStyle = C.emerald;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx - headLen * Math.cos(angle - 0.52), cy - headLen * Math.sin(angle - 0.52));
      ctx.lineTo(cx - headLen * Math.cos(angle + 0.52), cy - headLen * Math.sin(angle + 0.52));
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Right Panel: Stockfish 17 Engine Lines & Evaluation Graph (ends at 1065+584=1649 -> 271px right margin!)
    const rpX = 1065 + (1 - enter) * 44 + pFold * 120;
    const rpY = 186, rpW = 584, rpH = 668;
    ctx.save();
    ctx.globalAlpha = enter * (1 - pFold);
    fillRoundRect(ctx, rpX, rpY, rpW, rpH, 22, C.surface, C.borderHi, 1.5);

    // Engine Header
    ctx.fillStyle = C.emerald;
    ctx.beginPath(); ctx.arc(rpX + 34, rpY + 42, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.ink;
    ctx.font = `600 22px 'Inter', sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('Stockfish 17 · Cloud Engine', rpX + 52, rpY + 42.5);

    const depth = Math.min(24, Math.floor(lerp(12, 24, evalP)));
    ctx.fillStyle = C.muted;
    ctx.font = `500 15px 'JetBrains Mono', monospace`;
    ctx.textAlign = 'right';
    ctx.fillText(`Depth ${depth}`, rpX + rpW - 28, rpY + 42.5);

    // Big Score Banner
    fillRoundRect(ctx, rpX + 28, rpY + 84, rpW - 56, 114, 16, '#0D1117', 'rgba(34, 197, 94, 0.35)', 1.5);
    ctx.fillStyle = C.emerald;
    ctx.font = `700 44px 'JetBrains Mono', monospace`;
    ctx.textAlign = 'left';
    ctx.fillText(`+${evalNum.toFixed(1)}`, rpX + 52, rpY + 142);

    ctx.fillStyle = C.ink;
    ctx.font = `600 22px 'Inter', sans-serif`;
    ctx.fillText('1. Bxf7+', rpX + 206, rpY + 126);
    fillRoundRect(ctx, rpX + 314, rpY + 111, 78, 28, 8, 'rgba(34, 197, 94, 0.18)', 'rgba(34, 197, 94, 0.50)', 1);
    ctx.fillStyle = '#86EFAC';
    ctx.font = `600 13px 'Inter', sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('Best', rpX + 353, rpY + 125.5);

    ctx.fillStyle = C.muted;
    ctx.font = `400 15px 'Inter', sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText('White wins decisive kingside attack', rpX + 206, rpY + 162);

    // Engine Variation Lines
    const lines = [
      { score: '+3.4', moves: '1. Bxf7+ Rxf7  2. Nxf7 Kxf7  3. Qh5+', top: true },
      { score: '+2.9', moves: '1. Qh5 h6  2. Nxf7 Qf6  3. Nxh6+', top: false },
      { score: '+1.6', moves: '1. Nc3 h6  2. Nf3 Bg4  3. h3', top: false },
    ];
    for (let i = 0; i < lines.length; i++) {
      const ly = rpY + 224 + i * 74;
      const lp = arrive(f, 1345 + i * 14, 22);
      ctx.save();
      ctx.globalAlpha *= lp;
      fillRoundRect(
        ctx, rpX + 28, ly + (1 - lp) * 14, rpW - 56, 60, 12,
        lines[i].top ? 'rgba(37, 99, 235, 0.14)' : '#121720',
        lines[i].top ? 'rgba(96, 165, 250, 0.40)' : C.border, 1
      );
      fillRoundRect(ctx, rpX + 42, ly + 15 + (1 - lp) * 14, 66, 30, 7, lines[i].top ? C.ink : '#26303E');
      ctx.fillStyle = lines[i].top ? '#0D1117' : C.ink;
      ctx.font = `700 14px 'JetBrains Mono', monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(lines[i].score, rpX + 75, ly + 30.5 + (1 - lp) * 14);

      ctx.fillStyle = lines[i].top ? C.ink : '#CBD5E1';
      ctx.font = `500 16px 'JetBrains Mono', monospace`;
      ctx.textAlign = 'left';
      ctx.fillText(lines[i].moves, rpX + 124, ly + 30.5 + (1 - lp) * 14);
      ctx.restore();
    }

    // Mini Evaluation Graph
    const gx = rpX + 28, gy = rpY + 464, gw = rpW - 56, gh = 172;
    fillRoundRect(ctx, gx, gy, gw, gh, 14, '#0D1117', C.border, 1);
    ctx.strokeStyle = 'rgba(241,245,249,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(gx + 16, gy + gh / 2); ctx.lineTo(gx + gw - 16, gy + gh / 2); ctx.stroke();

    const pts = [0.50, 0.52, 0.48, 0.53, 0.51, 0.58, 0.64, 0.78, 0.84];
    const gp = easeOutCubic(invLerp(1355, 1435, f));
    ctx.save();
    ctx.beginPath();
    ctx.rect(gx + 16, gy + 16, (gw - 32) * gp, gh - 32);
    ctx.clip();
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const px = gx + 16 + (i / (pts.length - 1)) * (gw - 32);
      const py = gy + gh - 20 - pts[i] * (gh - 40);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = C.emerald;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.lineTo(gx + gw - 16, gy + gh / 2);
    ctx.lineTo(gx + 16, gy + gh / 2);
    ctx.closePath();
    ctx.fillStyle = 'rgba(34, 197, 94, 0.16)';
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = C.muted;
    ctx.font = `500 13px 'Inter', sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText('Advantage curve · White +3.4', gx + 18, gy + 24);
    ctx.restore();
  }

  // ---------------- SCENE 6: Official Chessions Brand Lockup & Clean Still Hold (f = 1545..1800) ----------------
  function drawScene6(ctx, f, n, logoImg) {
    // Clean static ground during final 1.5s hold (f >= 1710)!
    const holdF = Math.min(f, 1700);
    drawSubtleGridBg(ctx, holdF, true);

    // Subtle centered studio glow behind Rook mark
    const glowA = arrive(f, 1545, 36);
    const rad = ctx.createRadialGradient(W / 2, H / 2 - 44, 20, W / 2, H / 2 - 44, 460);
    rad.addColorStop(0, `rgba(37, 99, 235, ${0.18 * glowA})`);
    rad.addColorStop(1, 'rgba(13, 17, 23, 0)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, W, H);

    // Mark emerges cleanly from the folded board center (settled completely by f=1660, 2.3s clean hold!)
    const pMark = arrive(f, 1545, 34);
    const pWord = arrive(f, 1568, 32);
    const pTag = arrive(f, 1602, 30);
    const pUrl = arrive(f, 1624, 30);

    // Optically centered vertical lockup group (midpoint = 540.0 px)
    const markSize = 152;
    const markY = H / 2 - 200;
    const sc = lerp(0.84, 1.0, pMark);

    ctx.save();
    ctx.globalAlpha = pMark;
    ctx.translate(W / 2, markY + markSize / 2);
    ctx.scale(sc, sc);
    ctx.shadowColor = 'rgba(37, 99, 235, 0.30)';
    ctx.shadowBlur = 42;
    drawLogoMark(ctx, logoImg, -markSize / 2, -markSize / 2, markSize);
    ctx.restore();

    // Wordmark: Chessions
    const wordY = H / 2 + 20;
    ctx.save();
    ctx.globalAlpha = pWord;
    ctx.beginPath();
    ctx.rect(0, wordY - 56, W, 112);
    ctx.clip();
    drawChessionsWordmark(ctx, W / 2, wordY + (1 - pWord) * 42, 84, true, 'center');
    ctx.restore();

    // Clean short promise line
    const tagY = H / 2 + 102;
    ctx.save();
    ctx.globalAlpha = pTag;
    ctx.fillStyle = '#CBD5E1';
    ctx.font = `400 32px 'Inter', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Scan any board. Instant FEN & Stockfish.', W / 2, tagY + (1 - pTag) * 20);
    ctx.restore();

    // Official URL Pill
    const urlY = H / 2 + 176;
    ctx.save();
    ctx.globalAlpha = pUrl;
    const uw = 410, uh = 50;
    fillRoundRect(ctx, W / 2 - uw / 2, urlY - uh / 2 + (1 - pUrl) * 16, uw, uh, 25, 'rgba(37, 99, 235, 0.14)', 'rgba(96, 165, 250, 0.45)', 1.5);
    ctx.fillStyle = '#93C5FD';
    ctx.font = `500 22px 'JetBrains Mono', monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('chessions.online/image-to-fen', W / 2, urlY + 1 + (1 - pUrl) * 16);
    ctx.restore();
  }

  // ---------------- Main Frame Dispatcher ----------------
  const canvas = document.getElementById('screen');
  const ctx = canvas.getContext('2d', { alpha: false });
  const logoImg = new Image();
  logoImg.src = 'assets/chessions-logo.svg';

  function drawFrame(f, n) {
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    if (n < 270) {
      drawScene1(ctx, f, n, logoImg);
    } else if (n < 585) {
      drawScene2(ctx, f, n, logoImg);
    } else if (n < 960) {
      drawScene3(ctx, f, n, logoImg);
    } else if (n < 1305) {
      drawScene4(ctx, f, n, logoImg);
    } else if (n < 1545) {
      drawScene5(ctx, f, n, logoImg);
    } else {
      drawScene6(ctx, f, n, logoImg);
    }
    ctx.restore();
  }

  const readyPromise = Promise.all([
    document.fonts.load("400 32px 'Inter'"),
    document.fonts.load("500 72px 'Inter'"),
    document.fonts.load("600 46px 'Inter'"),
    document.fonts.load("700 84px 'Inter'"),
    document.fonts.load("500 22px 'JetBrains Mono'"),
    document.fonts.load("600 18px 'JetBrains Mono'"),
    logoImg.decode().catch(() => {}),
  ]);

  const isRender = new URLSearchParams(location.search).get('cinetic') === 'render';
  if (isRender) {
    document.body.classList.add('render-mode');
    window.cinetic = {
      canvas,
      fps: FPS,
      frames: TOTAL_FRAMES,
      cuts: [270, 585, 960, 1305, 1545],
      ready: readyPromise,
      draw: drawFrame,
    };
  } else {
    // Interactive local browser preview player
    const playBtn = document.getElementById('playBtn');
    const scrub = document.getElementById('scrub');
    const timeLbl = document.getElementById('timeLbl');
    let cur = 0;
    let playing = false;
    let lastTs = 0;

    function updateUi() {
      const s = cur / FPS;
      const mm = String(Math.floor(s / 60)).padStart(2, '0');
      const ss = (s % 60).toFixed(2).padStart(5, '0');
      timeLbl.textContent = `${mm}:${ss} / f ${Math.floor(cur)}`;
      scrub.value = String(Math.floor(cur));
      drawFrame(cur, Math.floor(cur));
    }

    function tick(ts) {
      if (!playing) return;
      if (lastTs) {
        cur += ((ts - lastTs) / 1000) * FPS;
        if (cur >= TOTAL_FRAMES) cur = 0;
      }
      lastTs = ts;
      updateUi();
      requestAnimationFrame(tick);
    }

    playBtn.onclick = () => {
      playing = !playing;
      playBtn.textContent = playing ? 'Pause' : 'Play';
      lastTs = 0;
      if (playing) requestAnimationFrame(tick);
    };
    scrub.oninput = () => {
      cur = Number(scrub.value);
      updateUi();
    };
    readyPromise.then(updateUi);
  }
})();
