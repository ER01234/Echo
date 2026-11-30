"""Build the landing-page GIFs from the CDP screencast frames (task 6.1).

`tools/landing-shots.ts` writes PNG frames plus a `timing.json` (real frame
delays in milliseconds) into `test-results/landing-frames/<name>/`. This helper
turns every such folder into `public/landing/<name>.gif`, keeping the real
timing while capping the frame count so the file stays small.

Usage (Pillow is required; the bundled runtime ships it):
    python tools/landing-gif.py
"""

from __future__ import annotations

import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
FRAMES_DIR = ROOT / "test-results" / "landing-frames"
OUTPUT_DIR = ROOT / "public" / "landing"

# 640x360 frames at ~90 ms each; 48 frames is ~4.3 s of motion.
MAX_FRAMES = 48
# The art direction is 16 flat colours plus alpha glows, so 128 entries are
# plenty and keep the GIF near a megabyte.
COLORS = 128


def pick_frames(files: list[Path], delays: list[int]) -> tuple[list[Path], list[int]]:
    """Keep at most MAX_FRAMES frames without changing the total duration."""
    if len(files) <= MAX_FRAMES:
        return files, delays

    picked_files: list[Path] = []
    picked_delays: list[int] = []
    total = len(files)

    for bucket in range(MAX_FRAMES):
        start = round(bucket * total / MAX_FRAMES)
        end = round((bucket + 1) * total / MAX_FRAMES)

        if end <= start:
            continue

        picked_files.append(files[start])
        picked_delays.append(sum(delays[start:end]))

    return picked_files, picked_delays


def shared_palette(images: list[Image.Image]) -> Image.Image:
    """One palette for every frame, so colours do not flicker."""
    width, height = images[0].size
    columns = 8
    rows = (len(images) + columns - 1) // columns
    sheet = Image.new("RGB", (columns * width, rows * height))

    for index, image in enumerate(images):
        sheet.paste(image, ((index % columns) * width, (index // columns) * height))

    return sheet.quantize(colors=COLORS, method=Image.MEDIANCUT)


def build(name: str) -> None:
    folder = FRAMES_DIR / name
    files = sorted(folder.glob("*.png"))

    if not files:
        raise SystemExit(f"no frames in {folder}; run `node tools/landing-shots.ts` first")

    timing = json.loads((folder / "timing.json").read_text())
    delays = [int(value) for value in timing["delays"]]

    if len(delays) != len(files):
        raise SystemExit(f"{name}: {len(files)} frames but {len(delays)} delays")

    files, delays = pick_frames(files, delays)
    # Screencast frames come out at the viewport aspect; convert once so the
    # palette is built from the same pixels that end up in the GIF.
    images = [Image.open(file).convert("RGB") for file in files]
    palette = shared_palette(images)
    frames = [image.quantize(palette=palette, dither=Image.Dither.NONE) for image in images]

    output = OUTPUT_DIR / f"{name}.gif"
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    frames[0].save(
        output,
        save_all=True,
        append_images=frames[1:],
        duration=[max(40, delay) for delay in delays],
        loop=0,
        optimize=True,
        disposal=1,
        comment="ECHO gameplay, captured from the real game",
    )

    size_kb = output.stat().st_size / 1024
    duration = sum(delays) / 1000
    print(f"{output.relative_to(ROOT)}: {len(frames)} frames, {duration:.1f} s, {size_kb:.0f} KB")


def main() -> None:
    names = sorted(path.name for path in FRAMES_DIR.iterdir() if path.is_dir())

    if not names:
        raise SystemExit(f"no frame folders in {FRAMES_DIR}; run `node tools/landing-shots.ts` first")

    for name in names:
        build(name)


if __name__ == "__main__":
    main()
