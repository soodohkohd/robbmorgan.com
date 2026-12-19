#!/usr/bin/python3
"""The ghost's HOWL (double-click the BOO ghost cling on the desk): a
synthesized "wooOOOooo" -- a wavering voice gliding up and down, two slightly
detuned copies, low-passed to an "oo" vowel, with breathy wind under it and a
reverb tail. It swells as the ghost comes at you and fades out with it.
Original (no sample), so no licence question.

    /usr/bin/python3 artifacts/halloween/make-ghost-howl.py
"""
import os, subprocess, wave
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = HERE.rsplit('/artifacts', 1)[0]
SR = 44100
DUR = 2.4
t = np.arange(int(SR * DUR)) / SR
rng = np.random.default_rng(7)

# pitch path: rises, wavers at the top, then falls away as it passes
knots_t = [0.0, 0.35, 0.8, 1.15, 1.55, 2.0, 2.4]
knots_f = [300, 480, 610, 540, 640, 470, 280]
f0 = np.interp(t, knots_t, knots_f)
f0 *= 1 + 0.025 * np.sin(2 * np.pi * 5.3 * t) + 0.01 * np.sin(2 * np.pi * 0.9 * t)


def voice(detune):
    ph = 2 * np.pi * np.cumsum(f0 * detune) / SR
    return np.sin(ph) + 0.28 * np.sin(2 * ph + 0.3) + 0.09 * np.sin(3 * ph + 1.1)


v = voice(1.0) + 0.7 * voice(1.012) + 0.5 * voice(0.991)


def lowpass(x, fc):
    a = np.exp(-2 * np.pi * fc / SR)
    y = np.empty_like(x); acc = 0.0
    for i, s in enumerate(x):
        acc = (1 - a) * s + a * acc; y[i] = acc
    return y


v = lowpass(lowpass(v, 1300), 1300)                      # the "oo" vowel: soft, no buzz
wind = rng.standard_normal(len(t))
wind = lowpass(wind, 1400) - lowpass(wind, 350)          # a breathy band
wind *= 0.6 + 0.4 * np.sin(2 * np.pi * 0.7 * t + 1)

env = np.interp(t, [0, 0.3, 1.2, 1.7, 2.4], [0, 0.75, 1.0, 0.8, 0])   # swells as it nears, then gone
dry = (v / np.abs(v).max() * 0.85 + wind / np.abs(wind).max() * 0.22) * env

# reverb: exponentially decaying noise IR (1.3 s), mixed in for the hollow space
ir_t = np.arange(int(SR * 1.3)) / SR
ir = rng.standard_normal(len(ir_t)) * np.exp(-ir_t * 4.2)
ir[0] = 0
wet = np.convolve(dry, ir)[:len(dry)]
mix = dry * 0.8 + wet / np.abs(wet).max() * 0.45
fade = np.ones_like(mix); n = int(0.25 * SR); fade[-n:] = np.linspace(1, 0, n)
mix = mix * fade
mix = mix / np.abs(mix).max() * 0.9

wav = f'{HERE}/ghost-howl.wav'
with wave.open(wav, 'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((mix * 32767).astype(np.int16).tobytes())
mp3 = f'{ROOT}/code/public/halloween/ghost-howl.mp3'
subprocess.run(['/opt/homebrew/bin/ffmpeg', '-v', 'error', '-y', '-i', wav, '-af', 'loudnorm=I=-16:TP=-1.5',
                '-ar', '44100', '-b:a', '96k', mp3], check=True)
print('wrote', wav, mp3)
