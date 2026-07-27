#!/usr/bin/env python3
"""One-off authoring tool: synthesizes placeholder SFX/music as MP3 files
under public/audio/.

These are original, simple synthesized tones composed for this project —
not a transcription or recreation of any real Bomberman game's audio —
meant as stand-ins until you add audio you have the rights to use. Swap
any file here for your own without touching any code; see
CONTRIBUTING.md.

Uses numpy for synthesis and lameenc for MP3 encoding (pure-Python/C-ext,
no ffmpeg dependency).

Usage: python3 tools/generate_audio.py
"""
import os

import lameenc
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, "..", "public", "audio")
SR = 22050


def envelope(n, attack=0.05, release=0.25):
    a = max(1, int(n * attack))
    r = max(1, int(n * release))
    env = np.ones(n)
    env[:a] = np.linspace(0, 1, a)
    env[-r:] = np.minimum(env[-r:], np.linspace(1, 0, r))
    return env


def square(freq, duration, volume=0.3, duty=0.5):
    n = int(SR * duration)
    t = np.arange(n) / SR
    phase = (t * freq) % 1.0
    wave = np.where(phase < duty, 1.0, -1.0)
    return wave * volume * envelope(n)


def triangle(freq, duration, volume=0.3):
    n = int(SR * duration)
    t = np.arange(n) / SR
    phase = (t * freq) % 1.0
    wave = 2 * np.abs(2 * phase - 1) - 1
    return wave * volume * envelope(n)


def noise(duration, volume=0.25, lowpass=0.3):
    n = int(SR * duration)
    raw = np.random.uniform(-1, 1, n)
    kernel_size = max(1, int(lowpass * 50))
    kernel = np.ones(kernel_size) / kernel_size
    filtered = np.convolve(raw, kernel, mode="same")
    return filtered * volume * envelope(n)


def slide(freq_start, freq_end, duration, volume=0.3, wave="square"):
    n = int(SR * duration)
    t = np.arange(n) / SR
    freq = np.linspace(freq_start, freq_end, n)
    phase = np.cumsum(freq) / SR
    if wave == "square":
        w = np.where((phase % 1.0) < 0.5, 1.0, -1.0)
    else:
        w = np.sin(2 * np.pi * phase)
    return w * volume * envelope(n)


def concat(*parts):
    return np.concatenate(parts) if parts else np.zeros(0)


def notes(freqs, note_duration, volume=0.3, wave="square", gap=0.0):
    parts = []
    for f in freqs:
        if f <= 0:
            parts.append(np.zeros(int(SR * note_duration)))
        else:
            fn = square if wave == "square" else triangle
            parts.append(fn(f, note_duration, volume))
        if gap > 0:
            parts.append(np.zeros(int(SR * gap)))
    return concat(*parts)


def write_mp3(name, samples):
    os.makedirs(OUT_DIR, exist_ok=True)
    clipped = np.clip(samples, -1.0, 1.0)
    pcm = (clipped * 32767).astype("<i2").tobytes()

    encoder = lameenc.Encoder()
    encoder.set_bit_rate(64)
    encoder.set_in_sample_rate(SR)
    encoder.set_channels(1)
    encoder.set_quality(2)
    data = encoder.encode(pcm)
    data += encoder.flush()

    path = os.path.join(OUT_DIR, f"{name}.mp3")
    with open(path, "wb") as fh:
        fh.write(data)
    print(f"wrote {name}.mp3 ({len(samples) / SR:.2f}s)")


def main():
    write_mp3("bomb_place", slide(660, 340, 0.1, volume=0.25, wave="square"))
    write_mp3("explosion", noise(0.35, volume=0.4, lowpass=0.6))
    write_mp3("wall_break", noise(0.14, volume=0.3, lowpass=0.45))
    write_mp3("powerup_pickup", notes([523, 659, 784, 1046], 0.07, volume=0.26, wave="triangle"))
    write_mp3("jump", slide(300, 520, 0.15, volume=0.22, wave="triangle"))
    write_mp3("enemy_destroyed", notes([440, 330, 220], 0.07, volume=0.25, wave="square"))
    write_mp3("player_death", slide(440, 90, 0.5, volume=0.3, wave="square"))
    write_mp3(
        "round_clear",
        notes([523, 659, 784, 1046, 1318], 0.12, volume=0.28, wave="triangle", gap=0.01),
    )
    write_mp3(
        "game_over",
        notes([392, 349, 294, 220], 0.28, volume=0.3, wave="square", gap=0.03),
    )
    write_mp3("initials_move", square(392, 0.04, volume=0.16))
    write_mp3("initials_confirm", notes([392, 523], 0.06, volume=0.22, wave="triangle"))

    bass = [110.0, 110.0, 146.8, 130.8]
    loop = concat(*[triangle(f, 0.4, volume=0.1) for f in bass] * 2)
    write_mp3("background", loop)


if __name__ == "__main__":
    main()
