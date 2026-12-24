"""Cut Amr's standing figure into the parts that js/mascot/amr-stand.js moves.

    python3 scripts/art/amr-stand.py <reference.png> [--spec spec.json]

The reference is the approved full-body drawing on a flat blue ground (1536 px
high). His heads and necks come from the movement sheets in the same folder, so
a turn of the head and a gesture show one and the same man.
Writes assets/companion/motion/stand.webp. --spec saves where each part sits in
the sheet and on the 384 x 512 stage: copy those numbers into amr-stand.js when
the drawing changes. Needs numpy, scipy and Pillow.
"""
import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

ROOT = Path(__file__).resolve().parents[2]
FACE = ROOT / 'assets/amr-279'
SHEET = ROOT / 'assets/companion/motion/stand.webp'
GROUND = np.array([10, 147, 255], np.float32)
MARK = 1.024          # the cut lines below were measured on a 1500 px copy
SOLE, TALL = 491, 466  # where the soles land on the stage, and his height there
HEAD_AT, HEAD_SCALE = (340.2, 128.23), 1.5  # the modular head over the drawn one

MOTION = ROOT / 'assets/companion/motion'
# Every head comes with its own neck, from the movement sheets: sheet, drawing.
HEADS = {
    'front': ('look-up-down', 0),
    'left-1': ('look-left', 1), 'left-2': ('look-left', 5), 'left-3': ('look-left', 4), 'left-4': ('look-left', 3),
    'right-1': ('look-right', 1), 'right-2': ('look-right', 5), 'right-3': ('look-right', 4), 'right-4': ('look-right', 3),
    'up-1': ('look-up-down', 1), 'up-2': ('look-up-down', 2), 'down-1': ('look-up-down', 5), 'down-2': ('look-up-down', 6),
    'down-left-1': ('follow-slider', 2), 'down-left-2': ('follow-slider', 1),
    'down-right-1': ('follow-slider', 4), 'down-right-2': ('follow-slider', 5),
    'pleased': ('pleased-concerned', 2), 'grin': ('wave', 3), 'laugh': ('startle', 6), 'worry': ('pleased-concerned', 5),
    'surprise': ('wait-result', 6), 'curious': ('listen-think', 1), 'brows': ('press-button', 6),
    'weigh': ('wait-result', 3), 'proud': ('listen-think', 3), 'content': ('pat', 2),
}
# Up and to the side, from Amr's sheets 105 and 106 (drawings 7 and 8). The neck
# in those is a narrow tube, so these heads go on the neck of 'up-2': where the
# head goes on the stage, and how far it is moved.
ASIDE = Path(__file__).resolve().with_name('amr-up-aside.webp')
RAISED = {'up-left-1': (0, 2, -6), 'up-left-2': (1, 2, -6), 'up-right-1': (2, 6, -6), 'up-right-2': (3, 6, -6)}
FACE_WIDTH = 113      # from ear to ear in a front drawing, the same for every sheet
SQUARE = (229.9, 212) # the middle of the pocket square on the reference's jacket
ARM = [(250, 640), (352, 640), (368, 700), (371, 745), (366, 790), (357, 840), (358, 868), (371, 908),
       (384, 955), (382, 982), (368, 1010), (330, 1020), (250, 1000)]


