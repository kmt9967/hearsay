"""Listens to the recordings with Whisper and reports every one it hears differently from the script.
Usage: python tools/voices/listen.py speaker[,speaker]|all [every nth] . A machine's ear: it checks that words are clear, not that they sound natural.
Lines are heard in groups of up to 27 seconds, because Whisper takes as long for two seconds as for thirty; a doubtful one is heard again alone.
"""

import difflib, json, re, sys
from pathlib import Path
import numpy as np
from faster_whisper import WhisperModel, decode_audio

ROOT = Path(__file__).resolve().parents[2]
takes = ROOT / ".cache/voices/takes"
m = WhisperModel("small", device="cpu", compute_type="int8")
nth = int(sys.argv[2]) if len(sys.argv) > 2 else 1
script = json.loads((ROOT / ".cache/voices/script.json").read_text(encoding="utf-8"))
num = {
    "60": "sixty",
    "75": "seventy five",
    "90": "ninety",
    "4": "four",
    "40": "forty",
    "400": "four hundred",
    "2": "two",
    "3": "three",
    "10": "ten",
}
NAMES = "Saltmarrow. Marigold. Odile Marchetti, Bram Okafor, Wick Tolliver, Mercy Adeyemi, Kofi Osei, Cordelia Vane, Pell Hanrahan, Ansel Crane, Dov Lazar, Sable Finch, Juno Reyes, Nell Quill, Tansy Brook, Rook, Hesper Dunne, Ivo Salt, Marlo Stitch, Warden Ilse Korr, Tobias Penn, Asha Bell, Gil Strand."


def norm(t):
    return [x for w in re.sub(r"[^a-z0-9' ]", " ", t.lower().replace("’", "'")).split() for x in num.get(w, w).split()]


def hear(a):
    return " ".join(
        s.text.strip()
        for s in m.transcribe(a, language="en", beam_size=2, initial_prompt=NAMES, condition_on_previous_text=False)[0]
    )


def same(a, b):
    return sum(x.size for x in difflib.SequenceMatcher(None, a, b, False).get_matching_blocks())


total = {}
for who in (sys.argv[1].split(",") if sys.argv[1] != "all" else list(script)):
    now = {}
    n = bad = words = hits = 0
    for f in sorted((takes / who).glob("*.flac"), key=lambda f: f.stat().st_mtime):
        j = json.loads(f.with_suffix(".json").read_text(encoding="utf-8"))
        now[j["text"], j["feel"]] = f
    lines = [(t, e, now[t, e]) for _, t, e in script[who] if (t, e) in now][::nth]
    group = []
    size = 0

    def check(group):
        global n, bad, words, hits
        heard = norm(hear(np.concatenate([x for *_, a in group for x in (a, np.zeros(11200, np.float32))])))
        flat = [w for t, *_ in group for w in norm(t)]
        ok = np.zeros(len(flat), bool)
        for b in difflib.SequenceMatcher(None, flat, heard, False).get_matching_blocks():
            ok[b.a : b.a + b.size] = True
        at = 0
        for t, e, a in group:
            w = norm(t)
            hit = int(ok[at : at + len(w)].sum())
            at += len(w)
            got = None
            if hit < 0.85 * len(w):
                got = hear(a)
                hit = max(hit, same(w, norm(got)))
            n += 1
            words += len(w)
            hits += hit
            if hit < 0.8 * len(w):
                bad += 1
                print(f"{who} {hit}/{len(w)} [{e}] {t}  ->  {got}", flush=True)

    for t, e, f in lines:
        a = decode_audio(str(f), sampling_rate=16000)
        if group and size + len(a) > 27 * 16000:
            check(group)
            group = []
            size = 0
        group.append((t, e, a))
        size += len(a) + 11200
    if group:
        check(group)
    total[who] = [n, len(script[who]), bad, round(100 * hits / max(1, words), 1)]
    print(f"== {who}: {n} of {len(script[who])} heard, {bad} doubtful, words matched {total[who][3]}%", flush=True)
(ROOT / ".cache/voices/heard.json").write_text(json.dumps(total))
