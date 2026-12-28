"""Half-size copies of the town's pictures, for the settings that draw them at half size or less (phone, low, medium).

python tools/small.py   writes public/assets/half/. Run it again after changing a picture in surface, people or cars.
Channels are shrunk one by one: some pictures keep roughness in the alpha channel, which is data and not see-through.
"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).parent.parent / "public" / "assets"


def shrink(path: Path) -> tuple[int, int]:
    im = Image.open(path)
    im.load()
    if im.mode not in ("RGB", "RGBA"):
        im = im.convert("RGBA" if "A" in im.getbands() else "RGB")
    size = (max(1, im.width // 2), max(1, im.height // 2))
    out = Image.merge(im.mode, [c.resize(size, Image.Resampling.LANCZOS) for c in im.split()])
    to = ROOT / "half" / path.relative_to(ROOT)
    to.parent.mkdir(parents=True, exist_ok=True)
    out.save(to, "WEBP", quality=86, alpha_quality=92, method=5, exact=True)
    return path.stat().st_size, to.stat().st_size


if __name__ == "__main__":
    files = [p for d in ("surface", "people", "cars") for p in sorted((ROOT / d).glob("*.webp"))]
    with ThreadPoolExecutor(4) as pool:
        sizes = list(pool.map(shrink, files))
    print(f"{len(files)} pictures: {sum(a for a, _ in sizes) / 1e6:.2f} MB to {sum(b for _, b in sizes) / 1e6:.2f} MB")
