"""Put right a few finished drawings of Amr without drawing them again.

    python3 scripts/art/amr-retouch.py

- motion/carry: his jacket collar stood up while he hung in the air. The flat
  collar of the last drawing on that sheet takes its place, fitted to each pose.
  The falling drawing loses the part of the collar that rides up.
  Only pages opened before the six newer sheets still ask for this one.
- motion/look-up-down: a shorter neck in the drawing that looks straight up.

Every run starts from the sheets as they were in SOURCE, so it can be repeated.
Then run amr-stand.py, which takes its heads from these sheets, and update both
checksums in scripts/amr-figure-hashes.json. Needs numpy, scipy and Pillow.
"""
import io
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.interpolate import RBFInterpolator
from scipy.spatial import ConvexHull

ROOT = Path(__file__).resolve().parents[2]
SOURCE = 'f4ed39e7fe2be6b440d38bef62b60e84836f9474'
W, H = 384, 512
Y, X = np.mgrid[:H, :W]

# The same places on the jacket with the flat collar and on each drawing in the
# air: shoulders, collar at the jaw, shirt edges, lowest point of the neck,
# shirt edges further down, and the notches of the lapels. Left, then right.
FLAT = [(128, 171), (262, 171), (170, 155), (219.5, 155), (178, 170), (216, 170), (197, 182),
        (179.5, 190), (214.5, 190), (161, 172), (231, 171)]
HANGING = {
    0: [(136, 165), (254, 172), (168, 162), (219, 162), (177, 177), (214, 177), (195.7, 189),
        (179, 197), (211, 197), (160, 175), (230, 176)],
    1: [(147, 174), (260, 180), (177, 167), (226, 162), (184, 180), (221, 178), (202, 191),
        (186, 199), (217.5, 199), (171.5, 180), (234, 178)],
    2: [(132, 178), (253, 180), (168, 164), (217.5, 164), (176, 180), (215, 180), (194, 191),
        (178, 199), (212, 199), (159, 181), (229, 180)],
    3: [(140, 174), (253.7, 174), (176, 165), (225, 163), (184.5, 180), (221.5, 179), (205.7, 192.5),
        (188.5, 200), (222.5, 200), (169, 181), (232, 178)],
}
# The line of his shoulders in the falling drawing, from sleeve to jaw.
FALLING = [((131, 159), (140, 157), (152, 158.5), (166, 169)),
           ((221, 169), (234, 159), (244, 157), (252, 157.5))]
CHIN, COLLAR, SHORTER = 154, 168, 6


def sheet(name):
    file = subprocess.run(['git', 'show', f'{SOURCE}:assets/companion/motion/{name}.webp'],
                          cwd=ROOT, check=True, capture_output=True).stdout
    return Image.open(io.BytesIO(file)).convert('RGBA')


def cell(image, n):
    x, y = n % 4 * W, n // 4 * H
    return np.asarray(image.crop((x, y, x + W, y + H))).astype(np.float32)


def premultiply(a):
    return np.dstack([a[..., :3] * a[..., 3:] / 255, a[..., 3]])


def picture(a):
    alpha = np.clip(a[..., 3], 0, 255)
    colour = np.where(alpha[..., None] > .5, a[..., :3] / np.maximum(alpha[..., None] / 255, 1e-3), 0)
    return Image.fromarray(np.dstack([np.clip(colour, 0, 255), alpha]).round().astype(np.uint8))


def head_of(a, left, right):
    """Hair, face and neck. left and right are where the collar meets his jaw."""
    r, g, b, alpha = (nd.gaussian_filter(a[..., k], .5) for k in range(4))
    # The jacket has far less blue in it than his skin.
    cloth = (b < .6 * g) & (g > .68 * r)
    # The dark lining of a raised collar lies along his jaw.
    cloth |= (r < 128) & (Y > 137) & ((X < left + 2) | (X > right - 2))
    shirt = (np.minimum(np.minimum(r, g), b) > 150) & (r - b < 60) & (Y > 160)
    head = (alpha > 40) & ~cloth & ~shirt
    head[200:] = False
    label = nd.label(nd.binary_opening(head, iterations=2))[0]
    middle = label[60:120, 170:215]
    head = nd.binary_fill_holes(label == np.bincount(middle[middle > 0]).argmax())
    # A jaw has no dents: close what its own shadow left open.
    hull = ConvexHull(np.argwhere(head & (Y > 140) & (Y < 173))).equations
    head |= ((np.stack([Y, X], 2) @ hull[:, :2].T + hull[:, 2]).max(2) <= .3) & (a[..., 3] > 40)
    return nd.gaussian_filter(head.astype(np.float32), 1) > .5


