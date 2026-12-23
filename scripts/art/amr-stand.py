"""Cut Amr's standing figure into the parts that js/mascot/amr-stand.js moves.

    python3 scripts/art/amr-stand.py <reference.png> [--spec spec.json]

The reference is the approved full-body drawing on a flat blue ground (1536 px
high). His face comes from assets/amr-279, so every head shares one likeness.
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
STAGE_UNIT = 207 / 64.79                    # face.webp pixels in one stage unit

HEADS = 'front left right up down laugh'.split()
EYES = ('lid-1 lid-2 lid-3 closed left right up down up-left up-right down-left down-right '
        'smile bright wide focus doubt worry wink-left sleepy').split()
MOUTHS = ('smile rest half-left half-right proud think eh m ah ee oo s whistle surprise sad '
          'grimace bite cheeky laugh l grin').split()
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


def bake(reference):
    parts = json.loads((FACE / 'parts.json').read_text())['sprites']
    face = Image.open(FACE / 'face.webp').convert('RGBA')

    def part(name):
        x, y, w, h = parts[name]['at']
        return face.crop((x, y, x + w, y + h))

    colour, alpha = cut_out(reference)
    top, bottom = np.where(alpha > .5)[0].min(), 1404
    scale = TALL / (bottom - top)
    ox, oy = 192 - (329 + 670) / 2 * MARK * scale, SOLE - bottom * scale
    front_x, front_y = parts['head-front']['stage'][:2]

    def on_stage(x, y):
        return ((HEAD_AT[0] + (x - front_x) * STAGE_UNIT * HEAD_SCALE) * scale + ox,
                (HEAD_AT[1] + (y - front_y) * STAGE_UNIT * HEAD_SCALE) * scale + oy)

    def tone(image):
        q = np.asarray(image).astype(np.float32)
        r, g, b, a = (q[..., i] for i in range(4))
        return q[(a > 250) & (r > 120) & (r > g + 15) & (g > b)][:, :3].mean(0)

    base = tone(part('head-front'))

    def feature(name):
        q = np.asarray(part(name)).astype(np.float32)
        if name.startswith('head-') and name != 'head-front':  # one skin tone for every angle
            q[..., :3] = np.trunc(np.clip(q[..., :3] * (1 + (base / tone(part(name)) - 1) * .85), 0, 255))
        size = [round(n * HEAD_SCALE * scale) for n in (q.shape[1], q.shape[0])]
        return resize(np.dstack([q[..., :3] * q[..., 3:] / 255, q[..., 3]]), *size)

    atlas, spec = Image.new('RGBA', (1024, 704)), {}

    def put(image, x, y, name, at):
        atlas.paste(image, (x, y))
        spec[name] = [x, y, *image.size, *(round(v, 2) for v in at)]

    head = part('head-front').resize((round(207 * HEAD_SCALE), round(282 * HEAD_SCALE)), Image.LANCZOS)
    body = split_body(colour, alpha, head)
    for x, name in ((2, 'torso'), (190, 'legs'), (350, 'arm')):
        rgb, cover, (x0, y0, x1, y1) = body[name]
        crop = np.dstack([rgb * cover[..., None], cover * 255])[y0:y1, x0:x1]
        put(resize(crop, round((x1 - x0) * scale), round((y1 - y0) * scale)), x, 2, name, (x0 * scale + ox, y0 * scale + oy))
    x = 2
    for name in HEADS:
        image = feature('head-' + name)
        put(image, x, 348, 'head-' + name, on_stage(*parts['head-' + name]['stage'][:2]))
        x += image.width + 4
    for prefix, names, y, w, h, columns in (('eyes-', EYES, 508, 89, 20, 10), ('mouth-', MOUTHS, 590, 80, 54, 12)):
        for k, name in enumerate(names):
            image = feature(prefix + name)
            assert image.width <= w and image.height <= h, (name, image.size)
            put(image, 2 + k % columns * (w + 4), y + k // columns * (h + 4), prefix + name,
                on_stage(*parts[prefix + name]['stage'][:2]))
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