def cut_out(path):
    """Colour and coverage of the figure, with the blue ground taken out."""
    im = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    near = np.abs(im - GROUND).max(2) < 26
    back = near | ((im[..., 2] > im[..., 0] + 70) & (im[..., 2] > im[..., 1] + 28))
    label, count = nd.label(back)
    sizes = nd.sum(back, label, range(1, count + 1))
    back = np.isin(label, [i + 1 for i, size in enumerate(sizes) if size > 30])
    # Each edge pixel is a mix of the ground and the nearest solid colour.
    core = ~nd.binary_dilation(back, iterations=4)
    iy, ix = nd.distance_transform_edt(~core, return_distances=False, return_indices=True)
    solid = im[iy, ix]
    v = solid - GROUND
    alpha = np.clip(((im - GROUND) * v).sum(2) / np.maximum(1, (v * v).sum(2)), 0, 1)
    alpha[back & near] = 0
    alpha[core] = 1
    alpha = np.where(alpha > .97, 1, np.where(alpha < .05, 0, alpha))
    colour = np.where(alpha[..., None] > .02,
                      (im - (1 - alpha[..., None]) * GROUND) / np.maximum(alpha[..., None], .02), 0)
    edge = ((alpha > 0) & (alpha < 1)) | (nd.binary_dilation(back, iterations=7) & (alpha > 0))
    colour[..., 2] = np.where(edge, np.minimum(colour[..., 2], solid[..., 2] + 10), colour[..., 2])
    colour = np.where((alpha < .6)[..., None] & edge[..., None], .3 * colour + .7 * solid, colour)
    colour = np.clip(colour, 0, 255)
    # Blue light bounced from the floor up under the soles.
    floor = np.zeros_like(back)
    floor[1340:] = True
    light = colour.mean(2)
    cast = floor & (colour[..., 2] > colour[..., 0])
    colour[cast] = np.stack([light[cast] * 1.15, light[cast] * .95, light[cast] * .85], 1)
    alpha[1396:][colour[1396:].mean(2) > 150] = 0
    return colour, alpha


def resize(rgba, width, height):
    """Resize premultiplied float RGBA, so hidden colours never bleed in."""
    bands = [np.asarray(Image.fromarray(rgba[..., i].astype(np.float32)).resize((width, height), Image.LANCZOS))
             for i in range(4)]
    alpha = np.clip(bands[3], 0, 255)
    rgb = np.stack(bands[:3], 2) / np.maximum(alpha[..., None] / 255, 1e-3)
    return Image.fromarray(np.dstack([np.clip(rgb, 0, 255), alpha]).astype(np.uint8))


