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
PURPLE = {'tool-hippo', 'tool-invismap', '271-sweets'}
# Nothing in these is purple, so purple on their teal is always the backdrop.
TEAL = {'262-winter-scarf', '270-seedling'}
# White breath: the drawing, then the box around it as left, top, right, bottom.
MIST = {'262-winter-scarf': (6, 238, 80, 318, 170)}
# The tops of the jump would leave the frame at full height.
LOWER = {'31-jump-for-joy': {2: 8, 3: 28, 4: 16}}
# He is drawn left of the middle and steps to the right. Begin where he stands.
ACROSS = {'24-step-aside': 31}
# Sheets 230 to 271 differ a little in size, and he drifts across some of them.
# Each is measured by itself: the height of the first drawing, the soles of both
# rows and the middle of his shoes in every drawing. Where a foot is in the air
# or he takes a step, the place to stand is given here, counted from 1.
MEASURED = [*range(230, 272), *range(278, 282)]
STANDS = {
    '241-work-breathe': {5: (199.5, 192), 6: (199.5, 192), 7: (199.5, 192)},
    '249-step-back': {3: (199, 192), 4: (160, 153), 5: (193, 153), 6: (193, 153), 7: (193, 153), 8: (175, 153)},
    '254-drop-pen': {5: (226, 192), 6: (212, 192)},
    '261-late-briefcase': {4: (194, 192), 5: (197, 192), 6: (204, 192), 7: (196, 192)},
    '263-windy-day': {4: (196, 192), 5: (196, 192)},
}
# In the air no sole gives his height, so the width of his face does. Every row
# is measured by itself. TOP is where his hair begins when he hangs from a hand,
# and in the first drawing of a sheet he hangs or is about to.
AIR = {'272-swing-left', '273-swing-right', '274-picked-up', '275-fall', '276-land', '277-thrown'}
EARS, EARS_UP, TOP = 111.5, 108.5, 15
HANGING = 470           # crown to toes when he hangs straight down
# The backdrop left yellow light on his fingertips and along his trousers in these.
YELLOW = {'274-picked-up', '275-fall', '276-land', '277-thrown'}
# And a violet sheen in his hair in these.
SHEEN = {'272-swing-left', '273-swing-right', '277-thrown', '279-look-up-right', '280-look-straight-up', '281-follow-overhead'}

def glow(c, m, apart, light):
    """Where yellow light or motion blur lies over the backdrop."""
    warm = (c[..., 0] - c[..., 2] > 12) & (apart > 1) & (light < 0)
    if light < -100:
        # The spinning wheel stands beside him. His hand on it isn't blurred.
        return warm & (c[..., 0] > 185) & (m > -25) & (np.arange(c.shape[1]) % 384 > 212)
    return warm & (c[..., 0] > 247) & (c[..., 1] < 222)

def cut(c, purple, glass, light, teal):
    """Colours without the backdrop, and how solid each pixel is."""
    r, g, b = c[..., 0], c[..., 1], c[..., 2]
    m = np.minimum(r, b) - g
    bg = m > 232
    apart = nd.distance_transform_edt(~bg)
    violet = (b - r > 15) & (m < 90) & (apart > 3.5) & (not teal)
    if purple:
        # Never between his shoes, where the backdrop shows in a narrow gap.
        above = np.arange(c.shape[0])[:, None] % 512 < 440
        violet |= (m < 135) & (apart > 3) & (g > 12) & above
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

def key(c, purple=False, glass=False, light=0, teal=False):
    m, bg, sure, near, solid, shade, hole, apart = cut(c, purple, glass, light, teal)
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

JACKET = (140, 118, 43)
def olive(rgb, a):
    """These sheets have a browner jacket. Give it the green of all the others."""
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    high, span = rgb.max(-1), np.maximum(rgb.max(-1) - rgb.min(-1), 1)
    hue = np.where((r >= g) & (g > b), 60 * (g - b) / span, 0)
    # Deeper in colour than skin and trousers, yellower than leather.
    share = np.clip((span / np.maximum(high, 1) - .55) / .08, 0, 1) * np.clip((hue - 28) / 5, 0, 1) * np.clip((205 - high) / 15, 0, 1)
    gain = np.array([JACKET[k] / np.median(rgb[..., k][(share > .9) & (a > 250)]) for k in range(3)], np.float32)
    share = nd.gaussian_filter(share, .7)[..., None]
    return rgb * (1 + (np.clip(gain, .78, 1.16) - 1) * share)

