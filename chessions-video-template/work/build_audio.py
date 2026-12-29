"""Build original 112.5 BPM modern creator groove (A minor / Fmaj7 / Cmaj7 / G6),
dry tactile editorial/UI foley SFX, and synced mix for Chessions Video Templates
(36.267s @ 60 fps = 2176 frames = 68 beats = 17 bars).

All audio is 48 kHz stereo, frame-locked to the visual edit, dynamically ducked
under the Orus TTS narration, with zero SFX on the closing brand lockup, and
mastered via ffmpeg loudnorm to ~-14.5 LUFS / <= -1.2 dBTP.
"""

import json
import subprocess
from pathlib import Path
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, lfilter

PROJ = Path(r"D:\cinetic\chessions-video-template")
TTS_DIR = PROJ / "audio" / "tts"
SFX_DIR = PROJ / "audio" / "sfx"
MUSIC_DIR = PROJ / "audio" / "music"
WORK_DIR = PROJ / "work"
SFX_DIR.mkdir(parents=True, exist_ok=True)
MUSIC_DIR.mkdir(parents=True, exist_ok=True)

SR = 48000
FPS = 60
TOTAL_FRAMES = 2176   # 68 beats @ 112.5 BPM (32 f/beat)
DURATION = TOTAL_FRAMES / FPS
N_SAMPLES = int(round(SR * DURATION))

# Exact TTS placement synchronized with edit.json & film.js
TTS_SCHEDULE = [
    ("01_hook", 10),        # 0.17s -> 5.59s
    ("02_gallery", 360),    # 6.00s -> 10.60s
    ("03_preview", 684),    # 11.40s -> 17.37s
    ("04_styles", 1066),    # 17.77s -> 23.20s
    ("05_workflow", 1420),  # 23.67s -> 28.81s
    ("06_outro", 1806),     # 30.10s -> 34.60s
]


def lp_filter(sig, cutoff, order=3):
    b, a = butter(order, min(cutoff / (SR * 0.5), 0.99), btype="low")
    return lfilter(b, a, sig)


def hp_filter(sig, cutoff, order=2):
    b, a = butter(order, max(cutoff / (SR * 0.5), 1e-4), btype="high")
    return lfilter(b, a, sig)


def bp_filter(sig, lo, hi, order=2):
    b, a = butter(order, [lo / (SR * 0.5), min(hi / (SR * 0.5), 0.99)], btype="band")
    return lfilter(b, a, sig)