def split_body(colour, alpha, head):
    """Torso, legs and the free arm, each finished where the next one covers it."""
    yy, xx = np.mgrid[:alpha.shape[0], :alpha.shape[1]]
    # Lose the drawn head, and grow a collar and neck under the new chin.
    cover = np.zeros(alpha.shape, np.float32)
    h = np.asarray(head)[..., 3] / 255
    x, y = map(round, HEAD_AT)
    cover[y:y + h.shape[0], x:x + h.shape[1]] = h
    zone = nd.binary_dilation(cover > .02, iterations=4)
    body = alpha.copy()
    body[zone] = 0
    body[:505] = 0
    away, (iy, ix) = nd.distance_transform_edt(~((alpha > .98) & ~zone & (yy > 515)), return_indices=True)
    neck = zone & (yy > 470) & (np.abs(xx - 503) < 43) & (away < 70)
    skin = colour.copy()
    skin[neck] = nd.gaussian_filter(colour[iy, ix], (2, 2, 0))[neck]
    body = np.where(neck, 1, body)

    mask = Image.new('L', (alpha.shape[1], alpha.shape[0]))
    ImageDraw.Draw(mask).polygon([(px * MARK, py * MARK) for px, py in ARM], fill=255)
    arm = np.asarray(mask) > 0
    arm_alpha = np.where(arm, alpha, 0)
    arm_alpha[(yy > 1001) & (xx > 362)] = 0
    # The sleeve fades into the shoulder, which stays on the torso.
    arm_alpha = np.where((yy < 664) & arm, arm_alpha * np.clip((yy - 642) / 20, 0, 1), arm_alpha)

    # Carry the jacket and trouser edge under the arm, so a swing shows cloth.
    keep = (body > .98) & ~nd.binary_dilation(arm, iterations=9) & (yy > 640)
    away, (jy, jx) = nd.distance_transform_edt(~keep, return_indices=True)
    under = arm & (away < 24) & (jx >= xx) & (yy < 1015)
    seam = (nd.binary_dilation(arm, iterations=9) & ~arm & (jx >= xx) & (yy > 655) & (yy < 1015) & (body > .5))
    whole = body.copy()
    whole[arm] = 0
    whole = np.where(under & (yy > 655), 1, whole)
    cloth = np.where(((under & (yy > 655)) | seam)[..., None], colour[jy, jx], skin)
    shoulder = (yy <= 700) & arm
    whole[shoulder] = body[shoulder]

    # Trousers and shoes sway from the ankle. Jacket, shirt and belt ride above.
    r, g, b = cloth[..., 0], cloth[..., 1], cloth[..., 2]
    trouser = ((r > 150) & (g / np.maximum(r, 1) > .62) & (b / np.maximum(r, 1) < .66) & (r - g > 22) & (yy > 815))
    trouser = nd.binary_opening(trouser, iterations=2)
    label, count = nd.label(trouser)
    trouser = label == 1 + np.argmax(nd.sum(trouser, label, range(1, count + 1)))
    soft = nd.gaussian_filter(np.where(trouser, np.clip((890 - yy) / 50, 0, 1), 1).astype(np.float32), 1.2)
    torso = np.where(yy > 985, 0, whole * soft)
    torso[(yy > 890) & trouser] = 0
    torso[(yy > 945) & (xx > 445) & (xx < 600)] = 0
    legs = np.where(yy < 800, 0, whole)
    tan = cloth.copy()
    jacket = (yy > 800) & (yy < 985) & ~trouser & (whole > .9)
    clean = trouser & (whole > .98) & (r > 205)
    ky, kx = nd.distance_transform_edt(~clean, return_distances=False, return_indices=True)
    hidden = jacket & (xx > 352) & (xx < 650)
    tan[hidden] = nd.gaussian_filter(cloth[ky, kx], (3, 3, 0))[hidden]
    legs[jacket & ~hidden] = 0
    pocket = (yy > 860) & (yy < 1050) & (xx >= 378) & (xx < 420) & ~clean & (whole > .5)
    tan[pocket] = nd.gaussian_filter(cloth[ky, kx], (2, 2, 0))[pocket]
    legs[(yy < 1015) & (xx < 378)] = 0
    legs[(yy < 985) & (xx > 650)] = 0
    return {'torso': (cloth, torso, (280, 472, 744, 990)), 'legs': (tan, legs, (300, 800, 700, 1412)),
            'arm': (colour, arm_alpha, (280, 640, 400, 1050))}


def drawing(sheet, n):
    image = Image.open(MOTION / (sheet + '.webp')).convert('RGBA')
    x, y = n % 4 * 384, n // 4 * 512
    return np.asarray(image.crop((x, y, x + 384, y + 512))).astype(np.float32)


def find_head(a):
    """Head and neck: everything that is not shirt, jacket or pocket square."""
    r, g, b, alpha = (a[..., k] for k in range(4))
    solid, least = alpha > 120, a[..., :3].min(2)
    below = np.arange(512)[:, None] >= 150
    cloth = solid & below & ((least > 165) & (r - b < 52) | (b < .53 * g) & (g > .8 * r) & (g > 38) | (g > r + 25) & (b > r + 15))
    skin = (r - g > 10) & (g < .87 * r) & (r > 45) & ~cloth & ~((least > 150) & (r - b < 62))
    mask = (alpha > 40) & ~nd.binary_closing(cloth, iterations=1)
    mask[172:] &= skin[172:]
    mask[225:] = False
    mask = nd.binary_opening(mask, np.ones((3, 3)))

    def face(m):
        label = nd.label(m)[0]
        middle = label[80:120, 170:210]
        return label == np.bincount(middle[middle > 0]).argmax()

    mask = nd.binary_fill_holes(face(mask))
    mask[150:] = (nd.gaussian_filter(mask.astype(np.float32), 1.5) > .5)[150:]
    return face(mask)


