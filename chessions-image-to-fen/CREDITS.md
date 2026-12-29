# Credits & Material Notes — Chessions Image to FEN

## Brand & Product
- **Product:** Chessions — 3D Real Chess & Image to FEN Scanner (`https://chessions.online/image-to-fen`)
- **Brand Mark:** Official Bastion Rook App Icon (`bastion-rook-app-icon.svg`) fetched directly from `https://chessions.online/static/logo/bastion-rook-app-icon.svg`.
- **UI & Board Representation:** Measured vector reconstruction of the Chessions Image to FEN interface, Lusquare 1.0 4-corner perspective detection (`a1 → a8 → h8 → h1`), Split Result view, and Stockfish 17 analysis panel using a verified legal Italian/Fried-Liver tactical chess position (`r1bq1rk1/ppp2ppp/2np4/2b1p1N1/2B1P3/3P4/PPP2PPP/R1BQ1RK1 w - - 0 8`, best move `1. Bxf7+`).

## Typography
- **Inter** (Weights 400, 500, 600, 700) — Rasmus Andersson, SIL Open Font License 1.1 (`https://rsms.me/inter/`).
- **JetBrains Mono** (Weights 400, 500, 600) — JetBrains s.r.o., SIL Open Font License 1.1 (`https://www.jetbrains.com/lp/mono/`).

## Voiceover, Music & Sound Design
- **Narration (TTS):** Synthesized via user-provided local Gemini TTS endpoint (`gemini/gemini-3.1-flash-tts-preview/Orus`), denoised and leveled to broadcast standards.
- **Music Score (`audio/music/chessions_score.wav`):** Original minimal electronic underscore (120 BPM, D minor / F major) synthesized procedurally for this film in `work/build_audio.py`, dynamically ducked under voiceover.
- **Sound Effects (`audio/sfx/*.wav`):** Original dry tactile mechanical foley (camera shutter, wooden card/piece settle, precision corner locks, neural scan sweep, perspective unwarp, FEN rank ticks, UI button click) synthesized procedurally for this film in `work/build_audio.py`. No sound effects placed on the closing brand lockup.

## Production Tooling
- Directed, rendered frame-by-frame (1920 × 1080, 60 fps, 2× directional shutter samples, Rec.709 limited H.264 + 48 kHz stereo AAC), and verified using **Cinetic Studio 3.1** (`canvas_movie.py`, `stage.py`, `tempo.py`, `review.py`).