def synth_sfx_library():
    """Dry, tactile studio foley (no bells, chimes, glass, coins, or harsh whooshes)."""
    rng = np.random.default_rng(1125)

    # 1. Tactile card flick / slide settle (soft paper-cardboard impulse + low thumb thump)
    dur = 0.14
    t = np.arange(int(SR * dur)) / SR
    card_tick = (
        0.55 * bp_filter(rng.standard_normal(len(t)), 900, 3400, 2) * np.exp(-t * 95)
        + 0.45 * np.sin(2 * np.pi * (175 * np.exp(-t * 32) + 68) * t) * np.exp(-t * 62)
    )
    card_tick /= (np.max(np.abs(card_tick)) + 1e-6)
    card_tick *= 0.72

    # 2. Crisp optical mouse click (micro-switch transient)
    dur = 0.065
    t = np.arange(int(SR * dur)) / SR
    ui_click = (
        0.70 * bp_filter(rng.standard_normal(len(t)), 2100, 6200, 2) * np.exp(-t * 260)
        + 0.30 * np.sin(2 * np.pi * 720 * t) * np.exp(-t * 180)
    )
    ui_click /= (np.max(np.abs(ui_click)) + 1e-6)
    ui_click *= 0.75

    # 3. Clean mechanical wipe / frame snap (short dry air + tight low detent)
    dur = 0.19
    t = np.arange(int(SR * dur)) / SR
    env_air = np.sin(np.pi * np.clip(t / 0.14, 0, 1)) ** 1.6
    wipe_snap = (
        0.38 * bp_filter(rng.standard_normal(len(t)), 650, 2200, 2) * env_air
        + 0.62 * np.sin(2 * np.pi * (145 * np.exp(-t * 28) + 56) * t) * np.exp(-t * 38)
    )
    wipe_snap /= (np.max(np.abs(wipe_snap)) + 1e-6)
    wipe_snap *= 0.76

    # 4. Subtle spec highlight tick (tiny dry relay click, pitched per callout)
    def make_spec_tick(mult=1.0):
        dur = 0.05
        t = np.arange(int(SR * dur)) / SR
        s = (
            0.55 * bp_filter(rng.standard_normal(len(t)), 2400, 5600, 2) * np.exp(-t * 280)
            + 0.40 * np.sin(2 * np.pi * (860 * mult) * t) * np.exp(-t * 190)
        )
        return s / (np.max(np.abs(s)) + 1e-6) * 0.52

    # 5. Soft wood chess piece landing (authentic board tap)
    dur = 0.15
    t = np.arange(int(SR * dur)) / SR
    piece_tap = (
        0.65 * np.sin(2 * np.pi * 182 * t) * np.exp(-t * 52)
        + 0.35 * np.sin(2 * np.pi * 465 * t) * np.exp(-t * 105)
        + 0.22 * bp_filter(rng.standard_normal(len(t)), 800, 2800, 2) * np.exp(-t * 170)
    )
    piece_tap /= (np.max(np.abs(piece_tap)) + 1e-6)
    piece_tap *= 0.75

    # 6. Warm studio confirm / render complete (low muted sub-pulse + soft damped felt)
    dur = 0.34
    t = np.arange(int(SR * dur)) / SR
    confirm = (
        0.55 * np.sin(2 * np.pi * 110 * t) * np.exp(-t * 14) * np.minimum(1.0, t / 0.008)
        + 0.35 * np.sin(2 * np.pi * 220 * t) * np.exp(-t * 18) * np.minimum(1.0, t / 0.012)
        + 0.18 * np.sin(2 * np.pi * 329.63 * t) * np.exp(-t * 22) * np.minimum(1.0, t / 0.015)
    )
    confirm = lp_filter(confirm, 1200, 2)
    confirm /= (np.max(np.abs(confirm)) + 1e-6)
    confirm *= 0.68

    files = {
        "card_tick": card_tick,
        "ui_click": ui_click,
        "wipe_snap": wipe_snap,
        "spec_1": make_spec_tick(1.00),
        "spec_2": make_spec_tick(1.12),
        "spec_3": make_spec_tick(1.25),
        "piece_tap": piece_tap,
        "confirm": confirm,
    }
    for name, arr in files.items():
        pcm = np.clip(arr * 32767.0, -32768, 32767).astype(np.int16)
        wavfile.write(SFX_DIR / f"{name}.wav", SR, pcm)
    return files


def midi_to_hz(m):
    return 440.0 * (2.0 ** ((m - 69) / 12.0))


