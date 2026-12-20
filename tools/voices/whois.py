"""Can the voices be told apart by sound alone? Learns each voice from half of its lines, then guesses who is speaking in the other half,
from pitch, melody and the colour of the voice. Usage: python tools/voices/whois.py . Nobody's ears are involved: this is arithmetic.
"""

import json, re, sys
import numpy as np, soundfile as sf
import record as R
from cast import CAST

SR = 24000
rng = np.random.default_rng(7)
hz = np.linspace(0, SR / 2, 513)
e = 700 * (10 ** (np.linspace(0, 2595 * np.log10(1 + 9000 / 700), 28) / 2595) - 1)


def feats(a):
    x = np.stack([a[i : i + 1024] * np.hanning(1024) for i in range(0, len(a) - 1024, 480)])
    p = np.abs(np.fft.rfft(x)) ** 2
    keep = p.sum(1) > p.sum(1).max() * 0.02
    p = p[keep]
    x = x[keep]
    m = np.stack([np.log(p[:, (hz >= e[k]) & (hz < e[k + 2])].mean(1) + 1e-9) for k in range(26)], 1)
    m -= m.mean(1, keepdims=True)
    r = np.fft.irfft(np.abs(np.fft.rfft(x, 4096)) ** 2)[:, :512]
    r /= r[:, :1]
    k = 57 + r[:, 57:369].argmax(1)
    q = r[np.arange(len(r)), k] > 0.45
    f = 12 * np.log2(SR / k[q] / 100) if q.sum() > 5 else np.array([np.nan])
    return np.concatenate([m.mean(0), [np.median(f), np.percentile(f, 80) - np.percentile(f, 20)]])


X, Y = [], []
ids = [w for w in R.script if len(R.script[w]) >= 40]
for who in ids:
    rows = [t for t in R.script[who] if len(t[1]) > 25 and t[2] not in ("hush", "shout")]
    n = 0
    for j in rng.permutation(len(rows))[:80]:
        _, h = R.take(who, rows[j][1], rows[j][2])
        a, _ = sf.read(R.out / who / f"{h}.flac")
        v = feats(a)
        if np.isfinite(v).all():
            X.append(v)
            Y.append(who)
X = np.array(X)
Y = np.array(Y)
half = np.arange(len(Y)) % 2 == 0
mu = {w: X[half & (Y == w)].mean(0) for w in ids}
S = sum(np.cov(X[half & (Y == w)].T) for w in ids) / len(ids)
W = np.linalg.inv(S + np.eye(len(S)) * 0.02 * np.trace(S) / len(S))


def guess(v):
    return min(ids, key=lambda w: (v - mu[w]) @ W @ (v - mu[w]))


G = np.array([guess(v) for v in X])
t = ~half
print(
    f"{len(ids)} voices, {t.sum()} unseen lines: the right person named {100 * (G[t] == Y[t]).mean():.1f}% of the time (pure luck would be {100 / len(ids):.1f}%)"
)
for w in ids:
    s = t & (Y == w)
    wrong = [g for g in G[s] if g != w]
    top = max(set(wrong), key=wrong.count) if wrong else ""
    print(
        f"{w:7} {100 * (G[s] == w).mean():5.1f}%"
        + (f"   most often taken for {top} ({wrong.count(top)} of {s.sum()})" if wrong else "")
    )


def score(X, Y):
    mu = {w: X[half & (Y == w)].mean(0) for w in ids}
    S = sum(np.cov(X[half & (Y == w)].T) for w in ids) / len(ids)
    W = np.linalg.inv(S + np.eye(len(S)) * 0.02 * np.trace(S) / len(S))
    return 100 * np.mean([min(ids, key=lambda w: (v - mu[w]) @ W @ (v - mu[w])) == y for v, y in zip(X[t], Y[t])])


print(f"control, names shuffled: {score(X, rng.permutation(Y)):.1f}%")
C = np.concatenate([np.stack([X[:, i : i + 5].mean(1) for i in range(0, 25, 5)], 1), X[:, 26:]], 1)
print(
    f"with only five broad bands of colour, pitch and melody: {score(C, Y):.1f}%; pitch and melody alone: {score(X[:, 26:], Y):.1f}%"
)
D = sorted(
    (float(np.sqrt((mu[a] - mu[b]) @ W @ (mu[a] - mu[b]))), a, b) for i, a in enumerate(ids) for b in ids[i + 1 :]
)
print("closest pairs (in spreads of one voice's own lines): " + ", ".join(f"{a}/{b} {d:.1f}" for d, a, b in D[:6]))
