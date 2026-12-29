# Credits & Material Notes — Chessions Video Templates

## Brand, Real Captures & Product Material
- **Product:** Chessions — Video Templates & Template Preview (`https://chessions.online/template`, `https://chessions.online/template-preview`)
- **Brand Mark:** Official Bastion Rook App Icon (`assets/chessions-logo.svg`) from `chessions.online`.
- **Real Live Screenshots (`assets/screenshots/*.png`, `assets/screenshots/cards/*.png`):** Authentic 2× Retina desktop captures (1440×900 CSS @ 2× = 2880×1800) taken directly from the live public pages `https://chessions.online/template` and `https://chessions.online/template-preview` (`UF4oCoiAt6rwfUMrtpIf`, `nbn8QovBsIfmhl7VD5xZ`, `EvZKGkUzlDZIuwyhZElF`).
- **Real Template Preview Footage (`assets/clips/*`):** Authentic animation frames extracted directly from the live Chessions preview streams (`e-t.webm`, `2puthonk.webm`, `phonk-TheMountain.webm`) and composited frame-by-frame into the live preview player viewport.
- **Studio Workflow Card (Beat 5B):** Clean UI representation illustrating the documented Chessions 3-step template workflow (*Choose Main Move → Apply Preset → Browser WebCodecs Export*).

## Typography
- **Inter** (Weights 400, 500, 600, 700) — Rasmus Andersson, SIL Open Font License 1.1 (`https://rsms.me/inter/`).
- **JetBrains Mono** (Weights 400, 500, 600) — JetBrains s.r.o., SIL Open Font License 1.1 (`https://www.jetbrains.com/lp/mono/`).

## Voiceover, Music & Sound Design
- **Narration (TTS):** Synthesized via user-specified local Gemini TTS endpoint (`gemini/gemini-3.1-flash-tts-preview/Orus`), denoised and leveled cleanly at 48 kHz.
- **Original Music Score (`audio/music/chessions_templates_score.wav`):** Original 112.5 BPM creator groove (A minor / Fmaj7 / Cmaj9 / G6 — warm electric keys, tight sub-bass, brushed rim pulse) synthesized procedurally for this film in `work/build_audio.py`, dynamically ducked (-7.8 dB) under voiceover, resolving cleanly into silence on the closing hold.
- **Sound Effects (`audio/sfx/*.wav`):** Original dry tactile studio foley (card ticks, optical mouse click, mechanical wipe snap, spec callout ticks, wooden piece tap, warm WebCodecs export confirm) synthesized procedurally in `work/build_audio.py`. Zero sound effects on the closing brand lockup.

## Production Tooling
- Directed, rendered frame-by-frame (1920×1080, 60 fps progressive, 2× directional shutter samples, Rec.709 limited H.264 + 48 kHz stereo AAC mastered to ~-14.5 LUFS / ≤ -1.2 dBTP), and audited using **Cinetic Studio 3.1** (`canvas_movie.py`, `review.py`).