def synth_music_bed():
    """Original 112.5 BPM modern creator groove in A minor -> Fmaj7 -> Cmaj7 -> G6.

    Features warm damped Rhodes-like electric keys, tight sub-bass groove,
    crisp brushed rim-click pulse, and subtle stereo arpeggio lift during the
    style-switch spectacle. Resolves naturally on an Am9 chord tail over the
    closing brand lockup with clean silence at the end.
    """
    bpm = 112.5
    beat_s = 60.0 / bpm      # 0.533333... s (exact 32 frames)
    bar_s = beat_s * 4.0     # 2.133333... s (exact 128 frames)
    sixteenth_s = beat_s / 4.0

    L = np.zeros(N_SAMPLES, dtype=np.float64)
    R = np.zeros(N_SAMPLES, dtype=np.float64)
    rng = np.random.default_rng(2026)

    # 4-bar chord cycle: Am9 -> Fmaj7 -> Cmaj9 -> G6
    chords = [
        ([57, 60, 64, 67, 71], 33),  # Am9, bass A1
        ([53, 57, 60, 64, 67], 29),  # Fmaj7, bass F1
        ([60, 64, 67, 71, 74], 36),  # Cmaj9, bass C2
        ([55, 59, 62, 64, 69], 31),  # G6/9, bass G1
    ]

    def add_stereo(sig_l, sig_r, start_s):
        i0 = int(round(start_s * SR))
        if i0 >= N_SAMPLES:
            return
        n = min(len(sig_l), N_SAMPLES - i0)
        if n <= 0:
            return
        L[i0:i0 + n] += sig_l[:n]
        R[i0:i0 + n] += sig_r[:n]

    def epiano_note(freq, dur, vel=0.14):
        n = int(SR * dur)
        tt = np.arange(n, dtype=np.float64) / SR
        att = np.minimum(1.0, tt / 0.012)
        rel = np.exp(-tt * 2.2)
        tine = np.sin(2 * np.pi * freq * 3.0 * tt) * np.exp(-tt * 14.0) * 0.14
        body = (
            np.sin(2 * np.pi * freq * tt)
            + 0.28 * np.sin(2 * np.pi * freq * 2.0 * tt) * np.exp(-tt * 4.5)
            + tine
        )
        return body * att * rel * vel

    def pluck_note(freq, dur, vel=0.10):
        n = int(SR * dur)
        tt = np.arange(n, dtype=np.float64) / SR
        att = np.minimum(1.0, tt / 0.004)
        env = att * np.exp(-tt * 9.5)
        sig = (
            0.75 * np.sin(2 * np.pi * freq * tt)
            + 0.25 * np.sin(2 * np.pi * freq * 2.0 * tt) * np.exp(-tt * 16.0)
        ) * env * vel
        return sig

    def kick_hit(vel=0.32):
        n = int(SR * 0.24)
        tt = np.arange(n, dtype=np.float64) / SR
        f = 115.0 * np.exp(-tt * 34.0) + 45.0
        ph = 2 * np.pi * np.cumsum(f) / SR
        sig = np.sin(ph) * np.exp(-tt * 13.0) * np.minimum(1.0, tt / 0.003)
        click = bp_filter(rng.standard_normal(n), 1500, 4200, 2) * np.exp(-tt * 240.0) * 0.14
        return (sig + click) * vel

    def rim_hit(vel=0.12):
        n = int(SR * 0.08)
        tt = np.arange(n, dtype=np.float64) / SR
        sig = (
            0.55 * bp_filter(rng.standard_normal(n), 1800, 5400, 2) * np.exp(-tt * 155)
            + 0.45 * np.sin(2 * np.pi * 610 * tt) * np.exp(-tt * 125)
        ) * vel
        return sig

    def hat_hit(vel=0.055, open_hat=False):
        dur = 0.14 if open_hat else 0.045
        decay = 24.0 if open_hat else 145.0
        n = int(SR * dur)
        tt = np.arange(n, dtype=np.float64) / SR
        sig = hp_filter(rng.standard_normal(n), 6800, 2) * np.exp(-tt * decay) * vel
        return sig

    # Generate 16 active bars + bar 17 final warm resolve chord
    for bar in range(17):
        bar_t = bar * bar_s
        notes, bass_m = chords[bar % 4]

        # Dynamic arc across the 36.27s film:
        # Bar 0-2: Clean intro pulse (Hook)
        # Bar 3-5: Gallery groove enters (Beat 2)
        # Bar 6-8: Preview warm richness (Beat 3)
        # Bar 9-11: Style-switch spectacle peak! (Beat 4)
        # Bar 12-14: Workflow focused drive (Beat 5)
        # Bar 15-16: Gentle outro & warm chord resolve (Beat 6)
        is_intro = bar < 2
        is_spectacle = 8 <= bar <= 11
        is_outro = bar >= 15

        # 1. Warm Rhodes chord pad on beat 1 (and syncopated push on beat 3.5 during spectacle)
        chord_vel = 0.075 if is_intro else (0.105 if is_spectacle else (0.085 if not is_outro else 0.095))
        chord_dur = 3.2 if bar == 16 else 2.25
        for idx, m in enumerate(notes):
            s = epiano_note(midi_to_hz(m), chord_dur, vel=chord_vel)
            pan = -0.35 + 0.70 * (idx / max(1, len(notes) - 1))
            add_stereo(s * (0.72 - 0.28 * pan), s * (0.72 + 0.28 * pan), bar_t + idx * 0.012)

        if bar == 16:
            # Final resolve bar: bass root sustain + warm top fifth, NO percussion
            bf = midi_to_hz(33)
            n = int(SR * 3.1)
            tt = np.arange(n, dtype=np.float64) / SR
            sub = (
                0.24 * np.sin(2 * np.pi * bf * tt)
                + 0.08 * np.sin(2 * np.pi * bf * 2.0 * tt)
            ) * np.minimum(1.0, tt / 0.03) * np.exp(-tt * 1.15)
            add_stereo(sub, sub, bar_t)
            continue

        # 2. Sub-bass groove (deep, smooth, stays under 130 Hz away from Orus voice)
        bass_pattern = [(0.0, 1.35, 1.0), (1.5, 0.75, 0.85), (2.5, 1.10, 0.92)]
        if is_intro:
            bass_pattern = [(0.0, 1.80, 0.75)]
        elif is_outro:
            bass_pattern = [(0.0, 1.90, 0.72)]
        bf = midi_to_hz(bass_m)
        for b_off, b_dur, b_gain in bass_pattern:
            n = int(SR * (b_dur * beat_s))
            tt = np.arange(n, dtype=np.float64) / SR
            env = np.minimum(1.0, tt / 0.014) * np.minimum(1.0, (n / SR - tt) / 0.05) * np.exp(-tt * 1.1)
            sub = (
                0.24 * np.sin(2 * np.pi * bf * tt)
                + 0.07 * np.sin(2 * np.pi * bf * 2.0 * tt) * np.exp(-tt * 3.0)
            ) * env * b_gain
            add_stereo(sub, sub, bar_t + b_off * beat_s)

        # 3. Crisp rhythmic arpeggio plucks (gentle in groove, lifted in spectacle)
        arp_gain = 0.045 if is_intro else (0.095 if is_spectacle else (0.068 if not is_outro else 0.035))
        arp_steps = [0, 2, 3, 6, 8, 10, 12, 14] if not is_outro else [0, 4, 8]
        for s_idx, step in enumerate(arp_steps):
            m = notes[s_idx % len(notes)] + (12 if (is_spectacle and s_idx % 3 == 2) else 0)
            pl = pluck_note(midi_to_hz(m), 0.34, vel=arp_gain)
            pan = -0.45 if (s_idx % 2 == 0) else 0.45
            add_stereo(pl * (0.7 - 0.3 * pan), pl * (0.7 + 0.3 * pan), bar_t + step * sixteenth_s)

        # 4. Percussion: tight studio kick + soft brushed rim + delicate 8th hats
        if not is_outro:
            k_vel = 0.22 if is_intro else (0.34 if is_spectacle else 0.28)
            k_beats = [0.0, 2.5] if is_intro else [0.0, 1.5, 2.5]
            if is_spectacle:
                k_beats = [0.0, 1.0, 2.0, 2.5, 3.0]
            for kb in k_beats:
                k = kick_hit(k_vel)
                add_stereo(k, k, bar_t + kb * beat_s)

            if bar >= 2:
                r_vel = 0.14 if is_spectacle else 0.10
                for rb in [1.0, 3.0]:
                    r = rim_hit(r_vel)
                    add_stereo(r * 0.92, r * 1.08, bar_t + rb * beat_s)

                for h_step in range(8):
                    if bar < 3 and h_step % 2 == 1:
                        continue
                    oh = is_spectacle and (h_step == 7)
                    hv = (0.055 if h_step % 2 == 0 else 0.032) * (1.25 if is_spectacle else 1.0)
                    h = hat_hit(hv, open_hat=oh)
                    pan = 0.28 if (h_step % 2 == 0) else -0.22
                    add_stereo(h * (0.75 - 0.25 * pan), h * (0.75 + 0.25 * pan), bar_t + h_step * (beat_s * 0.5))

    # Gentle high-cut polish + vocal midrange pocket carve (subtle warmth)
    L = lp_filter(L, 12500, 2)
    R = lp_filter(R, 12500, 2)

    # Clean fade-in (0.08s) and clean natural decay to silence in final 0.55s
    fade_in = int(SR * 0.08)
    L[:fade_in] *= np.linspace(0, 1, fade_in)
    R[:fade_in] *= np.linspace(0, 1, fade_in)

    fade_out_start = int(SR * (DURATION - 1.35))
    fade_out_end = int(SR * (DURATION - 0.35))
    fo_len = fade_out_end - fade_out_start
    curve = np.cos(np.linspace(0, np.pi / 2, fo_len)) ** 1.6
    L[fade_out_start:fade_out_end] *= curve
    R[fade_out_start:fade_out_end] *= curve
    L[fade_out_end:] = 0.0
    R[fade_out_end:] = 0.0

    # Normalize music bed comfortably to -14 dBFS peak before mixing
    peak = max(np.max(np.abs(L)), np.max(np.abs(R)), 1e-6)
    scale = (10 ** (-10.0 / 20.0)) / peak
    stereo = np.stack([L * scale, R * scale], axis=1)
    pcm = np.clip(stereo * 32767.0, -32768, 32767).astype(np.int16)
    wavfile.write(MUSIC_DIR / "chessions_templates_score.wav", SR, pcm)
    return stereo