def lay_collar(a, flat, marks):
    """The jacket and shirt of the flat drawing round the neck, behind his own head."""
    face = head_of(flat, *(x for x, _ in FLAT[2:4]))
    face[159:] = False                    # the neck in the open shirt stays
    flat = flat.copy()
    flat[nd.binary_dilation(face), 3] = 0
    box = np.s_[120:230, 100:290]
    fit = RBFInterpolator(np.array(marks, float), np.array(FLAT, float), kernel='thin_plate_spline', smoothing=2)
    x, y = fit(np.stack([X[box].ravel(), Y[box].ravel()], 1).astype(float)).T
    collar = np.zeros_like(a)
    for k, band in enumerate(np.moveaxis(premultiply(flat), 2, 0)):
        collar[..., k][box] = nd.map_coordinates(band, [y, x], order=1).reshape(X[box].shape)
    left, right = marks[:2]
    # It melts into his own jacket below the lapels and before the sleeves.
    low = np.interp(X, [left[0], marks[7][0], marks[8][0], right[0]],
                    [left[1] + 7, marks[7][1] - 3, marks[8][1] - 3, right[1] + 7])
    share = np.clip((low + 4 - Y) / 8, 0, 1) * np.clip((X - left[0] - 3) / 7, 0, 1) * np.clip((right[0] - 3 - X) / 7, 0, 1)
    # Above the shoulders nothing of the raised collar stays.
    above = (Y < np.interp(X, [left[0], right[0]], [left[1], right[1]]) - 2) & (X > left[0] - 7) & (X < right[0] + 7)
    share = np.where(above, 1, share)[..., None]
    own = nd.gaussian_filter(head_of(a, marks[2][0], marks[3][0]).astype(np.float32), .8)[..., None]
    a = premultiply(a)
    head, body = a * own, a * (1 - own)
    return picture(head + (collar * share + body * (1 - share)) * (1 - head[..., 3:] / 255))


def trim_collar(a, jaw=(166, 221)):
    """Take away what stands above the line of his shoulders, but not his face."""
    keep = np.ones((H, W), np.float32)
    for line in FALLING:
        x, y = zip(*line)
        side = (X >= x[0]) & (X <= x[-1])
        keep = np.where(side, np.clip(Y - np.interp(X, x, y) + .5, 0, 1), keep)
    head = nd.gaussian_filter(head_of(a, *jaw).astype(np.float32), .8)
    return picture(premultiply(a) * np.maximum(keep, head)[..., None])


def shorten_neck(a):
    """Bring the head down and close the neck between chin and collar by as much."""
    a = premultiply(a)
    rows = np.arange(H, dtype=np.float32)
    rows = np.interp(rows, [0, SHORTER, CHIN + SHORTER, COLLAR, H - 1], [0, 0, CHIN, COLLAR, H - 1])
    low = np.floor(rows).astype(int)
    part = (rows - low)[:, None, None]
    return picture(a[low] * (1 - part) + a[np.minimum(low + 1, H - 1)] * part)


def save(name, image, changed):
    for n, new in changed.items():
        image.paste(new, (n % 4 * W, n // 4 * H))
    file = ROOT / f'assets/companion/motion/{name}.webp'
    image.save(file, quality=88, alpha_quality=92, method=6)
    print(file.relative_to(ROOT), file.stat().st_size, 'bytes')


if __name__ == '__main__':
    carry, look = sheet('carry'), sheet('look-up-down')
    flat = cell(carry, 7)
    save('carry', carry, {**{n: lay_collar(cell(carry, n), flat, marks) for n, marks in HANGING.items()},
                          4: trim_collar(cell(carry, 4))})
    save('look-up-down', look, {2: shorten_neck(cell(look, 2))})
