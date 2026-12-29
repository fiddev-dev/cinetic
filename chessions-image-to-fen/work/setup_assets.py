import json
import os
import re
import subprocess
import urllib.request
from pathlib import Path
import numpy as np
from scipy.io import wavfile

PROJ = Path(r"D:\cinetic\chessions-image-to-fen")
FONTS_DIR = PROJ / "assets" / "fonts"
TTS_DIR = PROJ / "audio" / "tts"
CSS_PATH = PROJ / "work" / "gfonts.css"

TTS_URL = "http://localhost:20128/v1/audio/speech"
TTS_KEY = "sk-7f884e7d4b039847-c9ova7-2d1e0a08"
TTS_MODEL = "gemini/gemini-3.1-flash-tts-preview/Orus"

LINES = [
    ("01_hook", "See a brilliant position? Stop setting up pieces by hand."),
    ("02_input", "Drop a screenshot, a book diagram, or a real board photo into Chessions."),
    ("03_scan", "Lusquare locks all four corners, reads every square, and maps every piece."),
    ("04_fen", "In seconds, you get an exact FEN string and a playable digital board."),
    ("05_stockfish", "Jump straight into Stockfish analysis with one click."),
    ("06_outro", "Scan any board. Chessions."),
]


def download_fonts():
    css = CSS_PATH.read_text(encoding="utf-8")
    # Extract latin @font-face blocks
    blocks = re.findall(r"/\*\s*latin\s*\*/\s*@font-face\s*\{([^}]+)\}", css)
    local_rules = []
    for block in blocks:
        fam_m = re.search(r"font-family:\s*'([^']+)'", block)
        wt_m = re.search(r"font-weight:\s*(\d+)", block)
        url_m = re.search(r"url\((https://[^)]+\.woff2)\)", block)
        if not (fam_m and wt_m and url_m):
            continue
        fam, wt, url = fam_m.group(1), wt_m.group(1), url_m.group(1)
        fname = f"{fam.replace(' ', '')}-{wt}.woff2"
        dest = FONTS_DIR / fname
        if not dest.exists():
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=20) as r:
                dest.write_bytes(r.read())
        local_rules.append(
            f"@font-face {{\n"
            f"  font-family: '{fam}';\n"
            f"  font-style: normal;\n"
            f"  font-weight: {wt};\n"
            f"  src: url('assets/fonts/{fname}') format('woff2');\n"
            f"}}\n"
        )
    (PROJ / "fonts.css").write_text("\n".join(local_rules), encoding="utf-8")
    print(f"Downloaded {len(local_rules)} font faces to {FONTS_DIR}")


def generate_tts():
    manifest = []
    for slug, text in LINES:
        raw_path = TTS_DIR / f"{slug}_raw.wav"
        clean_path = TTS_DIR / f"{slug}.wav"
        if not raw_path.exists():
            payload = json.dumps({"model": TTS_MODEL, "input": text}).encode("utf-8")
            req = urllib.request.Request(
                TTS_URL,
                data=payload,
                headers={
                    "Content-Type": "application/json",
                    "Authorization": f"Bearer {TTS_KEY}",
                },
            )
            with urllib.request.urlopen(req, timeout=60) as r:
                raw_path.write_bytes(r.read())
            print(f"Fetched TTS: {slug} ({raw_path.stat().st_size} bytes)")

        # Convert to 48kHz mono float WAV via ffmpeg and trim leading/trailing silence softly
        tmp_48k = TTS_DIR / f"{slug}_48k.wav"
        subprocess.run(
            [
                "ffmpeg", "-y", "-v", "error",
                "-i", str(raw_path),
                "-ar", "48000", "-ac", "1",
                "-af", "highpass=f=70,afftdn=nr=6,loudnorm=I=-16:TP=-1.5:LRA=9",
                str(tmp_48k),
            ],
            check=True,
        )
        sr, data = wavfile.read(tmp_48k)
        if data.dtype == np.int16:
            sig = data.astype(np.float32) / 32768.0
        elif data.dtype == np.int32:
            sig = data.astype(np.float32) / 2147483648.0
        else:
            sig = data.astype(np.float32)

        # Find active speech bounds (-42 dB threshold)
        env = np.abs(sig)
        win = int(sr * 0.015)
        rms = np.sqrt(np.convolve(sig * sig, np.ones(win) / win, mode="same"))
        active = np.where(rms > 0.008)[0]
        if len(active) > 0:
            i0 = max(0, int(active[0]) - int(sr * 0.035))
            i1 = min(len(sig), int(active[-1]) + int(sr * 0.08))
            trimmed = sig[i0:i1].copy()
            # Apply 10ms fade-in and 25ms fade-out
            fi = min(int(sr * 0.010), len(trimmed))
            fo = min(int(sr * 0.025), len(trimmed))
            trimmed[:fi] *= np.linspace(0, 1, fi, dtype=np.float32)
            trimmed[-fo:] *= np.linspace(1, 0, fo, dtype=np.float32)
        else:
            trimmed = sig

        pcm16 = np.clip(trimmed * 32767.0, -32768, 32767).astype(np.int16)
        wavfile.write(clean_path, sr, pcm16)
        tmp_48k.unlink(missing_ok=True)
        dur = len(trimmed) / sr
        manifest.append({"slug": slug, "text": text, "duration": round(dur, 4), "file": str(clean_path)})
        print(f"  {slug}: {dur:.3f}s — \"{text}\"")

    (PROJ / "work" / "tts_manifest.json").write_text(
        json.dumps(manifest, indent=2), encoding="utf-8"
    )


if __name__ == "__main__":
    download_fonts()
    generate_tts()
