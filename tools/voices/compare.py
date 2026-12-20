"""Says one shared sentence in every voice and measures how far apart they are: pitch, and the colour of the voice (average of 20 mel bands).
Usage: python tools/voices/compare.py . Writes .cache/voices/cast/<id>.wav for a person to listen to."""

from engine import *
from cast import CAST
import soundfile as sf

E = Engine(3)
out = VOICES / "cast"
out.mkdir(exist_ok=True)
F = {}
line = "I was on the quay that night, and I know what I saw. Nobody asked me."


def mel(a):
    w = 1024
    x = np.stack([a[i : i + w] * np.hanning(w) for i in range(0, len(a) - w, 512)])
    p = np.abs(np.fft.rfft(x)) ** 2
    p = p[p.sum(1) > p.sum(1).max() * 0.02]
    hz = np.linspace(0, SR / 2, p.shape[1])
    e = 700 * (10 ** (np.linspace(0, 2595 * np.log10(1 + 8000 / 700), 22) / 2595) - 1)
    m = np.stack([np.log(p[:, (hz >= e[k]) & (hz < e[k + 2])].mean(1) + 1e-9) for k in range(20)], 1)
    m -= m.mean(1, keepdims=True)
    return m.mean(0)


def pitch(a):
    o = []
    w = 960
    for i in range(0, len(a) - w, 480):
        x = a[i : i + w] * np.hanning(w)
        if (x**2).mean() < 2e-4:
            continue
        r = np.fft.irfft(abs(np.fft.rfft(x, w * 4)) ** 2)[:w]
        r /= r[0]
        k = 57 + r[57:369].argmax()
        if r[k] > 0.45:
            o.append(SR / k)
    return float(np.median(o))


for who, c in CAST.items():
    a, _, _ = E.say(line, c, "plain")
    sf.write(out / f"{who}.wav", a, SR)
    F[who] = (pitch(a), mel(a), len(a) / SR)
for who, (p, m, s) in F.items():
    d = sorted(
        (float(np.hypot(12 * np.log2(p / q[0]) / 2, np.abs(m - q[1]).mean() * 4)), o)
        for o, q in F.items()
        if o != who and CAST[o]["sex"] == CAST[who]["sex"]
    )[:2]
    print(f"{who:7} {CAST[who]['sex']} {p:4.0f} Hz {s:4.1f} s  nearest: " + ", ".join(f"{o} {x:.1f}" for x, o in d))
