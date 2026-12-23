#!/usr/bin/env python3
"""Turn Amr's magenta sprite sheets into the transparent sheets the site shows.

    python3 scripts/art/amr-sheets.py <folder with the .png sheets> [name ...]

Every sheet is 1536 x 1024: eight 384 x 512 drawings on plain #FF00FF. The site
keeps that size. Amr stands 466 high with his soles at 491, like the standing
figure in amr-stand.js, so a gesture can begin and end at rest.

    08-walk-a.png     becomes  assets/companion/motion/walk-a.webp
    tool-roi.png      becomes  assets/companion/tools/roi.webp

For a tool it also measures where he stands and the line between him and his
prop, and writes both into js/mascot/amr-props.js. Afterwards update
scripts/amr-figure-hashes.json. Needs Pillow, numpy and scipy.
"""
import glob, json, os, re, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image
from scipy import ndimage as nd

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
PROPS = os.path.join(ROOT, 'js/mascot/amr-props.js')
MOTION = os.path.join(ROOT, 'assets/companion/motion')

HEIGHT = 458            # crown to sole in the drawings
SOLES = 486.5
SMALL = {'02-fidget': 450, '31-jump-for-joy': 419}
# In these the drawing itself is purple. Everywhere else it is light from the backdrop.
PURPLE = {'tool-hippo', 'tool-invismap'}
# The tops of the jump would leave the frame at full height.
LOWER = {'31-jump-for-joy': {2: 8, 3: 28, 4: 16}}
# He is drawn left of the middle and steps to the right. Begin where he stands.
ACROSS = {'24-step-aside': 31}

def glow(c, m, apart, light):
    """Where yellow light or motion blur lies over the backdrop."""
    warm = (c[..., 0] - c[..., 2] > 12) & (apart > 1) & (light < 0)
    if light < -100:
        # The spinning wheel stands beside him. His hand on it isn't blurred.
        return warm & (c[..., 0] > 185) & (m > -25) & (np.arange(c.shape[1]) % 384 > 212)
    return warm & (c[..., 0] > 247) & (c[..., 1] < 222)

def cut(c, purple, glass, light):
    """Colours without the backdrop, and how solid each pixel is."""
    r, g, b = c[..., 0], c[..., 1], c[..., 2]
    m = np.minimum(r, b) - g
    bg = m > 232
    apart = nd.distance_transform_edt(~bg)
    violet = (b - r > 15) & (m < 90) & (apart > 3.5)
    if purple:
        violet |= (m < 135) & (apart > 3) & (g > 12)
    # Red and skin turn pink long before they turn purple.
    pink = (r - g > 60) & (m > -8)
    sure = (apart > 2.2) & (m < 12) & ~pink | violet
    if glass:
        beam = glow(c, m, apart, light)
        sure &= ~beam
    idx = nd.distance_transform_edt(~sure, return_distances=False, return_indices=True)
    near = c[idx[0], idx[1]]
    base = np.minimum(near[..., 0], near[..., 2]) - near[..., 1]
    base = np.where(violet[idx[0], idx[1]], base, np.minimum(base, 12))
    if glass:
        base = np.where(apart > 3, 0, base)
        base = np.where(beam, np.minimum(base, light), base)
    solid = 1 - np.clip((m - base) / (252 - base), 0, 1)
    # A shadow is the backdrop made darker, with no green of its own.
    shade = ~sure & (g < 26) & (np.abs(r - b) < 46) & (m > 45) & (np.maximum(r, b) < 236)
    solid = np.where(shade, np.minimum(solid, 1 - np.minimum(r, b) / 255), solid)
    # Light thrown on a solid part, such as the inside of a hand, isn't a hole.
    hole = nd.binary_dilation(m > 150, iterations=3)
    return m, bg, sure, near, solid, shade, hole, apart

