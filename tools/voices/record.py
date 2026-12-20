"""Makes one recording for every sentence in the script. Finished ones are kept, so it can be stopped and started again.
Usage: python tools/voices/record.py [speaker,speaker] [threads]"""

import hashlib, json, re, sys, time
from engine import *
from cast import CAST, NAMES
import soundfile as sf

only = set(sys.argv[1].split(",")) if len(sys.argv) > 1 and sys.argv[1] != "all" else None
threads = int(sys.argv[2]) if len(sys.argv) > 2 else 3
script = json.load(open(VOICES / "script.json", encoding="utf-8"))
out = ROOT / ".cache/voices/takes"
E = Engine(threads) if __name__ == "__main__" else None
t0 = time.time()
made = secs = 0
pat = re.compile(r"\b(" + "|".join(NAMES) + r")\b")


def take(who, text, feel):
    k = 0 if CAST[who]["accent"] == "a" else 1
    read = pat.sub(lambda m: f"[{m[1]}](/{NAMES[m[1]][k]}/)", text)
    return read, hashlib.sha1(json.dumps([read, feel, CAST[who], FEEL[feel], 1]).encode()).hexdigest()[:16]


if __name__ == "__main__":
    # the people you meet first are ready first
    order = ["you", "odile", "teller"] + [w for w in script if w not in ("you", "odile", "teller")]
    for who in order:
        if only and who not in only:
            continue
        (out / who).mkdir(parents=True, exist_ok=True)
        for key, text, feel in script[who]:
            read, h = take(who, text, feel)
            f = out / who / f"{h}.flac"
            if f.exists():
                continue
            a, mouth, ps = E.say(read, CAST[who], feel)
            sf.write(f, a, SR, subtype="PCM_16")
            (out / who / f"{h}.json").write_text(
                json.dumps({"text": text, "feel": feel, "mouth": [[float(x), v] for x, v in mouth], "sounds": ps}),
                encoding="utf-8",
            )
            made += 1
            secs += len(a) / SR
            if made % 100 == 0:
                print(
                    who,
                    made,
                    "made",
                    round(secs / 60, 1),
                    "min of speech in",
                    round((time.time() - t0) / 60, 1),
                    "min",
                    flush=True,
                )
    print("done", made, round(secs / 60, 1), flush=True)
