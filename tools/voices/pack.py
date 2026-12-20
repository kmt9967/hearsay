"""Levels the takes, presses them as Opus and puts each speaker's lines into two files for the game: <id>.vox with the
list and everything they can say unasked, and <id>.more.vox with their answers. Files are in public/assets/voices.
First file: four bytes for the length of the list, the list as JSON { sentence: [start, bytes, feeling, mouth, hundredths, 1 if in the second file] }, then the sounds.
"""

import io, json, struct, sys
import numpy as np, soundfile as sf
import record as R
from engine import SR, ROOT

C = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_"
LOUD = {
    "shout": 3.5,
    "angry": 2,
    "accuse": 1.2,
    "shock": 2,
    "glad": 0.8,
    "hush": -3.5,
    "sly": -1.5,
    "sad": -1.5,
    "afraid": -0.5,
}


def level(a, feel):
    a = a.astype(np.float64)
    f = np.fft.rfft(a, len(a) + 2400)
    hz = np.fft.rfftfreq(len(a) + 2400, 1 / SR)
    f *= 1 / np.sqrt(1 + (75 / np.maximum(hz, 1)) ** 6) * (1 + 0.22 / (1 + ((hz - 3300) / 1500) ** 2))
    a = np.fft.irfft(f)[: len(a)]
    w = 480
    e = np.array([np.mean(a[i : i + w] ** 2) for i in range(0, max(1, len(a) - w), w)])
    on = e[e > e.max() * 0.02]
    a *= 10 ** ((-20 + LOUD.get(feel, 0)) / 20) / np.sqrt(on.mean())
    k = 0.7
    hot = np.abs(a) > k
    a[hot] = np.sign(a[hot]) * (k + (0.95 - k) * np.tanh((np.abs(a[hot]) - k) / (0.95 - k)))
    return a


def mouth(m, n):
    s, last = "", 0
    for t, v in m:
        q = min(round(t * 50), round(n / SR * 50))
        d = q - last
        while d > 63:
            s += C[63] + (s[-1] if s else "0")
            d -= 63
        if d == 0 and s:
            s = s[:-1] + str(v)
        else:
            s += C[d] + str(v)
        last = q
    return s


out = ROOT / "public/assets/voices"
out.mkdir(parents=True, exist_ok=True)
total = early = lines = secs = 0
first = json.load(open(ROOT / ".cache/voices/first.json", encoding="utf-8"))
only = sys.argv[3].split(",") if len(sys.argv) > 3 else None
for who, want in R.script.items():
    if only and who not in only:
        continue
    book, blobs, gone = {}, (io.BytesIO(), io.BytesIO()), 0
    soon = set(first[who])
    for key, text, feel in want:
        _, h = R.take(who, text, feel)
        f = R.out / who / f"{h}.flac"
        if not f.exists():
            gone += 1
            continue
        a, _ = sf.read(f)
        a = level(a, feel)
        b = io.BytesIO()
        sf.write(b, a, SR, format="OGG", subtype="OPUS", compression_level=0.92)
        d = b.getvalue()
        part = 0 if key in soon else 1
        blob = blobs[part]
        book[key] = [
            blob.tell(),
            len(d),
            feel,
            mouth(json.loads(f.with_suffix(".json").read_text(encoding="utf-8"))["mouth"], len(a)),
            round(len(a) / SR * 100),
        ] + [1] * part
        blob.write(d)
        secs += len(a) / SR
    if not book:
        continue
    j = json.dumps(book, ensure_ascii=False, separators=(",", ":")).encode()
    (out / f"{who}.vox").write_bytes(struct.pack("<I", len(j)) + j + blobs[0].getvalue())
    more = out / f"{who}.more.vox"
    more.unlink(missing_ok=True)
    n = 4 + len(j) + blobs[0].tell()
    early += n
    if blobs[1].tell():
        more.write_bytes(blobs[1].getvalue())
        n += blobs[1].tell()
    total += n
    lines += len(book)
    print(f"{who}: {len(book)} lines, {n / 1e6:.2f} MB" + (f", {gone} not recorded yet" if gone else ""), flush=True)
print(
    f"{lines} lines, {secs / 3600:.2f} hours, {total / 1e6:.1f} MB ({early / 1e6:.1f} MB fetched first), {total * 8 / max(secs, 1) / 1000:.0f} kbit/s"
)