def key(c, purple=False, glass=False, light=0):
    m, bg, sure, near, solid, shade, hole, apart = cut(c, purple, glass, light)
    a = np.where(sure, 1, solid)
    if not glass:
        a = np.where(~hole & ~shade & (apart > 3), 1, a)
    a = np.where(bg | (a < .035), 0, np.where(a > .965, 1, a))[..., None]
    back = np.array([255, 0, 255], np.float32)
    own = np.clip((c - (1 - a) * back) / np.maximum(a, .02), 0, 255)
    # What is left of the backdrop takes the hue of the nearest clean colour
    # and keeps its own light and shade.
    light = c @ np.array([.3, .59, .11], np.float32)
    lit = near @ np.array([.3, .59, .11], np.float32)
    ownlight = own @ np.array([.3, .59, .11], np.float32)
    spill = np.minimum(own[..., 0], own[..., 2]) - own[..., 1]
    nearm = np.minimum(near[..., 0], near[..., 2]) - near[..., 1]
    excess = np.clip((spill - np.maximum(nearm, 0) - 4) / 26, 0, 1)
    if glass:
        excess *= .85 * (a[..., 0] > .9)
    ratio = np.clip((ownlight + 14) / (lit + 14), .62, 1.12)[..., None]
    toned = np.clip(near * ratio, 0, 255)
    w = np.where(a[..., 0] < .4, 1 if not glass else 0, excess)
    w = np.where(sure, 0, w)[..., None]
    fg = own * (1 - w) + toned * w
    if glass:
        # Glass keeps its unmixed colour, without a pink cast.
        cast = np.clip(np.minimum(fg[..., 0], fg[..., 2]) - fg[..., 1], 0, None) * ~sure
        fg[..., 0] -= cast; fg[..., 2] -= cast * .8
    fg[shade] = np.minimum(fg[shade], 18)
    return np.dstack([fg * a, a * 255]).astype(np.float32)

# Sheets with parts the backdrop shows through, and how yellow their light is.
GLASS = {'tool-' + n for n in 'onyx flow bubblesim bubblekit flywheel factspentest shadowrisk labaudit future empiricism batchgauge'.split()}
LIGHT = {'tool-factspentest': -80, 'tool-shadowrisk': -80, 'tool-flywheel': -185, 'tool-bubblekit': -70}

# Skin and trousers of the reference portrait, as the middle red, green and blue.
SKIN, TROUSERS = (212, 152, 120), (236, 186, 123)

def match(rgb, a):
    """Give the sheet the reference's skin and trousers, so a change of sheet doesn't show."""
    c = rgb.astype(np.float32)
    high, low = c.max(-1), c.min(-1)
    r, g, b = c[..., 0], c[..., 1], c[..., 2]
    span = np.maximum(high - low, 1)
    hue, depth = np.where(high == r, 60 * (g - b) / span, 999), span / np.maximum(high, 1)
    row = np.arange(1024)[:, None] % 512
    solid = a > 250
    skin = solid & (hue > 4) & (hue < 34) & (depth > .2) & (depth < .68) & (high > 150) & (row > 50) & (row < 175)
    cloth = solid & (hue > 24) & (hue < 44) & (depth > .25) & (depth < .68) & (high > 185) & (row > 270) & (row < 470)
    for k in range(3):
        gain = (np.mean([SKIN[k] / np.median(c[skin][:, k]), TROUSERS[k] / np.median(c[cloth][:, k])]))
        gain = np.clip(gain, .92, 1.08)
        # White stays white.
        c[..., k] *= 1 + (gain - 1) * np.clip((255 - c[..., k]) / 18, 0, 1)
    return c.clip(0, 255)

def bake(path):
    name = os.path.basename(path)[:-4]
    pre = key(np.asarray(Image.open(path).convert('RGB')).astype(np.float32), name in PURPLE, name in GLASS, LIGHT.get(name, 0))
    s = 466 / SMALL.get(name, HEIGHT)
    left_by = ACROSS.get(name, 0)
    sheet = np.zeros((1024, 1536, 4), np.float32)
    for i in range(8):
        top, left = i // 4 * 512, i % 4 * 384
        cell = pre[top:top + 512, left:left + 384]
        drop = LOWER.get(name, {}).get(i, 0)
        warp = (1 / s, 0, 192 - (192 + left_by) / s, 0, 1 / s, SOLES - (491.5 + drop) / s)
        size = np.dstack([np.asarray(Image.fromarray(cell[..., k]).transform((384, 512), Image.AFFINE, warp, Image.BICUBIC)) for k in range(4)])
        size[:2] = size[-2:] = 0
        size[:, :2] = size[:, -2:] = 0
        sheet[top:top + 512, left:left + 384] = size
    a = sheet[..., 3:].clip(0, 255)
    rgb = np.where(a > 1, sheet[..., :3] * 255 / np.maximum(a, 1), 0).clip(0, 255)
    a[a < 5] = 0
    rgb = match(rgb, a[..., 0])
    image = Image.fromarray(np.dstack([rgb, a]).round().astype(np.uint8), 'RGBA')
    kind, title = name.split('-', 1)
    file = 'assets/companion/' + ('tools/' if kind == 'tool' else 'motion/') + title + '.webp'
    os.makedirs(os.path.dirname(os.path.join(ROOT, file)), exist_ok=True)
    image.save(os.path.join(ROOT, file), quality=80, alpha_quality=88, method=6)
    return file, title if kind == 'tool' else '', place(np.asarray(image)[:512, :384, 3]) if kind == 'tool' else None

