"""Cut the mouths Amr speaks with from his own movement sheets.

    python3 scripts/art/amr-lips.py

He talks in the drawings of motion/talk.webp, whose mouths are only open or
closed. Six mouths from his other drawings go over them while the words are
spoken. Every face is laid over the first drawing by its eyes and nose, so a
mouth always lands in the same place.
Writes assets/companion/motion/lips.webp, one mouth after the other, and prints
where each drawing of the talk sheet wears it: copy that row into
js/mascot/amr-character.js. Needs numpy, scipy and Pillow.
"""
import importlib.util
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('stand', HERE / 'amr-stand.py')
stand = importlib.util.module_from_spec(spec)
spec.loader.exec_module(stand)

SHEET = stand.MOTION / 'lips.webp'
MOUTHS = {'rest': ('talk', 0), 'press': ('press-button', 6), 'part': ('wait-result', 6),
          'open': ('talk', 1), 'wide': ('pleased-concerned', 2), 'round': ('startle', 2)}
WIDE, HIGH = 76, 52
FACE = (slice(88, 128), slice(150, 236))   # his eyes and nose in the first drawing


def light(a):
    return a[..., :3].mean(2) * a[..., 3] / 255


def fit(a, target, scale):
    """Where a goes so that its eyes and nose cover those of the target."""
    def level(part):
        return (part - part.mean()) / part.std()

    goal, band = level(target[FACE]), Image.fromarray(light(a).astype(np.float32))
    (y0, y1), (x0, x1) = ((side.start, side.stop) for side in FACE)
    best = (np.inf, 0, 0)
    for step, reach in ((2, 14), (1, 2), (.25, 1)):
        _, cx, cy = best
        for dx in np.arange(cx - reach, cx + reach + step / 2, step):
            for dy in np.arange(cy - reach, cy + reach + step / 2, step):
                x, y = shift(dx, dy, scale)
                moved = band.transform((x1 - x0, y1 - y0), Image.AFFINE, (1 / scale, 0, (x0 - x) / scale, 0, 1 / scale, (y0 - y) / scale), Image.BILINEAR)
                error = ((level(np.asarray(moved)) - goal) ** 2).mean()
                if error < best[0]:
                    best = (error, dx, dy)
    return best


def shift(dx, dy, scale):
    """Grow around the nose, then move."""
    return dx + 192 * (1 - scale), dy + 100 * (1 - scale)


def bake():
    talk = [stand.drawing('talk', n) for n in range(8)]
    first, size = light(talk[0]), stand.face_scale('talk')
    rows = [fit(a, first, 1) for a in talk]
    # The middle of his closed lips: the darkest red row under the nose.
    mouth = talk[0][128:150, 170:218]
    red = mouth[..., 0] - mouth[..., 1] - .4 * light(mouth)
    y, x = np.unravel_index(np.argsort(red.ravel())[-60:], red.shape)
    cx, cy = round(170 + x.mean()), round(128 + y.mean()) + 5
    left, top = cx - WIDE // 2, cy - HIGH // 2 + 1

    yy, xx = np.mgrid[:HIGH, :WIDE]
    away = np.hypot((xx - WIDE / 2 + .5) / (WIDE / 2 - 1), (yy - HIGH / 2 + .5) / (HIGH / 2 - 1))
    soft = np.clip((1 - away) / .3, 0, 1)
    soft = soft * soft * (3 - 2 * soft)
    atlas, tone = Image.new('RGBA', (WIDE * len(MOUTHS), HIGH)), None
    for n, (name, (sheet, drawing)) in enumerate(MOUTHS.items()):
        a, scale = stand.drawing(sheet, drawing), stand.face_scale(sheet) / size
        error, dx, dy = fit(a, first, scale)
        patch = stand.place(a, scale, *shift(dx, dy, scale))[top:top + HIGH, left:left + WIDE]
        # One skin tone, so only the lips seem to move.
        skin = stand.skin_tone(a, stand.find_head(a))
        tone = skin if tone is None else tone
        patch[..., :3] = np.clip(patch[..., :3] * tone / skin, 0, 255)
        patch[..., 3] *= soft
        atlas.paste(Image.fromarray(patch.astype(np.uint8)), (n * WIDE, 0))
        print(name, 'error %.3f' % error, 'moved %.2f %.2f' % (dx, dy), 'tone', np.round(tone / skin, 3))
    return atlas, [[round(float(left - dx), 2), round(float(top - dy), 2)] for _, dx, dy in rows]


if __name__ == '__main__':
    sheet, places = bake()
    sheet.save(SHEET, quality=92, method=6)
    print(SHEET.name, sheet.size, SHEET.stat().st_size, 'bytes')
    print(places)