def ripen(rgb, a):
    """Yellow rims take the hue of his skin or his trousers and keep their own light."""
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    solid, weights = a > 60, np.array([.3, .59, .11], np.float32)
    span = np.maximum(r - b, 1)
    hue = 60 * (g - b) / span
    bright = solid & (r >= g) & (g > b) & (r > 150)
    yellow = bright & (hue > 30) & (span / np.maximum(r, 1) > .3)
    skin = bright & (hue > 4) & (hue < 24) & (span > 40) & (r > 185)
    # His trousers are one large yellow area, a fingertip is a small one beside skin.
    parts, n = nd.label(yellow)
    index = range(1, n + 1)
    small = nd.sum(yellow, parts, index) < 260
    beside = nd.maximum(nd.binary_dilation(skin, iterations=2), parts, index) > 0
    large, m = nd.label(bright & (hue > 22) & (hue < 48))
    cloth = np.concatenate([[False], nd.sum(large > 0, large, range(1, m + 1)) > 3000])[large]
    tip = np.concatenate([[False], small & beside])[parts] & (r > 205) & ~nd.binary_dilation(cloth, iterations=6)
    tip |= nd.binary_dilation(tip, iterations=2) & yellow & ~cloth
    rim = yellow & ~tip & (nd.distance_transform_edt(solid) < 4) & (hue > 38)
    cloth = bright & (hue > 28) & (hue < 37) & (nd.distance_transform_edt(solid) > 4)
    for where, source in (tip, skin & ~nd.binary_dilation(tip, iterations=2)), (rim, cloth):
        far, idx = nd.distance_transform_edt(~source, return_indices=True)
        where = where & (far < 40)
        near = rgb[idx[0], idx[1]][where]
        light = (rgb[where] @ weights) / np.maximum(near @ weights, 1)
        rgb[where] = near * np.clip(light, .7, 1.12)[:, None]
    return rgb.clip(0, 255)

def bake(path):
    name = os.path.basename(path)[:-4]
    page = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    # A backdrop that isn't quite magenta would stay behind as a faint haze.
    haze = float(np.median(page[:12, :, 1]))
    if haze > 6:
        share = np.clip((np.minimum(page[..., 0], page[..., 2]) - page[..., 1]) / (252 - haze), 0, 1)
        page[..., 1] = np.clip(page[..., 1] - haze * share, 0, 255)
    pre = key(page, name in PURPLE, name in GLASS, LIGHT.get(name, 0), name in TEAL)
    s = 466 / SMALL.get(name, HEIGHT)
    left_by = ACROSS.get(name, 0)
    number = re.match(r'\d+', name)
    own = measure(pre, name) if number and int(number[0]) in MEASURED else None
    places = [(own[0], own[1][i] - 491.5 / own[0], own[2][i]) for i in range(8)] if own else hang(pre, name) if name in AIR else None
    if name in MIST:
        mist(page, pre, MIST[name])
    sheet = np.zeros((1024, 1536, 4), np.float32)
    for i in range(8):
        top, left = i // 4 * 512, i % 4 * 384
        cell = pre[top:top + 512, left:left + 384]
        drop = LOWER.get(name, {}).get(i, 0)
        warp = (1 / s, 0, 192 - (192 + left_by) / s, 0, 1 / s, SOLES - (491.5 + drop) / s)
        if places:
            s, over, (at, to) = places[i]
            warp = (1 / s, 0, at - to / s, 0, 1 / s, over)
        size = np.dstack([np.asarray(Image.fromarray(cell[..., k]).transform((384, 512), Image.AFFINE, warp, Image.BICUBIC)) for k in range(4)])
        if places:
            size = dust(size)
        size[:2] = size[-2:] = 0
        size[:, :2] = size[:, -2:] = 0
        sheet[top:top + 512, left:left + 384] = size
    a = sheet[..., 3:].clip(0, 255)
    rgb = np.where(a > 1, sheet[..., :3] * 255 / np.maximum(a, 1), 0).clip(0, 255)
    a[a < 5] = 0
    if name in YELLOW:
        rgb = ripen(rgb, a[..., 0])
    if name in SHEEN:
        green = rgb[..., 1]
        hair = (green < 72) & (np.arange(1024)[:, None] % 512 < 175) & (rgb[..., 0] < 1.55 * green + 14)
        for k, most in (0, 1.2), (2, .96):
            rgb[..., k] = np.where(hair, np.minimum(rgb[..., k], green * most), rgb[..., k])
    rgb = match(rgb, a[..., 0])
    if number and int(number[0]) > 271:
        rgb = olive(rgb, a[..., 0]).clip(0, 255)
    if name in TEAL:
        r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
        light = rgb @ np.array([.3, .59, .11], np.float32)
        tinted = (b > g + 6) & (r > g * .55) & (light < 150)
        rgb[tinted] = (light[..., None] * np.array([.17, 1.3, 1.36], np.float32))[tinted]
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

def mist(c, pre, spot):
    """Breath is white over the backdrop, so its green says how thick it is."""
    n, x0, y0, x1, y1 = spot
    top, left = (n - 1) // 4 * 512, (n - 1) % 4 * 384
    box = np.s_[top + y0:top + y1, left + x0:left + x1]
    r, g, b = np.moveaxis(c[box], -1, 0)
    # His face is never as blue as the backdrop behind the breath.
    away = nd.binary_opening((b > 205) & (r > 205), iterations=1)
    thick = np.clip((g - 14) / 225, 0, 1) * away
    pre[box] = np.where(away[..., None], np.repeat(thick[..., None] * 255, 4, -1), pre[box])

