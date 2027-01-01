"""Finds an agent's face in their portrait, for agent-art.py.

ZZZ's icons (Agent <name> Icon.png, 283x307) are cut from the portraits, usually at the same size and sometimes tilted up
to about 25 degrees. So the icon is looked for in the portrait, and the face is at the same place in nearly every icon.
Tried on the 65 agents placed by hand (2027-01-01): all found, half of them within 2 pixels on the page, 9 in 10 within
4, and the size within 25% for 59. The right place scored 0.89 or more, another agent's icon 0.71 or less.
"""
import math
import numpy as np
from PIL import Image
from scipy import fft

EYES = (143, 133)  # in the icon: the middle between the eyes, and from there to the chin. The usual for those 65.
CHIN = 96
GOOD = 0.8  # below this, it's likely the wrong place
SURE = 0.9  # from here on, no need to try it tilted


def flat(im):
    gray = Image.new('RGBA', im.size, (128, 128, 128, 255))
    gray.alpha_composite(im)
    return gray.convert('RGB')


def alike(place, piece, mask):
    """How alike (-1 to 1) a piece is to every place in a picture, whatever the brightness. Only where the mask is 1."""
    h, w = mask.shape
    full = place.shape[:2]
    size = [fft.next_fast_len(v, True) for v in full]
    n = mask.sum() * 3
    masked = np.conj(fft.rfft2(mask, size))
    piece = (piece - (piece * mask[..., None]).sum() / n) * mask[..., None]
    back = lambda f: fft.irfft2(f, size)
    both = total = squares = 0
    for c in range(3):
        seen = fft.rfft2(place[..., c], size)
        both = both + back(seen * np.conj(fft.rfft2(piece[..., c], size)))
        total = total + back(seen * masked)
        squares = squares + back(fft.rfft2(place[..., c] ** 2, size) * masked)
    spread = np.maximum(squares - total * total / n, 1e-3 * n)
    return (both / np.sqrt(spread * (piece ** 2).sum()))[: full[0] - h + 1, : full[1] - w + 1]


def search(portrait, icon, width, scales, near=None):
    """(how alike, scale, left, top) of the best place, in pixels of the portrait. `width`: how small the icon is made for it."""
    small = icon.resize((width, round(width * icon.height / icon.width)), Image.LANCZOS)
    piece = np.asarray(flat(small), np.float32) / 255
    h, w = piece.shape[:2]
    y, x = np.mgrid[0:h, 0:w]
    # The corners often have a background, or nothing at all.
    mask = ((np.asarray(small.getchannel('A')) > 200) & (((x / w - 0.5) / 0.46) ** 2 + ((y / h - 0.5) / 0.46) ** 2 < 1)).astype(np.float32)
    left = top = 0
    if near:
        cx, cy, r = near
        left, top = max(0, int(cx - r)), max(0, int(cy - r))
        portrait = portrait.crop((left, top, min(portrait.width, int(cx + r)), min(portrait.height, int(cy + r))))
    best = (-1, 1, 0, 0)
    for k in scales:
        f = width / (icon.width * k)
        size = (round(portrait.width * f), round(portrait.height * f))
        if min(size) < 8:
            continue
        pad = width // 2  # the icon can stick out
        place = np.full((size[1] + 2 * pad, size[0] + 2 * pad, 3), 128 / 255, np.float32)
        place[pad:pad + size[1], pad:pad + size[0]] = np.asarray(portrait.resize(size, Image.BOX), np.float32) / 255
        if place.shape[0] < h or place.shape[1] < w:
            continue
        found = alike(place, piece, mask)
        i = np.unravel_index(found.argmax(), found.shape)
        if found[i] > best[0]:
            best = (float(found[i]), float(k), (i[1] - pad) / f + left, (i[0] - pad) / f + top)
    return best


def find_face(portrait, icon):
    """Where the eyes are and how far it is to the chin, as in agent-art.json, and how alike the best place was."""
    flat_portrait = flat(portrait)
    icon = icon.convert('RGBA')
    turned = lambda deg: icon.rotate(deg, Image.BICUBIC) if deg else icon

    def closer(rough, angles, steps):
        k = rough[1]
        near = (rough[2] + icon.width / 2 * k, rough[3] + icon.height / 2 * k, icon.width * 0.92 * k)
        return max((*search(flat_portrait, turned(deg), 80, np.geomspace(k / 1.1, k * 1.1, steps), near), deg) for deg in angles)

    best = closer(search(flat_portrait, icon, 40, np.geomspace(0.35, 4, 42)), [0], 17)
    if best[0] < SURE:
        rough = max((*search(flat_portrait, turned(deg), 32, np.geomspace(0.4, 2.4, 24)), deg) for deg in range(-40, 41, 10))
        best = max(best, closer(rough, [rough[4] + d for d in (-6, -3, 0, 3, 6)], 9))
    score, k, left, top, deg = best
    a = math.radians(deg)
    x, y = EYES[0] - icon.width / 2, EYES[1] - icon.height / 2
    eyes = [left + (icon.width / 2 + x * math.cos(a) + y * math.sin(a)) * k, top + (icon.height / 2 - x * math.sin(a) + y * math.cos(a)) * k]
    return {'eyes': [round(v) for v in eyes], 'chin': round(CHIN * k)}, score
