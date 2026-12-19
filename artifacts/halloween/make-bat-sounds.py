#!/usr/bin/python3
"""The bats' SOUND (double-click any bat cling on the desk): five bats
squeaking (short, high, fast down-swept chirps in bursts, like the audible
social calls of real bats) over a fast leathery wing flutter, in stereo (each
bat placed where it flies, left to right), swelling as they come at you and
fading as they pass. Synthesized (original, no sample), 2.4 s.

    /usr/bin/python3 artifacts/halloween/make-bat-sounds.py
"""
import os, subprocess, wave
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = HERE.rsplit('/artifacts', 1)[0]
SR = 44100
DUR = 2.4
N = int(SR * DUR)
t = np.arange(N) / SR
rng = np.random.default_rng(31)
L = np.zeros(N); R = np.zeros(N)


def lowpass(x, fc):
    a = np.exp(-2 * np.pi * fc / SR)
    y = np.empty_like(x); acc = 0.0
    for i, s in enumerate(x):
        acc = (1 - a) * s + a * acc; y[i] = acc
    return y


# the five bats, left -> right as they fly (pan -1..1), each with its own
# start (they leave the glass staggered) and voice pitch
BATS = [(-0.8, 0.05, 1.00), (-0.35, 0.18, 1.12), (0.0, 0.0, 0.92), (0.45, 0.12, 1.06), (0.85, 0.26, 0.97)]
for pan, start, voice in BATS:
    gl, gr = np.sqrt((1 - pan) / 2), np.sqrt((1 + pan) / 2)
    # squeaks: bursts of 2-4 chirps, each 25-45 ms, sweeping ~7.5 -> 3.5 kHz
    tt = start + rng.uniform(0, 0.08)
    while tt < DUR - 0.35:
        for _ in range(rng.integers(2, 5)):
            d = rng.uniform(0.025, 0.045)
            n = int(d * SR); i0 = int(tt * SR)
            if i0 + n >= N: break
            k = np.arange(n) / n
            f = (7500 - 4000 * k ** 0.7) * voice * rng.uniform(0.9, 1.1)
            ph = 2 * np.pi * np.cumsum(f) / SR
            env = np.sin(np.pi * k) ** 1.5
            chirp = (np.sin(ph) + 0.25 * np.sin(2 * ph)) * env * rng.uniform(0.5, 1.0)
            L[i0:i0 + n] += chirp * gl * 0.5; R[i0:i0 + n] += chirp * gr * 0.5
            tt += d + rng.uniform(0.02, 0.05)
        tt += rng.uniform(0.12, 0.32)
    # wings: noise bursts at the flap rate (~9 beats/s, matching the 0.11 s flap)
    noise = rng.standard_normal(N)
    noise = lowpass(noise, 2600) - lowpass(noise, 300)
    rate = 9.1 * rng.uniform(0.95, 1.05)
    flap = np.clip(np.sin(2 * np.pi * rate * (t - start) + rng.uniform(0, 6)), 0, 1) ** 3
    flap *= (t > start)
    wings = noise / np.abs(noise).max() * flap * 0.35
    L += wings * gl; R += wings * gr

# they come AT you: swell, then fade as they pass
env = np.interp(t, [0, 0.25, 1.5, 1.95, 2.4], [0.35, 0.7, 1.0, 0.75, 0.0])
L *= env; R *= env
m = max(np.abs(L).max(), np.abs(R).max())
L = L / m * 0.9; R = R / m * 0.9

wav = f'{HERE}/bat-sounds.wav'
with wave.open(wav, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((np.stack([L, R], -1) * 32767).astype(np.int16).tobytes())
mp3 = f'{ROOT}/code/public/halloween/bat-sounds.mp3'
subprocess.run(['/opt/homebrew/bin/ffmpeg', '-v', 'error', '-y', '-i', wav, '-af', 'loudnorm=I=-17:TP=-1.5',
                '-ar', '44100', '-b:a', '128k', mp3], check=True)
print('wrote', wav, mp3)
