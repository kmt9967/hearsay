"""One spoken line from Kokoro-82M (Apache-2.0), run locally: who speaks, how they feel, and when the mouth takes which shape.

Kokoro predicts how long each sound lasts, its pitch and its loudness before it makes any audio. We step in between:
a feeling changes those three curves, and the lengths give exact mouth timings."""

import os, sys
from pathlib import Path

os.environ.update(
    {"HF_HOME": os.environ["KOKORO_HOME"], "HF_HUB_OFFLINE": "1"} if "KOKORO_HOME" in os.environ else {}
)  # KOKORO_HOME: a folder that already holds the model
import numpy as np, torch
from kokoro import KModel, KPipeline

ROOT = Path(__file__).resolve().parents[2]
VOICES = ROOT / ".cache/voices"
SR = 24000
FRAME = 600

# rate, pitch in semitones, how wide the melody swings, loudness, and how much is borrowed from a livelier (+) or breathier (-) delivery
FEEL = {
    "plain": (1.00, 0.0, 1.00, 0.0, 0.00),
    "warm": (0.98, 0.4, 1.18, 0.0, 0.15),
    "cold": (0.95, -0.9, 0.78, 0.0, 0.00),
    "angry": (1.08, 0.9, 1.35, 0.6, 0.25),
    "afraid": (1.12, 1.5, 1.20, -0.3, -0.20),
    "sly": (0.90, -0.8, 0.90, -0.4, -0.22),
    "glad": (1.07, 1.2, 1.38, 0.3, 0.30),
    "sad": (0.88, -1.0, 0.76, -0.3, -0.10),
    "shock": (1.05, 1.9, 1.45, 0.4, 0.25),
    "warn": (1.06, 0.3, 1.05, 0.3, 0.00),
    "accuse": (0.97, 0.5, 1.28, 0.6, 0.15),
    "thanks": (0.95, 0.6, 1.25, -0.1, 0.10),
    "hush": (0.94, -0.5, 0.85, -0.7, -0.35),
    "shout": (1.04, 2.6, 1.30, 1.0, 0.25),
    "ask": (1.00, 0.5, 1.22, 0.0, 0.10),
    "doubt": (0.93, -0.2, 1.10, -0.1, 0.00),
}
# Mouth shapes. 0 closed, then: open, wide, round, half open, teeth on lip, tongue up, hiss
SHAPE = {}
for shape, sounds in enumerate(["pbm", "ɑaæʌɐAI", "iɪeEɛjY", "uʊoOɔwWQ", "əɚɜɝhkɡŋᵊɹr", "fv", "tdnlTɾθð", "szʃʒʧʤ"]):
    for c in sounds:
        SHAPE[c] = shape


class Engine:
    def __init__(self, threads=4):
        torch.set_num_threads(threads)
        self.model = KModel(repo_id="hexgrad/Kokoro-82M").eval()
        self.pipe = {a: KPipeline(lang_code=a, repo_id="hexgrad/Kokoro-82M", model=False) for a in "ab"}
        self.packs = {}

    def pack(self, name):
        if name not in self.packs:
            self.packs[name] = torch.load(VOICES / f"{name}.pt", weights_only=True)
        return self.packs[name]

    def sounds(self, text, accent):
        g, _ = self.pipe[accent].g2p(text)
        return g

    @torch.no_grad()
    def say(self, text, who, feel="plain", phonemes=None):
        """who: {mix: {voice: share}, accent, rate, pitch, range}. Returns audio at 24 kHz and [[second, shape], ...]."""
        m = self.model
        ps = phonemes or self.sounds(text, who["accent"])
        ids = [i for i in (m.vocab.get(c) for c in ps) if i is not None]
        kept = [c for c in ps if m.vocab.get(c) is not None]
        n = min(max(len(ids) - 1, 0), 509)
        total = sum(who["mix"].values())
        ref = sum(self.pack(v)[n] * w for v, w in who["mix"].items()) / total
        rate, pitch, swing, loud, lean = FEEL[feel]
        ref = ref.clone()
        if lean:  # only the delivery half of the voice is borrowed, so it stays the same person
            lively = who.get("lively") or ("af_bella" if who["sex"] == "f" else "am_puck")
            other = self.pack(lively if lean > 0 else "af_nicole" if who["sex"] == "f" else "am_echo")[n]
            ref[:, 128:] = ref[:, 128:] * (1 - abs(lean)) + other[:, 128:] * abs(lean)
        x = torch.LongTensor([[0, *ids, 0]])
        L = torch.tensor([x.shape[1]])
        mask = torch.zeros_like(x, dtype=torch.bool)
        s = ref[:, 128:]
        d_en = m.bert_encoder(m.bert(x, attention_mask=(~mask).int())).transpose(-1, -2)
        d = m.predictor.text_encoder(d_en, s, L, mask)
        h, _ = m.predictor.lstm(d)
        dur = (
            torch.round(torch.sigmoid(m.predictor.duration_proj(h)).sum(-1) / (rate * who.get("rate", 1)))
            .clamp(min=1)
            .long()[0]
        )
        at = torch.repeat_interleave(torch.arange(x.shape[1]), dur)
        aln = torch.zeros(1, x.shape[1], len(at))
        aln[0, at, torch.arange(len(at))] = 1
        F0, N = m.predictor.F0Ntrain(d.transpose(-1, -2) @ aln, s)
        voiced = F0 > 50
        if voiced.any():
            f = torch.log2(F0.clamp(min=50))
            mid = f[voiced].median()
            F0 = torch.where(
                voiced, 2 ** (mid + (f - mid) * swing * who.get("range", 1) + (pitch + who.get("pitch", 0)) / 12), F0
            )
        audio = m.decoder(m.text_encoder(x, L, mask) @ aln, F0, N + loud, ref[:, :128]).squeeze().numpy()
        t, mouth = int(dur[0]), [[0.0, 0]]
        for c, k in zip(kept, dur[1:-1].tolist()):
            if c in SHAPE or c in " ,.!?;:—…":
                v = SHAPE.get(c, 0)
                if c not in " " and (mouth[-1][1] != v):
                    mouth.append([t * FRAME / SR, v])
            t += k
        mouth.append([t * FRAME / SR, 0])
        loudness = np.abs(audio)
        on = np.where(loudness > 0.012)[0]
        a, b = max(0, on[0] - int(0.03 * SR)), min(len(audio), on[-1] + int(0.12 * SR))
        audio = audio[a:b].copy()
        fade = int(0.012 * SR)
        audio[:fade] *= np.linspace(0, 1, fade)
        audio[-fade * 3 :] *= np.linspace(1, 0, fade * 3)
        return audio, [[round(max(0, s - a / SR), 3), v] for s, v in mouth], ps
