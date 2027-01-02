"""Genshin's profile art that was edited by hand, for the top of a character's page (src/assets/gear/genshin/profiles/).

    python scripts/art/genshin-profiles.py                 all of them again
    python scripts/art/genshin-profiles.py Ineffa Traveler   only these

By hand only, after changing the size they're shown at or one of the edits. Everyone else's comes from the daily updater
(scripts/gear/genshin.ts), which leaves these alone. Needs Pillow, numpy and scipy. Why each one is edited:
docs/CHARACTER-ART.md, "Made by hand".
"""
import importlib.util, io, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import label

HERE = Path(__file__).resolve().parent
OUT = HERE.parent.parent / 'src' / 'assets' / 'gear' / 'genshin' / 'profiles'
WIKI = 'genshin-impact.fandom.com'

# As in src/index.css: 1320px high originals shown 286px high, in files twice that. The eyes go to EYES, 82px from the left and 68px from the top of the box.
HIGH, FULL = 572, 1320
SCALE = HIGH / FULL
EYES = (1223 * SCALE, 431 * SCALE)
FACE = 27 * 2  # from the eyes to the chin, in the file

spec = importlib.util.spec_from_file_location('banner_art', HERE / 'banner-art.py')
banner_art = importlib.util.module_from_spec(spec)
spec.loader.exec_module(banner_art)


def picture(title):
    return Image.open(io.BytesIO(banner_art.get(banner_art.wiki_url(WIKI, title) + '&format=original'))).convert('RGBA')


def without(im, *shapes):
    """A copy with these parts gone: corners as (x, y), in pixels of the original. Drawn larger first, so the edges are soft."""
    for corners in shapes:
        x0, y0, x1, y1 = (f(c[i] for c in corners) for f in (min, max) for i in (0, 1))
        part = Image.new('L', ((x1 - x0) * 4, (y1 - y0) * 4), 255)
        ImageDraw.Draw(part).polygon([((x - x0) * 4, (y - y0) * 4) for x, y in corners], fill=0)
        keep = Image.new('L', im.size, 255)
        keep.paste(part.resize((x1 - x0, y1 - y0), Image.BOX), (x0, y0))
        im = im.copy()
        im.putalpha(Image.fromarray(np.minimum(np.array(im.getchannel('A')), np.array(keep))))
    return im


def place(onto, im, eyes, scale, right=0, up=0):
    """Puts it so the eyes are in their usual place, or this far from it (in pixels on the page)."""
    im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
    layer = Image.new('RGBA', onto.size)
    layer.paste(im, (round(EYES[0] + 2 * right - eyes[0] * scale), round(EYES[1] - 2 * up - eyes[1] * scale)))
    onto.alpha_composite(layer)


def empty(width=1107):
    return Image.new('RGBA', (width, HIGH))


def save(name, im):
    im.save(OUT / f'{name}.webp', quality=86, method=6)
    print(f'{name}: saved')


def ineffa():
    """Without her spear and the hand on it; a little larger, and in the middle."""
    im = without(picture('Ineffa Profile.png'), [(1262, 0), (1262, 605), (1300, 643), (1332, 668), (1265, 748), (1010, 1060), (1010, 1320), (2154, 1320), (2154, 0)])
    out = empty()
    place(out, im, (1000, 400), SCALE * 1.1, right=6)
    save('ineffa', out)


def escoffier():
    """Without her right forearm, which was behind the name, and the knife at the left; then in the middle."""
    im = without(picture('Escoffier Profile.png'), [(1475, 0), (1475, 1320), (2154, 1320), (2154, 0)],
                 [(0, 0), (795, 0), (795, 500), (775, 508), (760, 518), (750, 532), (744, 550), (740, 575), (740, 1320), (0, 1320)])
    out = empty()
    place(out, im, (1160, 431), SCALE, right=6)
    save('escoffier', out)


def danica():
    """Her tray without the teapot and cup, so it carries her name: cut along the tray's own outline."""
    im = picture('Danica Profile.png')
    a = np.array(im).astype(float)
    alpha = a[..., 3]
    free = [*range(1290, 1316), *range(1499, 1512), *range(1700, 1750)]  # where nothing stands on the tray's back edge
    edge = np.poly1d(np.polyfit(free, [460 + np.argmax(alpha[460:640, x] > 128) for x in free], 4))
    light = a[..., :3].mean(axis=2)
    line = lambda x: min(range(int(edge(x)) - 2, int(edge(x)) + 6), key=lambda y: light[y, x])
    gap = np.median([line(x) - edge(x) for x in free])
    along = range(1300, 1740)
    outline = np.poly1d(np.polyfit(along, [line(x) for x in along], 6))
    for x in range(1312, 1730):
        top = outline(x) - gap
        for y in range(int(top) - 1, line(x)):
            a[y, x, :3] = a[line(x), x, :3]
        if alpha[int(top) - 8, x] > 0 or alpha[:int(top) - 1, x].any():
            alpha[:560, x] *= np.clip(np.arange(560) - top + 1, 0, 1)
    im = Image.fromarray(a.round().astype('uint8'), 'RGBA')
    save('danica', im.resize((round(im.width * SCALE), HIGH), Image.LANCZOS))


def traveler():
    """Aether, Lumine, and both of them until one is picked, from one wish picture. They don't touch there, so each connected
    shape is one of them. Lumine's two sparkles are above the name on all three."""
    wish = picture('Character Traveler As Heaven and Earth Are Made Anew Full Wish.png')
    shapes, _ = label(np.array(wish)[..., 3] > 20)

    def only(x, y):
        mask = Image.fromarray(((shapes == shapes[y, x]) * 255).astype('uint8')).filter(ImageFilter.MaxFilter(5))  # with the soft edge around it
        im = wish.copy()
        im.putalpha(Image.composite(wish.getchannel('A'), Image.new('L', wish.size, 0), mask))
        return im

    # Aether without his raised arm: the box's edge went through the hand.
    aether = without(only(780, 125), [(0, 0), (724, 0), (724, 150), (712, 166), (698, 186), (698, 200), (690, 212), (700, 226), (700, 800), (0, 800)])
    lumine = only(412, 140)
    sparkles = only(578, 180).crop((535, 130, 615, 232))
    size = FACE / 38 * 0.72
    sparkles = sparkles.resize((round(sparkles.width * size), round(sparkles.height * size)), Image.LANCZOS)
    for name, who in {
        'aether': [(aether, (780, 102), 39, 1.03, 0, 12)],
        'lumine': [(lumine, (412, 121), 38, 1.02, 0, 12)],
        'traveler': [(aether, (780, 102), 39, 0.8, 28, 5), (lumine, (412, 121), 38, 0.8, -37, -8)],
    }.items():
        out = empty()
        for im, eyes, chin, larger, right, up in who:
            place(out, im, eyes, FACE / chin * larger, right, up)
        out.alpha_composite(sparkles, (round(EYES[0] + 2 * 130 - sparkles.width / 2), round(EYES[1] - 2 * 44 - sparkles.height / 2)))
        save(name, out)


ALL = {'Ineffa': ineffa, 'Escoffier': escoffier, 'Danica': danica, 'Traveler': traveler}
if __name__ == '__main__':
    for who in sys.argv[1:] or ALL:
        ALL[who]()