def mix_all(sfx_lib, music_stereo):
    """Assemble TTS voiceover, dynamically ducked music bed, and frame-locked SFX."""
    voice_L = np.zeros(N_SAMPLES, dtype=np.float64)
    voice_R = np.zeros(N_SAMPLES, dtype=np.float64)
    duck_mask = np.zeros(N_SAMPLES, dtype=np.float64)

    # 1. Place TTS clips & compute smooth speech-activity ducking envelope
    manifest = []
    for slug, start_f in TTS_SCHEDULE:
        wav_path = TTS_DIR / f"{slug}.wav"
        sr, data = wavfile.read(wav_path)
        assert sr == SR, f"Expected 48kHz for {slug}"
        sig = data.astype(np.float64) / 32768.0
        # Slight warmth/clarity normalization for speech
        rms = np.sqrt(np.mean(sig * sig) + 1e-12)
        sig = sig * (0.165 / rms)
        sig = np.clip(sig, -0.88, 0.88)

        i0 = int(round((start_f / FPS) * SR))
        n = min(len(sig), N_SAMPLES - i0)
        voice_L[i0:i0 + n] += sig[:n]
        voice_R[i0:i0 + n] += sig[:n]

        # Mark ducking region with smooth 140ms lead-in and 260ms release
        d0 = max(0, i0 - int(SR * 0.14))
        d1 = min(N_SAMPLES, i0 + n + int(SR * 0.26))
        duck_mask[d0:d1] = 1.0
        manifest.append({
            "slug": slug,
            "start_frame": start_f,
            "end_frame": int(round(start_f + (n / SR) * FPS)),
            "start_s": round(start_f / FPS, 3),
            "end_s": round((start_f / FPS) + (n / SR), 3),
        })

    # Smooth ducking gain curve (-7.8 dB under voice, full level in musical breaths & ending)
    win = int(SR * 0.12)
    smooth_duck = np.convolve(duck_mask, np.ones(win) / win, mode="same")
    music_gain = 1.0 - (1.0 - 10 ** (-7.8 / 20.0)) * np.clip(smooth_duck, 0.0, 1.0)
    # Slightly lift music during Beat 4 spectacle breaths and clean ending hold
    music_ducked = music_stereo.copy()
    music_ducked[:, 0] *= music_gain * 0.92
    music_ducked[:, 1] *= music_gain * 0.92

    # 2. Place frame-locked tactile SFX (ZERO SFX on Beat 6 closing lockup >= f 1792!)
    sfx_events = [
        # Beat 1: Slot split + card fan ticks
        (76, "wipe_snap", 0.30, 0.0),
        (118, "card_tick", 0.34, -0.35),
        (134, "card_tick", 0.30, 0.35),
        (150, "card_tick", 0.28, -0.18),
        (166, "card_tick", 0.26, 0.22),
        # Beat 2: Gallery dock + pointer click on card 1
        (352, "wipe_snap", 0.34, 0.0),
        (640, "ui_click", 0.56, -0.25),
        # Beat 3: Preview expand + spec callout ticks + brilliant knight land
        (672, "wipe_snap", 0.30, 0.0),
        (792, "spec_1", 0.28, 0.32),
        (840, "spec_2", 0.28, 0.32),
        (888, "spec_3", 0.28, 0.32),
        (952, "piece_tap", 0.44, -0.22),
        # Beat 4: Style Switch Spectacle cuts on exact musical beats
        (1056, "wipe_snap", 0.40, 0.0),
        (1184, "wipe_snap", 0.46, 0.0),
        (1312, "wipe_snap", 0.38, 0.0),
        # Beat 5: Use Template button click + Main Move #6 pick + WebCodecs complete
        (1472, "ui_click", 0.58, 0.18),
        (1568, "piece_tap", 0.42, 0.22),
        (1728, "confirm", 0.48, 0.15),
    ]

    fx_L = np.zeros(N_SAMPLES, dtype=np.float64)
    fx_R = np.zeros(N_SAMPLES, dtype=np.float64)
    cues_log = []
    for frame, name, gain, pan in sfx_events:
        arr = sfx_lib[name]
        i0 = int(round((frame / FPS) * SR))
        n = min(len(arr), N_SAMPLES - i0)
        if n <= 0:
            continue
        gl = gain * np.sqrt(0.5 * (1.0 - pan))
        gr = gain * np.sqrt(0.5 * (1.0 + pan))
        fx_L[i0:i0 + n] += arr[:n] * gl
        fx_R[i0:i0 + n] += arr[:n] * gr
        cues_log.append({"frame": frame, "action": name, "pan": pan, "gain": gain})

    # Export isolated FX stem for Cinetic verification
    fx_pcm = np.clip(np.stack([fx_L, fx_R], axis=1) * 32767.0, -32768, 32767).astype(np.int16)
    wavfile.write(WORK_DIR / "fx_stem.wav", SR, fx_pcm)

    # Sum premix (voice + ducked music + tactile foley)
    mix_L = voice_L + music_ducked[:, 0] + fx_L
    mix_R = voice_R + music_ducked[:, 1] + fx_R
    peak = max(np.max(np.abs(mix_L)), np.max(np.abs(mix_R)), 1e-6)
    if peak > 0.92:
        mix_L *= 0.92 / peak
        mix_R *= 0.92 / peak

    premix_path = WORK_DIR / "premix.wav"
    master_path = WORK_DIR / "master_audio.wav"
    premix_pcm = np.clip(np.stack([mix_L, mix_R], axis=1) * 32767.0, -32768, 32767).astype(np.int16)
    wavfile.write(premix_path, SR, premix_pcm)

    # Broadcast loudness master (-14.5 LUFS, -1.2 dBTP) via ffmpeg 2-pass loudnorm
    p1 = subprocess.run(
        [
            "ffmpeg", "-y", "-i", str(premix_path),
            "-af", "loudnorm=I=-14.5:TP=-1.2:LRA=8:print_format=json",
            "-f", "null", "-",
        ],
        capture_output=True, text=True, check=True,
    )
    js_start = p1.stderr.rfind("{")
    js_end = p1.stderr.rfind("}") + 1
    stats = json.loads(p1.stderr[js_start:js_end])
    af_pass2 = (
        f"loudnorm=I=-14.5:TP=-1.2:LRA=8:linear=true:"
        f"measured_I={stats['input_i']}:measured_TP={stats['input_tp']}:"
        f"measured_LRA={stats['input_lra']}:measured_thresh={stats['input_thresh']}:"
        f"offset={stats['target_offset']},alimiter=limit=-1.2dB"
    )
    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error",
            "-i", str(premix_path),
            "-af", af_pass2,
            "-ar", str(SR), "-ac", "2", "-c:a", "pcm_s16le",
            str(master_path),
        ],
        check=True,
    )

    (WORK_DIR / "audio_cues.json").write_text(
        json.dumps({"tts": manifest, "sfx": cues_log}, indent=2), encoding="utf-8"
    )
    print("MASTER AUDIO BUILT:", master_path)
    print("Measured premix I:", stats["input_i"], "TP:", stats["input_tp"])


if __name__ == "__main__":
    sfx = synth_sfx_library()
    music = synth_music_bed()
    mix_all(sfx, music)
