"""Generate the original demonstration catalog using NumPy and FFmpeg."""
from pathlib import Path
import subprocess
import tempfile
import wave

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
RATE = 22050
SONGS = [
    ("last-train", 168, 88, 45, 0, [(8, "The last train leaves the city slow"), (17, "I watch the lights dissolve below"), (27, "Where the streets turn into stars"), (36, "We are closer than we are")]),
    ("soft-circuit", 192, 74, 48, 1, []),
    ("green-water", 201, 70, 43, 2, []),
    ("signal-bloom", 183, 104, 50, 0, []),
    ("open-road", 186, 95, 47, 3, [(10, "There is nothing on this road but sky"), (20, "And a light I never learned to leave behind"), (30, "All the distance in the rearview glass"), (40, "Let it pass, let it pass")]),
    ("glass-hours", 205, 77, 45, 1, []),
    ("still-forest", 212, 66, 40, 2, []),
    ("amber-exit", 178, 111, 46, 3, []),
    ("quiet-motor", 214, 82, 42, 0, []),
    ("blue-mile", 221, 79, 49, 2, []),
]

def hz(note):
    return 440 * 2 ** ((note - 69) / 12)

def envelope(t, attack, decay):
    return np.minimum(t / attack, 1) * np.exp(-t / decay)

def add(audio, second, signal, volume, pan=0):
    start = round(second * RATE)
    count = min(len(signal), len(audio) - start)
    if count > 0:
        audio[start:start + count, 0] += signal[:count] * volume * (1 - pan)
        audio[start:start + count, 1] += signal[:count] * volume * (1 + pan)

def synthesize(song, index):
    key, duration, bpm, root, style, lyrics = song
    rng = np.random.default_rng(100 + index)
    audio = np.zeros((duration * RATE, 2), dtype=np.float32)
    beat = 60 / bpm
    bar = beat * 4
    progressions = [
        [(0, 3, 7, 14), (8, 12, 15, 19), (3, 7, 10, 14), (10, 14, 17, 21)],
        [(0, 3, 7, 10), (5, 8, 12, 15), (8, 12, 15, 19), (7, 10, 14, 17)],
        [(0, 4, 7, 11), (7, 11, 14, 18), (9, 12, 16, 19), (5, 9, 12, 16)],
        [(0, 3, 7, 14), (3, 7, 10, 17), (10, 14, 17, 21), (5, 8, 12, 15)],
    ]
    for bar_number in range(int(duration / bar) + 1):
        start = bar_number * bar
        chord = progressions[style][(bar_number // 2) % 4]
        phase = (bar_number // 8) % 4
        t = np.arange(round((bar + 0.28) * RATE)) / RATE
        pad = np.zeros_like(t)
        for step in chord:
            f = hz(root + step + 12)
            pad += np.sin(2 * np.pi * f * t + 0.035 * np.sin(7 * t))
            pad += 0.25 * np.sin(2 * np.pi * f * 2.003 * t)
        pad *= np.minimum(t / 0.31, 1) * np.clip((bar + 0.28 - t) / 0.5, 0, 1)
        add(audio, start, pad, 0.047 if style else 0.036, 0.17)
        for pulse in range(8):
            at = start + pulse * beat / 2 + (0.025 * beat if pulse % 2 else 0)
            if pulse in (0, 3, 4, 6) and (bar_number > 1 or pulse in (0, 4)):
                t = np.arange(round(beat * 0.7 * RATE)) / RATE
                bass = np.sin(2 * np.pi * hz(root + chord[0] - 12) * t)
                add(audio, at, bass * envelope(t, 0.028, 0.24), 0.23)
            if pulse in (0, 4) or (pulse == 7 and phase == 2):
                t = np.arange(round(0.23 * RATE)) / RATE
                kick = np.sin(2 * np.pi * (47 * t + 1.0 * (1 - np.exp(-t * 24))))
                add(audio, at, kick * envelope(t, 0.006, 0.075), 0.28 if style != 2 else 0.17)
            if pulse in (2, 6) and bar_number > 2:
                t = np.arange(round(0.14 * RATE)) / RATE
                noise = rng.normal(0, 1, len(t))
                snare = np.diff(noise, prepend=0) * 0.37 + 0.3 * np.sin(2 * np.pi * 163 * t)
                add(audio, at, snare * envelope(t, 0.009, 0.032), 0.095, -0.23)
            if bar_number > 3 and (pulse % 2 or style in (0, 3)):
                t = np.arange(round(0.07 * RATE)) / RATE
                noise = rng.normal(0, 1, len(t))
                add(audio, at, np.diff(noise, prepend=0) * envelope(t, 0.003, 0.018), 0.018, 0.32)
            if pulse in (1, 3, 6) or phase == 1 and pulse in (0, 5):
                t = np.arange(round(beat * 1.4 * RATE)) / RATE
                step = chord[(bar_number + pulse + phase) % 4]
                f = hz(root + step + 24 + (12 if phase == 3 and pulse == 6 else 0))
                tone = (np.sin(2 * np.pi * f * t) + 0.2 * np.sin(2 * np.pi * f * 2.01 * t))
                tone *= envelope(t, 0.012 if style != 2 else 0.05, 0.21)
                add(audio, at, tone, 0.115, -0.24)
                add(audio, at + beat * 0.75, tone, 0.038, 0.56)
    for at, line in lyrics:
        with tempfile.NamedTemporaryFile(suffix=".txt", mode="w") as words:
            words.write(line)
            words.flush()
            raw = subprocess.check_output(["ffmpeg", "-v", "error", "-f", "lavfi", "-i",
                f"flite=textfile={words.name}:voice=slt", "-ar", str(RATE), "-f", "f32le", "-"])
        voice = np.frombuffer(raw, dtype=np.float32)
        if np.max(np.abs(voice)) > 0:
            voice = voice * (0.62 / np.max(np.abs(voice)))
        add(audio, at, voice, 0.92)
        add(audio, at + 0.19, voice, 0.12, 0.64)
    audio[:RATE] *= np.linspace(0, 1, RATE)[:, None]
    end = RATE * 4
    audio[-end:] *= np.linspace(1, 0, end)[:, None]
    peak = np.max(np.abs(audio))
    with tempfile.NamedTemporaryFile(suffix=".wav") as wav:
        with wave.open(wav.name, "wb") as stream:
            stream.setparams((2, 2, RATE, 0, "NONE", "not compressed"))
            stream.writeframes((audio * (27800 / peak)).astype("<i2").tobytes())
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav.name, "-codec:a", "libmp3lame",
                        "-b:a", "48k", str(ROOT / "public/audio" / f"{key}.mp3")], check=True)
    if lyrics:
        target = ROOT / "public/lyrics"
        target.mkdir(exist_ok=True)
        (target / f"{key}.lrc").write_text("".join(
            f"[{at // 60:02}:{at % 60:02}.00]{line}\n" for at, line in lyrics), encoding="utf-8")
    print(key, flush=True)

if __name__ == "__main__":
    for index, song in enumerate(SONGS):
        synthesize(song, index)