def face_scale(sheet, known={}):
    if sheet not in known:
        wide = [np.ptp(np.nonzero(find_head(drawing(sheet, n)).any(0))[0]) + 1 for n in (0, 7)]
        known[sheet] = FACE_WIDTH / np.mean(wide)
    return known[sheet]


def collar(a, mask):
    """The lowest point of the neck and the middle of the pocket square."""
    low = np.nonzero(mask.any(1))[0][-1]
    r, g, b, alpha = (a[..., k] for k in range(4))
    teal = (alpha > 120) & (g > r + 25) & (b > r + 15)
    teal[:190] = teal[245:] = False
    ys, xs = np.nonzero(teal)
    return np.nonzero(mask[low - 5:low + 1].any(0))[0].mean(), low, xs.mean(), ys.mean()


def place(a, scale, dx, dy):
    """The drawing on the stage of the figure, premultiplied while it moves."""
    bands = [np.asarray(Image.fromarray(band).transform((384, 512), Image.AFFINE, (1 / scale, 0, -dx / scale, 0, 1 / scale, -dy / scale), Image.BICUBIC))
             for band in (*(a[..., k] * a[..., 3] / 255 for k in range(3)), a[..., 3])]
    alpha = np.clip(bands[3], 0, 255)
    return np.dstack([np.clip(np.stack(bands[:3], 2) / np.maximum(alpha[..., None] / 255, 1e-3), 0, 255), alpha])


def add_neck(torso):
    """His own neck in an open collar, from the drawing in which he looks up."""
    a = drawing(*HEADS['up-2'])
    mask, scale = find_head(a), face_scale(HEADS['up-2'][0])
    x, low, sx, sy = collar(a, mask)
    dx, dy = SQUARE[0] - sx * scale, SQUARE[1] - sy * scale
    drawn = place(a, scale, dx, dy)
    neck = place(np.dstack([a[..., :3], mask * 255.]), scale, dx, dy)[..., 3] > 76
    yy, xx = np.mgrid[:512, :384]
    near = np.abs(xx - 190) < np.interp(yy, [160, 176, 196, 206], [30, 34, 26, 20])
    share = nd.gaussian_filter((near & (yy > 164) & (yy < 204)).astype(np.float32), 2.2)
    share = np.where((yy < 176) & neck, near * np.clip((yy - 163) / 7, 0, 1), share)
    rest = torso.copy()
    rest[(yy < 177) & (np.abs(xx - 190) < 30), 3] = 0
    one, two = drawn[..., 3] * share, rest[..., 3] * (1 - share)
    alpha = one + two
    colour = (drawn[..., :3] * one[..., None] + rest[..., :3] * two[..., None]) / np.maximum(alpha[..., None], .1)
    # Where the head pieces keep the lowest point of their neck.
    front = drawing(*HEADS['front'])
    fx, flow, _, _ = collar(front, find_head(front))
    return np.dstack([colour, np.clip(alpha, 0, 255)]), (fx * scale + dx, flow * scale + dy)


def raise_neck(up):
    """The neck of the raised head, straight up to where the next head covers it."""
    neck, top = up.copy(), 164
    row = nd.gaussian_filter1d(up[top:top + 4].mean(0), 1, axis=0)
    for y in range(128, top):
        neck[y] = row
        neck[y, :, :3] *= 1 - .18 * min(1, (top - y) / 22)
    neck[:128] = 0
    return neck


def raised(n, dx, dy, neck, tone):
    """One of the heads that look up and to the side, on that neck."""
    a = np.asarray(Image.open(ASIDE).convert('RGBA').crop((n * 384, 0, n * 384 + 384, 512))).astype(np.float32)
    mask, (yy, xx) = find_head(a), np.mgrid[-21:22, -21:22]
    # A disc wider than the narrow neck fits only into the head.
    mask &= nd.binary_dilation(nd.binary_opening(mask, xx ** 2 + yy ** 2 <= 21 ** 2), iterations=3)
    a[..., :3] = np.clip(a[..., :3] * (1 + (tone / skin_tone(a, mask) - 1) * .85), 0, 255)
    a[..., 3] *= nd.gaussian_filter(mask.astype(np.float32), .8)
    head = Image.fromarray(place(a, FACE_WIDTH / 115, dx, dy).astype(np.uint8))
    return Image.alpha_composite(Image.fromarray(neck.astype(np.uint8)), head)


