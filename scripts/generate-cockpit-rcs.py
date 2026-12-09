"""Reproduce the original Audio Lab V preset 19 (Cockpit), with no external samples."""
import pathlib
import subprocess
import tempfile

import numpy as np
from scipy.fft import irfft, rfftfreq
from scipy.io.wavfile import write

SR = 32000
SEC = 3
N = SR * SEC
T = np.arange(N) / SR
F = rfftfreq(N, 1 / SR)
OUT = pathlib.Path(__file__).resolve().parents[1] / "public" / "audio"


def band(rng, center, width):
    z = rng.normal(size=len(F)) + 1j * rng.normal(size=len(F))
    s = np.exp(-.5 * ((F - center) / width)**2)
    s *= F**4 / (F**4 + 32**4) * np.exp(-(F / 4800)**4)
    z *= s
    z[0] = z[-1] = 0
    x = irfft(z, n=N)
    return x / np.sqrt(np.mean(x*x))


def render():
    rng = np.random.default_rng(81490 + 19 * 139)
    low = band(rng, 70, max(34, 70*.60))
    jet = band(rng, 230, 230*.72)
    air = band(rng, 620, 620*.56)
    pressure = np.zeros(N)
    for hz, amp in [(1/3, .018), (2/3, .014), (4/3, .012), (7/3, .008)]:
        pressure += amp * np.sin(2*np.pi*hz*T + rng.uniform(0, 2*np.pi))
    x = (.85*low + jet + .10*air) * (1 + pressure)
    f0 = round((70*.74)*SEC)/SEC
    phase = 2*np.pi*f0*T + .09*np.sin(2*np.pi*T/SEC)
    x += .035*(np.sin(phase) + .28*np.sin(2*phase+.3))
    x = 2.8*np.tanh(x/2.8)
    x -= np.mean(x)
    x *= .087/np.sqrt(np.mean(x*x))
    idx = int(np.argmin(np.abs(x) + np.abs(np.roll(x, -1)-x)*2 + np.abs(x-np.roll(x, 1))*2))
    return np.roll(x, -idx)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    x = render()
    assert np.max(np.abs(x)) < .8
    with tempfile.TemporaryDirectory() as tmp:
        wav = pathlib.Path(tmp) / "loop.wav"
        write(wav, SR, np.rint(x*32767).astype("<i2"))
        ogg = OUT / "spacecraft-rcs-thruster-burst.ogg"
        subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
                        "-i", str(wav), "-c:a", "libvorbis", "-q:a", "5", str(ogg)], check=True)
        raw = subprocess.check_output(["ffmpeg", "-hide_banner", "-loglevel", "error",
                                       "-i", str(ogg), "-f", "f32le", "-ac", "1",
                                       "-ar", str(SR), "-"])
        decoded = np.frombuffer(raw, "<f4")
        assert len(decoded) == N
        seam = abs(decoded[0] - decoded[-1])
        assert seam < max(.02, np.percentile(np.abs(np.diff(decoded)), 95)*2)
        print("Verified 3-second Cockpit loop, seam:", seam)
