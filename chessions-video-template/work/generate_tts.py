import json
import subprocess
import urllib.request
from pathlib import Path
import numpy as np
from scipy.io import wavfile

PROJ = Path(r"D:\cinetic\chessions-video-template")
TTS_DIR = PROJ / "audio" / "tts"
WORK_DIR = PROJ / "work"
TTS_DIR.mkdir(parents=True, exist_ok=True)
WORK_DIR.mkdir(parents=True, exist_ok=True)

TTS_URL = "http://localhost:20128/v1/audio/speech"
TTS_KEY = "sk-7f884e7d4b039847-c9ova7-2d1e0a08"
TTS_MODEL = "gemini/gemini-3.1-flash-tts-preview/Orus"

LINES = [
    ("01_hook", "Great chess moves deserve great edits. Skip hours of manual keyframing."),
    ("02_gallery", "Open Chessions Video Templates and pick a ready-made style built for creators."),
    ("03_preview", "Every template packs its own board, pieces, camera motion, and brilliant move effects."),
    ("04_styles", "Switch between square reels and cinematic widescreen 3D in a single click."),
    ("05_workflow", "Pick your main move, hit Use Template, and export straight from your browser."),
    ("06_outro", "Turn your best moves into standout videos. Chessions."),
]


def main():
    manifest = []
    for slug, text in LINES:
        raw_path = TTS_DIR / f"{slug}_raw.mp3"
        clean_path = TTS_DIR / f"{slug}.wav"
        if not raw_path.exists() or raw_path.stat().st_size < 2000:
            payload = json.dumps({"model": TTS_MODEL, "input": text}).encode("utf-8")
            req = urllib.request.Request(
                TTS_URL,
                data=payload,
                headers={
                    "Content-Type": "application/json",
                    "Authorization": f"Bearer {TTS_KEY}",
                },
            )
            with urllib.request.urlopen(req, timeout=90) as r:
                raw_path.write_bytes(r.read())
            print(f"Fetched TTS: {slug} ({raw_path.stat().st_size} bytes)")

        tmp_48k = TTS_DIR / f"{slug}_48k.wav"
        subprocess.run(
            [
                "ffmpeg", "-y", "-v", "error",
                "-i", str(raw_path),
                "-ar", "48000", "-ac", "1",
                "-af", "highpass=f=75,afftdn=nr=5,loudnorm=I=-16:TP=-1.5:LRA=9",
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

        win = int(sr * 0.015)
        rms = np.sqrt(np.convolve(sig * sig, np.ones(win) / win, mode="same"))
        active = np.where(rms > 0.008)[0]
        if len(active) > 0:
            i0 = max(0, int(active[0]) - int(sr * 0.03))
            i1 = min(len(sig), int(active[-1]) + int(sr * 0.07))
            trimmed = sig[i0:i1].copy()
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
        manifest.append({
            "slug": slug,
            "text": text,
            "duration": round(dur, 4),
            "frames_60": int(round(dur * 60)),
            "file": str(clean_path),
        })
        print(f"  {slug}: {dur:.3f}s ({int(round(dur*60))} f) — \"{text}\"")

    (WORK_DIR / "tts_manifest.json").write_text(
        json.dumps(manifest, indent=2), encoding="utf-8"
    )
    print("TTS MANIFEST SAVED")


if __name__ == "__main__":
    main()