def skin_tone(a, mask):
    r, g, b = (a[..., k] for k in range(3))
    return a[mask & (r > 120) & (r > g + 15) & (g > b)][:, :3].mean(0)


def bake(reference):
    parts = json.loads((FACE / 'parts.json').read_text())['sprites']
    x, y, w, h = parts['head-front']['at']
    head = Image.open(FACE / 'face.webp').convert('RGBA').crop((x, y, x + w, y + h))
    colour, alpha = cut_out(reference)
    top, bottom = np.where(alpha > .5)[0].min(), 1404
    scale = TALL / (bottom - top)
    ox, oy = 192 - (329 + 670) / 2 * MARK * scale, SOLE - bottom * scale
    atlas, spec = Image.new('RGBA', (1024, 1012)), {}

    def put(image, x, y, name, at):
        atlas.paste(image, (x, y))
        spec[name] = [x, y, *image.size, *(round(float(v), 2) for v in at)]

    body = split_body(colour, alpha, head.resize((round(207 * HEAD_SCALE), round(282 * HEAD_SCALE)), Image.LANCZOS))
    for x, name in ((2, 'torso'), (190, 'legs'), (350, 'arm')):
        rgb, cover, (x0, y0, x1, y1) = body[name]
        crop = np.dstack([rgb * cover[..., None], cover * 255])[y0:y1, x0:x1]
        image, at = resize(crop, round((x1 - x0) * scale), round((y1 - y0) * scale)), (x0 * scale + ox, y0 * scale + oy)
        if name == 'torso':
            left, up = map(round, at)
            stage = Image.new('RGBA', (384, 512))
            stage.paste(image, (left, up))
            stage, low = add_neck(np.asarray(stage).astype(np.float32))
            image = Image.fromarray(stage.astype(np.uint8)).crop((left, up, left + image.width, up + image.height))
        put(image, x, 2, name, at)

    tone, x, y = None, 2, 232

    def add(name, image):
        nonlocal x, y
        box = image.getchannel('A').point(lambda v: 255 * (v > 3)).getbbox()
        image = image.crop(box)
        if x + image.width > 1022:
            x, y = 2, y + 194
        assert image.height <= 192, name
        put(image, x, y, name, box[:2])
        x += image.width + 4

    for name, (sheet, n) in HEADS.items():
        a = drawing(sheet, n)
        mask, size = find_head(a), face_scale(sheet)
        px, py, sx, sy = collar(a, mask)
        dx = ((low[0] - px * size) + (SQUARE[0] - sx * size)) / 2
        dy = ((low[1] - py * size) + (SQUARE[1] - sy * size)) / 2
        mine = skin_tone(a, mask)
        tone = mine if tone is None else tone   # one skin tone for every angle
        a[..., :3] = np.clip(a[..., :3] * (1 + (tone / mine - 1) * .85), 0, 255)
        a[..., 3] *= nd.gaussian_filter(mask.astype(np.float32), .6)
        image = Image.fromarray(place(a, size, dx, dy).astype(np.uint8))
        if name == 'up-2':
            neck = raise_neck(np.asarray(image).astype(np.float32))
        add(name, image)
    for name, (n, dx, dy) in RAISED.items():
        add(name, raised(n, dx, dy, neck, tone))
    return atlas, spec


if __name__ == '__main__':
    options = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    options.add_argument('reference')
    options.add_argument('--spec')
    options = options.parse_args()
    sheet, spec = bake(options.reference)
    sheet.save(SHEET, quality=88, method=6)
    print(SHEET.relative_to(ROOT), SHEET.stat().st_size, 'bytes')
    if options.spec:
        Path(options.spec).write_text(json.dumps(spec))
