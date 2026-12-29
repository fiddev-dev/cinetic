"""Build original minimal electronic score, tactile foley SFX, and synced mix
for the Chessions Image-to-FEN 30-second feature film (60 fps, 120 BPM).

All sounds are generated deterministically at 48 kHz stereo, placed on exact
timeline frames matching the visual edit, ducked cleanly under the Orus TTS
narration, and mastered via ffmpeg loudnorm to ~-14.5 LUFS / <= -1.2 dBTP.
"""

import json
import subprocess
from pathlib import Path
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, filtfilt, lfilter

PROJ = Path(r"D:\cinetic\chessions-image-to-fen")
TTS_DIR = PROJ / "audio" / "tts"
SFX_DIR = PROJ / "audio" / "sfx"
MUSIC_DIR = PROJ / "audio" / "music"
WORK_DIR = PROJ / "work"

SR = 48000
FPS = 60
DURATION = 30.0
N_SAMPLES = int(SR * DURATION)

# Exact frame placements matching Film timeline (120 BPM = 30 frames/beat)
TTS_SCHEDULE = [
    ("01_hook", 9),         # 0.15s -> 4.05s
    ("02_input", 279),      # 4.65s -> 9.59s
    ("03_scan", 594),       # 9.90s -> 15.76s
    ("04_fen", 969),        # 16.15s -> 21.39s
    ("05_stockfish", 1314), # 21.90s -> 25.32s
    ("06_outro", 1560),     # 26.00s -> 28.78s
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
    """Synthesize dry, tactile, studio-grade foley SFX (no cheesy bells/chimes/whooshes)."""
    rng = np.random.default_rng(42)

    # 1. Mechanical camera shutter click (two-stage crisp curtain + mirror body)
    dur = 0.22
    t = np.arange(int(SR * dur)) / SR
    n1 = rng.standard_normal(len(t))
    c1 = bp_filter(n1, 1400, 6500, 2) * np.exp(-t * 140)
    body1 = np.sin(2 * np.pi * (210 * np.exp(-t * 45) + 85) * t) * np.exp(-t * 70)
    # Second curtain at 38ms
    t2 = np.maximum(0.0, t - 0.038)
    mask2 = (t >= 0.038).astype(np.float32)
    c2 = bp_filter(rng.standard_normal(len(t)), 1800, 7200, 2) * np.exp(-t2 * 165) * mask2 * 0.75
    shutter = 0.55 * c1 + 0.35 * body1 + 0.45 * c2
    shutter = shutter / (np.max(np.abs(shutter)) + 1e-6) * 0.85

    # 2. Soft wooden chess piece / card settle thud (tactile wood resonance)
    dur = 0.16
    t = np.arange(int(SR * dur)) / SR
    wood = (
        0.65 * np.sin(2 * np.pi * 165 * t) * np.exp(-t * 48)
        + 0.35 * np.sin(2 * np.pi * 430 * t) * np.exp(-t * 95)
        + 0.25 * bp_filter(rng.standard_normal(len(t)), 700, 2400, 2) * np.exp(-t * 150)
    )
    wood = wood / (np.max(np.abs(wood)) + 1e-6) * 0.80

    # 3. Precision corner lock tick (crisp dry optical reticle click, subtle harmonic)
    def make_lock_tick(pitch_mult=1.0):
        dur = 0.09
        t = np.arange(int(SR * dur)) / SR
        sig = (
            0.55 * np.sin(2 * np.pi * (920 * pitch_mult) * t) * np.exp(-t * 95)
            + 0.30 * np.sin(2 * np.pi * (1840 * pitch_mult) * t) * np.exp(-t * 140)
            + 0.35 * bp_filter(rng.standard_normal(len(t)), 2400, 6200, 2) * np.exp(-t * 210)
        )
        return sig / (np.max(np.abs(sig)) + 1e-6) * 0.65

    # 4. Crisp UI button click (mouse tactile switch)
    dur = 0.07
    t = np.arange(int(SR * dur)) / SR
    click = (
        0.65 * bp_filter(rng.standard_normal(len(t)), 1900, 5800, 2) * np.exp(-t * 240)
        + 0.35 * np.sin(2 * np.pi * 640 * t) * np.exp(-t * 160)
    )
    click = click / (np.max(np.abs(click)) + 1e-6) * 0.72

    # 5. Subtle scan bed (soft filtered air + low harmonic hum during 8x8 scan)
    dur = 2.20
    t = np.arange(int(SR * dur)) / SR
    env = np.minimum(1.0, t / 0.18) * np.minimum(1.0, (dur - t) / 0.25)
    freq = 190.0 + 75.0 * (t / dur)
    phase = 2 * np.pi * np.cumsum(freq) / SR
    scan = (
        0.30 * np.sin(phase)
        + 0.12 * np.sin(2 * phase)
        + 0.18 * bp_filter(rng.standard_normal(len(t)), 900, 2600, 2)
    ) * env
    scan = scan / (np.max(np.abs(scan)) + 1e-6) * 0.32

    # 6. Soft data-rank tick (tiny dry mechanical relay for FEN rank sync)
    dur = 0.045
    t = np.arange(int(SR * dur)) / SR
    rank_tick = (
        0.55 * bp_filter(rng.standard_normal(len(t)), 2200, 5200, 2) * np.exp(-t * 260)
        + 0.30 * np.sin(2 * np.pi * 1180 * t) * np.exp(-t * 170)
    )
    rank_tick = rank_tick / (np.max(np.abs(rank_tick)) + 1e-6) * 0.50

    # 7. Unwarp resolve (subtle warm sub-thump + soft air settle)
    dur = 0.45
    t = np.arange(int(SR * dur)) / SR
    f_sweep = 125 * np.exp(-t * 6.5) + 52
    ph = 2 * np.pi * np.cumsum(f_sweep) / SR
    unwarp = (
        0.65 * np.sin(ph) * np.exp(-t * 7.5) * np.minimum(1.0, t / 0.015)
        + 0.22 * lp_filter(rng.standard_normal(len(t)), 900, 2) * np.exp(-t * 10.0)
    )
    unwarp = unwarp / (np.max(np.abs(unwarp)) + 1e-6) * 0.72

    files = {
        "shutter": shutter,
        "wood": wood,
        "lock_1": make_lock_tick(1.00),
        "lock_2": make_lock_tick(1.09),
        "lock_3": make_lock_tick(1.18),
        "lock_4": make_lock_tick(1.33),
        "click": click,
        "scan": scan,
        "rank_tick": rank_tick,
        "unwarp": unwarp,
    }
    for name, arr in files.items():
        pcm = np.clip(arr * 32767.0, -32768, 32767).astype(np.int16)
        wavfile.write(SFX_DIR / f"{name}.wav", SR, pcm)
    return files


def synth_music_bed():
    """Original minimal modern-tech electronic underscore at 120 BPM (D minor / F major).

    Clean, restrained, warm felt-pluck arpeggio + deep pulse bass + soft brushed hi-hat
    texture that supports voiceover without ever fighting midrange speech intelligibility.
    Builds gently into the 4-corner scan spectacle, peaks warmly at Stockfish, and
    resolves cleanly on a final Fmaj9 / Dm9 chord tail with zero abrupt cuts.
    """
    t = np.arange(N_SAMPLES, dtype=np.float64) / SR
    bpm = 120.0
    beat_s = 60.0 / bpm       # 0.50s
    step_s = beat_s / 2.0     # 0.25s (8th notes)

    left = np.zeros(N_SAMPLES, dtype=np.float64)
    right = np.zeros(N_SAMPLES, dtype=np.float64)

    # Chord progression (2 bars = 4.0s per chord): Dm9 -> Bbmaj7 -> Fmaj9 -> C6/9
    # Frequencies in Hz
    chords = [
        {"bass": 73.42, "pad": [293.66, 349.23, 440.00, 523.25, 659.25], "arp": [293.66, 440.00, 523.25, 659.25, 523.25, 440.00, 349.23, 440.00]},
        {"bass": 58.27, "pad": [233.08, 349.23, 440.00, 523.25, 587.33], "arp": [233.08, 349.23, 440.00, 587.33, 440.00, 349.23, 293.66, 349.23]},
        {"bass": 87.31, "pad": [261.63, 349.23, 440.00, 523.25, 659.25], "arp": [261.63, 349.23, 523.25, 659.25, 523.25, 440.00, 349.23, 440.00]},
        {"bass": 65.41, "pad": [261.63, 329.63, 392.00, 440.00, 587.33], "arp": [261.63, 392.00, 440.00, 587.33, 440.00, 392.00, 329.63, 392.00]},
    ]

    def add_stereo(start_s, sig_l, sig_r):
        i0 = int(round(start_s * SR))
        if i0 >= N_SAMPLES:
            return
        n = min(len(sig_l), N_SAMPLES - i0)
        if n > 0:
            left[i0 : i0 + n] += sig_l[:n]
            right[i0 : i0 + n] += sig_r[:n]

    # 1. Warm muted felt-synth pulse (8th notes) from 0.25s to 26.25s
    rng = np.random.default_rng(108)
    n_steps = int(26.5 / step_s)
    for step in range(n_steps):
        st = step * step_s
        if st < 0.24:
            continue
        bar = int(st // 2.0)
        chord_idx = (bar // 2) % len(chords)
        chord = chords[chord_idx]
        freq = chord["arp"][step % len(chord["arp"])]

        # Section dynamics
        if st < 4.5:
            amp = 0.085 * min(1.0, (st - 0.24) / 1.2)
            bright = 1.0
        elif st < 9.75:
            amp = 0.115
            bright = 1.25
        elif st < 16.0:
            amp = 0.145  # Spectacle lift
            bright = 1.55
        elif st < 21.75:
            amp = 0.125
            bright = 1.35
        elif st < 25.75:
            amp = 0.140  # Stockfish payoff
            bright = 1.50
        else:
            amp = 0.070 * max(0.0, 1.0 - (st - 25.75) / 1.0)
            bright = 0.9

        accent = 1.18 if (step % 4 == 0) else (0.78 if step % 2 == 1 else 0.95)
        dur = 0.34
        tt = np.arange(int(SR * dur)) / SR
        env = np.minimum(1.0, tt / 0.005) * np.exp(-tt * 7.8)
        tone = (
            0.70 * np.sin(2 * np.pi * freq * tt)
            + 0.22 * bright * np.sin(2 * np.pi * freq * 2.0 * tt) * np.exp(-tt * 14.0)
            + 0.08 * bright * np.sin(2 * np.pi * freq * 3.0 * tt) * np.exp(-tt * 22.0)
        ) * env * amp * accent

        pan = 0.28 * np.sin(step * 0.9)
        gl = np.cos((pan + 1) * np.pi / 4)
        gr = np.sin((pan + 1) * np.pi / 4)
        add_stereo(st, tone * gl, tone * gr)

    # 2. Deep warm sub-bass pulses on beat 1 & beat 2.5 (from 4.5s to 25.5s)
    for beat in range(int(26.0 / beat_s)):
        bt = beat * beat_s
        if bt < 4.5 or bt >= 25.5:
            continue
        if beat % 4 not in (0, 2):
            continue
        bar = int(bt // 2.0)
        chord = chords[(bar // 2) % len(chords)]
        f0 = chord["bass"]
        dur = 0.92 if (beat % 4 == 0) else 0.55
        tt = np.arange(int(SR * dur)) / SR
        env = np.minimum(1.0, tt / 0.012) * np.exp(-tt * 3.2)
        amp = 0.20 if (9.75 <= bt < 25.5) else 0.14
        sub = (0.82 * np.sin(2 * np.pi * f0 * tt) + 0.18 * np.sin(2 * np.pi * 2 * f0 * tt) * np.exp(-tt * 6)) * env * amp
        add_stereo(bt, sub, sub)

    # 3. Soft tactile kick + brushed shaker rhythm (enters cleanly at 4.5s, lifts at 9.75s)
    for step in range(int(25.75 / step_s)):
        st = step * step_s
        if st < 4.5:
            continue
        # Soft muted kick on beats 1 and 3 (every 4 8th-notes)
        if step % 4 == 0:
            dur = 0.16
            tt = np.arange(int(SR * dur)) / SR
            fk = 98 * np.exp(-tt * 28) + 46
            ph = 2 * np.pi * np.cumsum(fk) / SR
            kick_amp = 0.17 if (9.75 <= st < 25.5) else 0.11
            kick = np.sin(ph) * np.exp(-tt * 22) * np.minimum(1.0, tt / 0.003) * kick_amp
            add_stereo(st, kick, kick)
        # Subtle dry rim / shaker tick on off-beats during Scan & Split & Stockfish
        if st >= 9.75 and step % 2 == 1:
            dur = 0.055
            tt = np.arange(int(SR * dur)) / SR
            hat = bp_filter(rng.standard_normal(len(tt)), 5200, 10500, 2) * np.exp(-tt * 110) * 0.045
            pan = -0.25 if (step % 4 == 1) else 0.25
            add_stereo(st, hat * (1 - pan) * 0.5, hat * (1 + pan) * 0.5)

    # 4. Warm airy pad swells per chord + clean resolving Fmaj9 ending chord (25.75s -> 29.8s)
    for idx in range(7):
        start_s = idx * 4.0
        if start_s >= 25.75:
            break
        chord = chords[idx % len(chords)]
        dur = min(4.3, 26.2 - start_s)
        tt = np.arange(int(SR * dur)) / SR
        env = np.minimum(1.0, tt / 0.65) * np.minimum(1.0, (dur - tt) / 0.85)
        pad_l = np.zeros_like(tt)
        pad_r = np.zeros_like(tt)
        for k, f in enumerate(chord["pad"]):
            det = 1.0 + (0.0018 if k % 2 == 0 else -0.0018)
            pad_l += np.sin(2 * np.pi * f * tt) * 0.022
            pad_r += np.sin(2 * np.pi * f * det * tt) * 0.022
        add_stereo(start_s, pad_l * env, pad_r * env)

    # Clean resolving final chord at 25.75s (rings out peacefully into silence by 29.85s)
    end_dur = 4.10
    tt = np.arange(int(SR * end_dur)) / SR
    env_end = np.minimum(1.0, tt / 0.08) * np.exp(-tt * 1.15) * np.minimum(1.0, (end_dur - tt) / 0.45)
    final_notes = [87.31, 174.61, 261.63, 329.63, 392.00, 523.25]  # Fmaj9
    fl = np.zeros_like(tt)
    fr = np.zeros_like(tt)
    for k, f in enumerate(final_notes):
        w = 0.085 if k == 0 else 0.036
        det = 1.0 + (0.0015 if k % 2 else -0.0015)
        fl += np.sin(2 * np.pi * f * tt) * w
        fr += np.sin(2 * np.pi * f * det * tt) * w
    add_stereo(25.75, fl * env_end, fr * env_end)

    # Gentle master EQ on music bed: dip 1.2k-3.5k slightly so voice sits cleanly on top
    left = lp_filter(left, 9500, 2)
    right = lp_filter(right, 9500, 2)
    left = hp_filter(left, 34, 2)
    right = hp_filter(right, 34, 2)

    stereo = np.stack([left, right], axis=1)
    peak = np.max(np.abs(stereo)) + 1e-6
    stereo = stereo / peak * 0.55

    pcm = np.clip(stereo * 32767.0, -32768, 32767).astype(np.int16)
    wavfile.write(MUSIC_DIR / "chessions_score.wav", SR, pcm)
    return stereo


def mix_all():
    sfx = synth_sfx_library()
    bed = synth_music_bed()  # (N_SAMPLES, 2)

    voice = np.zeros((N_SAMPLES, 2), dtype=np.float64)
    voice_env_raw = np.zeros(N_SAMPLES, dtype=np.float64)

    cue_log = []

    # Place TTS narration segments
    for slug, start_frame in TTS_SCHEDULE:
        sr_t, data = wavfile.read(TTS_DIR / f"{slug}.wav")
        assert sr_t == SR
        sig = data.astype(np.float64) / 32768.0
        i0 = int(round(start_frame / FPS * SR))
        n = min(len(sig), N_SAMPLES - i0)
        voice[i0 : i0 + n, 0] += sig[:n] * 0.92
        voice[i0 : i0 + n, 1] += sig[:n] * 0.92
        voice_env_raw[i0 : i0 + n] = np.maximum(voice_env_raw[i0 : i0 + n], np.abs(sig[:n]))
        cue_log.append({"frame": start_frame, "action": f"TTS {slug}"})

    # Smooth voice ducking envelope (duck music by ~6.5 dB when Orus speaks)
    win = int(SR * 0.14)
    smooth_v = np.convolve(voice_env_raw, np.ones(win) / win, mode="same")
    duck_amount = np.clip(smooth_v / 0.045, 0.0, 1.0)
    # 0 -> gain 1.0, 1 -> gain 0.44 (-7.1 dB)
    bed_gain = 1.0 - 0.56 * duck_amount
    bed_ducked = bed * bed_gain[:, None] * 0.58

    # Place foley SFX exactly on visual frames (zero SFX on closing lockup!)
    fx_track = np.zeros((N_SAMPLES, 2), dtype=np.float64)

    def place_fx(name, frame, gain=0.45, pan=0.0, label=""):
        arr = sfx[name]
        i0 = int(round(frame / FPS * SR))
        n = min(len(arr), N_SAMPLES - i0)
        if n <= 0:
            return
        gl = np.cos((pan + 1) * np.pi / 4) * gain
        gr = np.sin((pan + 1) * np.pi / 4) * gain
        fx_track[i0 : i0 + n, 0] += arr[:n] * gl
        fx_track[i0 : i0 + n, 1] += arr[:n] * gr
        cue_log.append({"frame": frame, "action": label or name})

    # Scene 1: Shutter capture on 3D wooden board photo
    place_fx("shutter", 180, gain=0.46, pan=0.0, label="Camera shutter snap")
    # Scene 2: Passing input cards settle + Real Board drop + Detect click
    place_fx("wood", 300, gain=0.22, pan=-0.25, label="2D screenshot card")
    place_fx("wood", 372, gain=0.22, pan=0.0, label="Book diagram card")
    place_fx("wood", 444, gain=0.34, pan=0.10, label="Real 3D board lands")
    place_fx("click", 567, gain=0.40, pan=0.22, label="Detect Position click")
    # Scene 3: 4-corner locks (a1 -> a8 -> h8 -> h1) + scan sweep + unwarp resolve
    place_fx("lock_1", 612, gain=0.36, pan=-0.38, label="Corner a1 lock")
    place_fx("lock_2", 628, gain=0.36, pan=-0.24, label="Corner a8 lock")
    place_fx("lock_3", 644, gain=0.36, pan=0.24, label="Corner h8 lock")
    place_fx("lock_4", 660, gain=0.38, pan=0.38, label="Corner h1 lock")
    place_fx("scan", 726, gain=0.30, pan=0.0, label="Lusquare 8x8 neural scan")
    place_fx("unwarp", 882, gain=0.42, pan=0.0, label="Perspective unwarp settle")
    # Scene 4: Rank-by-rank FEN ticks (8 ranks) + Copy click + Analysis click
    for r in range(8):
        place_fx("rank_tick", 1008 + r * 18, gain=0.18, pan=-0.18 + r * 0.05, label=f"FEN rank {8 - r}")
    place_fx("click", 1179, gain=0.32, pan=0.28, label="Copy FEN click")
    place_fx("click", 1275, gain=0.42, pan=0.32, label="Analysis button click")
    # Scene 5: Stockfish arrow lock
    place_fx("wood", 1368, gain=0.28, pan=-0.10, label="Stockfish best move arrow")
    # Scene 6: Closing lockup -> NO SFX, music only!

    # Export separate stems + full premix
    raw_mix = voice + bed_ducked + fx_track
    # Soft peak safety before loudnorm
    peak = np.max(np.abs(raw_mix))
    if peak > 0.92:
        raw_mix = raw_mix / peak * 0.92

    premix_path = WORK_DIR / "premix.wav"
    fx_path = WORK_DIR / "fx_stem.wav"
    master_path = WORK_DIR / "master_audio.wav"

    wavfile.write(premix_path, SR, np.clip(raw_mix * 32767.0, -32768, 32767).astype(np.int16))
    wavfile.write(fx_path, SR, np.clip(fx_track * 32767.0, -32768, 32767).astype(np.int16))

    # Two-pass loudness normalization to -14.5 LUFS, true peak <= -1.2 dBTP
    p1 = subprocess.run(
        [
            "ffmpeg", "-y", "-i", str(premix_path),
            "-af", "loudnorm=I=-14.5:TP=-1.2:LRA=8:print_format=json",
            "-f", "null", "-",
        ],
        capture_output=True, text=True, check=True,
    )
    txt = p1.stderr
    js_str = txt[txt.rfind("{") : txt.rfind("}") + 1]
    stats = json.loads(js_str)
    af2 = (
        f"loudnorm=I=-14.5:TP=-1.2:LRA=8:linear=true:"
        f"measured_I={stats['input_i']}:measured_LRA={stats['input_lra']}:"
        f"measured_TP={stats['input_tp']}:measured_thresh={stats['input_thresh']}:"
        f"offset={stats['target_offset']}"
    )
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i", str(premix_path), "-af", af2, "-ar", "48000", "-ac", "2", str(master_path)],
        check=True,
    )

    cue_log.sort(key=lambda c: c["frame"])
    (WORK_DIR / "audio_cues.json").write_text(json.dumps(cue_log, indent=2), encoding="utf-8")
    print("Master audio built:", master_path)
    print("Measured input:", stats["input_i"], "LUFS, TP:", stats["input_tp"], "dBTP")


if __name__ == "__main__":
    mix_all()