def place(a):
    """[middle of his shoes, then the prop's bands as bottom, left, bottom, left ...].

    In every tool sheet he stands left of the prop. A band is a strip of the
    rest drawing where one straight line keeps the two apart. When they touch
    there are no bands: he holds the prop, and nothing can be shown without it.
    """
    parts, n = nd.label(a > 110)
    size = nd.sum(a > 110, parts, range(1, n + 1))
    where = nd.find_objects(parts)
    him = min((i for i in range(n) if size[i] > 15000), key=lambda i: where[i][0].start)
    amr = parts == him + 1
    others = (parts > 0) & ~amr
    prop = (a > 12) & ~nd.binary_dilation(amr, iterations=3) & (nd.distance_transform_edt(~others) < 6)
    rows, cols = np.nonzero(amr)
    shoes = cols[rows > rows.max() - 14]
    out = [int(round((shoes.min() + shoes.max()) / 2))]
    if prop.sum() < 400:
        return out
    at = np.arange(384)
    ends = nd.maximum_filter1d(np.where(amr, at, -1).max(1), 3)
    starts = nd.minimum_filter1d(np.where(prop, at, 999).min(1), 3)
    y = 0
    while y < 512:
        low, high, top = -1, 999, y
        # Four rows at a time, so a band also begins on a whole pixel at half size.
        while y < 512 and max(low, ends[y:y + 4].max()) + 2 < min(high, starts[y:y + 4].min()):
            low, high = max(low, ends[y:y + 4].max()), min(high, starts[y:y + 4].min())
            y += 4
        if y == top:
            raise SystemExit('He overlaps his prop at row %d' % y)
        # The soft edge of his sleeve reaches three columns further than the count above.
        out += [y, int(max(low + 3, round((low + high) / 2) if high < 999 else 200))]
    return out

def left(path):
    a = np.array(Image.open(path).convert('RGBA'))[..., 3] > 60
    drawings = a.reshape(2, 512, 4, 384).sum((0, 1, 2))
    return int(np.nonzero(drawings > 3)[0][0])

def store(source, name, table):
    lines = ',\n        '.join(json.dumps(k) + ':' + json.dumps(v, separators=(',', ':')) for k, v in sorted(table.items()))
    found = re.search(r'const ' + name + r'=(\{.*?\});', source, re.S)
    return source[:found.start(1)] + '{\n        ' + lines + '\n    }' + source[found.end(1):]

if __name__ == '__main__':
    folder, *names = sys.argv[1:]
    jobs = [p for p in sorted(glob.glob(os.path.join(folder, '**', '*.png'), recursive=True))
            if not names or os.path.basename(p)[:-4] in names]
    source = open(PROPS).read()
    found = re.search(r'const places=(\{.*?\});', source, re.S)
    places = json.loads(found[1])
    with ProcessPoolExecutor() as pool:
        for file, tool, spot in pool.map(bake, jobs):
            print(file, os.path.getsize(os.path.join(ROOT, file)) // 1024, 'KB')
            if tool:
                places[tool] = spot
    source = store(source, 'places', places)
    source = store(source, 'reach', {'motion/' + os.path.basename(p)[:-5]: left(p)
        for p in glob.glob(os.path.join(MOTION, '*.webp')) if not p.endswith('/stand.webp')})
    with open(PROPS, 'w') as f:
        f.write(source)
