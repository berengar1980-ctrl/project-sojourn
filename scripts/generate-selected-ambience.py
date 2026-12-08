"""Regenerate the two selected original Sojourn ambience loops.

Original Audio Lab IV presets and deterministic seeds, no external recordings.
Requires numpy, scipy and ffmpeg with libvorbis.
"""
import pathlib
import subprocess
import tempfile

import numpy as np
from scipy.fft import irfft, rfft, rfftfreq
from scipy.io.wavfile import write

SR = 32000
SEC = 30
N = SR * SEC
F = rfftfreq(N, 1 / SR)
T = np.arange(N) / SR
OUT = pathlib.Path(__file__).resolve().parents[1] / "public" / "audio"
PRESETS = [
    (8, "deep-space.ogg", [38, 75, 140], [.65, 1, .3], .21, 0, -36),
    (14, "ion-drive.ogg", [50, 145, 245], [1, .55, .15], .13, 61, -33),
]


def band(rng, centers, weights):
    z = rng.normal(size=len(F)) + 1j * rng.normal(size=len(F))
    spec = np.zeros_like(F)
    for c, w in zip(centers, weights):
        b = max(12, c * .32)
        spec += w / np.sqrt(b) * np.exp(-.5 * ((F - c) / b) ** 2)
    z *= spec * F**4 / (F**4 + 24**4) * np.exp(-(F / 650)**4)
    z[0] = z[-1] = 0
    x = irfft(z, n=N)
    return x / np.sqrt(np.mean(x * x))


def generate(preset):
    i, name, centers, weights, spread, motor, db = preset
    rng = np.random.default_rng(76300 + i * 331)
    core = band(rng, centers, weights)
    side = band(rng, [c * 1.03 for c in centers], weights)
    power = np.mean(core.reshape(SEC * 4, -1)**2, axis=1)
    sm = irfft(
        rfft(power) * np.exp(-.5 * (rfftfreq(len(power), .25) / .17)**2),
        n=len(power),
    )
    p = np.interp(np.arange(N) / N, np.arange(len(sm) + 1) / len(sm), np.r_[sm, sm[0]])
    core *= np.clip(np.maximum(p, .2)**-.22, .78, 1.22)
    center = 1.65 * np.tanh(core / 1.65)
    if motor:
        for k, g in [(1, .09), (2, .04)]:
            drift = .2 * np.sin(2 * np.pi * T / SEC + rng.uniform(0, 6.28))
            center += g * np.sin(2 * np.pi * motor * k * T + rng.uniform(0, 6.28) + drift)
    stereo = np.stack([center + side * spread, center - side * spread], axis=1)
    stereo *= 10**(db / 20) / np.sqrt(np.mean(stereo**2))
    pcm = np.rint(np.clip(stereo, -.12, .12) * 32767).astype("<i2")
    with tempfile.TemporaryDirectory() as tmp:
        wav = pathlib.Path(tmp) / "loop.wav"
        write(wav, SR, pcm)
        subprocess.run(
            ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(wav),
             "-c:a", "libvorbis", "-q:a", "5", str(OUT / name)],
            check=True,
        )


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for preset in PRESETS:
        generate(preset)