def dust(cell):
    """Specks and lines the backdrop left behind. His things are solid."""
    parts, n = nd.label(cell[..., 3] > 3, np.ones((3, 3)))
    if n:
        index = range(1, n + 1)
        keep = (nd.maximum(cell[..., 3], parts, index) > 150) & (nd.sum(parts > 0, parts, index) > 40)
        cell[~np.concatenate([[False], keep])[parts]] = 0
    return cell

def measure(pre, name):
    """Scale, soles and the middle of his shoes for each drawing of a new sheet."""
    soles, middles = [], []
    for i in range(8):
        cell = pre[i // 4 * 512:i // 4 * 512 + 512, i % 4 * 384:i % 4 * 384 + 384]
        solid = cell[..., 3] > 128
        rows = np.nonzero(solid.sum(1) > 4)[0]
        if not i:
            top = rows[0]
        soles.append(rows[-1] + 1)
        r, g, b = cell[..., 0], cell[..., 1], cell[..., 2]
        shoe = solid & (r - g > 18) & (r - b > 25) & (r < 175) & (r > 45)
        cols = np.nonzero(shoe[rows[-1] - 34:rows[-1] + 1].sum(0) > 5)[0]
        middles.append(((cols[0] + cols[-1] + 1) / 2, 192))
    for n, spot in STANDS.get(name, {}).items():
        middles[n - 1] = spot
    # One line of soles for each row: a lifted foot does not move the floor.
    floor = [float(np.median(soles[:4]))] * 4 + [float(np.median(soles[4:]))] * 4
    return 466 / (soles[0] - top), floor, middles

def hang(pre, name):
    """Scale, first row and middle for each drawing of a sheet that leaves the ground."""
    tops, soles, faces = [], [], []
    for i in range(8):
        solid = pre[i // 4 * 512:i // 4 * 512 + 512, i % 4 * 384:i % 4 * 384 + 384, 3] > 128
        rows = np.nonzero(solid.sum(1) > 4)[0]
        tops.append(rows[0])
        soles.append(rows[-1] + 1)
        wide = []
        for row in solid[rows[0] + 40:rows[0] + 80]:
            cols = np.nonzero(row)[0]
            wide.append(max(map(len, np.split(cols, np.nonzero(np.diff(cols) > 1)[0] + 1))))
        faces.append(max(wide))
    places = []
    for i in range(8):
        row = slice(i // 4 * 4, i // 4 * 4 + 4)
        if name == '276-land':
            # Both feet are on the floor.
            s = EARS / np.median(faces[row])
            places.append((s, np.median(soles[row]) - 491.5 / s, (192, 192)))
        else:
            # The artist gave him a larger head in some sheets and longer legs in
            # others. Meet in the middle, so neither jumps when the sheet changes.
            # He keeps the height he has in the drawing, above or below the first.
            straight = 7 if name in ('274-picked-up', '277-thrown') else 0
            s = (EARS_UP / np.median(faces) * HANGING / (soles[straight] - tops[straight])) ** .5
            places.append((s, tops[straight if name == '274-picked-up' else 0] - TOP / s, (192, 192)))
    return places

def left(path):
    a = np.array(Image.open(path).convert('RGBA'))[..., 3] > 60
    drawings = a.reshape(2, 512, 4, 384).sum((0, 1, 2))
    return int(np.nonzero(drawings > 3)[0][0])

# Where his hand arrives in the films beside a tool: how far right, from which
# row to which, and the film. The props differ in height, so not every hand
# meets every prop. The letter is what amr-props.js calls the spot.
HANDS = {'p':(334, 205, 233, 'press-mid'), 'w':(322, 245, 285, 'work-breathe'),
    'h':(305, 158, 202, 'reach-high'), 'l':(306, 338, 382, 'reach-low')}
def contacts(tool, place, reach):
    a = np.array(Image.open(os.path.join(ROOT, 'assets/companion/tools', tool + '.webp')).convert('RGBA'))[:512, :384, 3] > 120
    top, spots = 0, ''
    for bottom, start in zip(place[1::2], place[2::2]):
        a[top:bottom, :start] = False
        top = bottom
    for spot, (tip, first, last, film) in HANDS.items():
        x = tip + max(place[0] - 192, 4 - reach['motion/' + film])
        if a[first:last, max(0, x - 18):x + 18].sum() > 40:
            spots += spot
    return spots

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
    reach = {'motion/' + os.path.basename(p)[:-5]: left(p)
        for p in glob.glob(os.path.join(MOTION, '*.webp')) if os.path.basename(p) not in ('stand.webp', 'lips.webp')}
    source = store(source, 'reach', reach)
    source = store(source, 'hands', {tool: contacts(tool, place, reach) for tool, place in places.items() if len(place) > 1})
    with open(PROPS, 'w') as f:
        f.write(source)
