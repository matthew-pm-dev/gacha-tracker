"""The missing tops of Genshin's profile art: ears, hats and hair that the wiki's picture cuts off.

    python scripts/art/genshin-tops.py                  whoever is cut off and wasn't looked at yet
    python scripts/art/genshin-tops.py Mona Cyno        these again
    python scripts/art/genshin-tops.py --out tmp/tops   only to look at: saves there, and changes no lists

Run daily by gear.yml for new characters. Needs Pillow, numpy, scipy and curl. `<name> Profile.png` is cut out of
`<name> Portrait.png`, the whole drawing. So this finds the one in the other and puts the missing part on top: always
TOP pixels, so the page knows where the eyes are. Writes the picture, and in src/games/gear/:
    genshin-tops.json     how much was added to whose, in pixels of the file. 0: looked at, but it didn't work
    genshin-cutoff.json   who stays inside the box. Whoever got a whole top that fits is taken out
What fits: docs/CHARACTER-ART.md, "What sticks out". Delete a line in the first to have someone looked at again.
"""
import importlib.util, io, json, re, sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import binary_dilation, distance_transform_edt, label
from scipy.signal import fftconvolve

Image.MAX_IMAGE_PIXELS = None
HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
GEAR = ROOT / 'src' / 'games' / 'gear'
OUT = ROOT / 'src' / 'assets' / 'gear' / 'genshin' / 'profiles'
TMP = ROOT / 'tmp'
WIKI = 'genshin-impact.fandom.com'

# The profiles are 1320px high and saved at 572, twice the size they're shown at (src/index.css).
FULL, HIGH = 1320, 572
SCALE = HIGH / FULL
MORE = 330  # added at the top, in pixels of the original
TOP = round(MORE * SCALE)
LAP = 14  # where both are blended
GOOD = 0.9  # how well they have to match. Right ones had 0.93 or more
# On the page, in its pixels: the eyes are 82 from the left and 68 from the top of the box, and only the first 236 stick out.
EYES, WIDE = (82, 68), 236
HIGHEST = 60  # above the box. More reaches the page's tabs: then someone has to look, and give them `room` in genshin.ts
# White paper also shows through loops of hair, or a bow, here. For others that could be something white of theirs.
LOOPS = {'Aloy', 'Iansan', 'Kachina'}

spec = importlib.util.spec_from_file_location('banner_art', HERE / 'banner-art.py')
banner_art = importlib.util.module_from_spec(spec)
spec.loader.exec_module(banner_art)


def picture(title, height=None):
    url, _, version = banner_art.wiki_url(WIKI, title).partition('?')
    sizes = ([f'{url}/scale-to-height-down/{height}?{version}&format=png'] if height else []) + [f'{url}?{version}&format=original']
    for last, size in enumerate(sizes, 1):
        try:
            return Image.open(io.BytesIO(banner_art.get(size))).convert('RGBA')
        except RuntimeError:  # the wiki can't make a smaller one of every picture
            if last == len(sizes):
                raise


def on_white(im):
    page = Image.new('RGBA', im.size, (255, 255, 255, 255))
    page.alpha_composite(im)
    return page.convert('L')


def match(big, small):
    """Where `small` fits best in `big`, and how well (1 is the same picture)."""
    small = small - small.mean()
    ones = np.ones(small.shape)
    mean = fftconvolve(big, ones, mode='valid') / small.size
    spread = fftconvolve(big ** 2, ones, mode='valid') - small.size * mean ** 2
    score = fftconvolve(big, small[::-1, ::-1], mode='valid') / np.sqrt(np.maximum(spread, 1e-3 * small.size) * (small ** 2).sum())
    y, x = np.unravel_index(score.argmax(), score.shape)
    return score[y, x], x, y


def find(profile, portrait, x):
    """Where the profile is in the portrait: (score, scale, left, top). By the head, first small and then closer."""
    size = 660
    box = (x - size // 2, 30)
    head = on_white(profile).crop((*box, box[0] + size, box[1] + size))
    page = on_white(portrait)

    def at(scale, zoom, part=None):
        small = np.asarray(head.resize((round(size * zoom),) * 2, Image.BOX), float)
        where = page.crop(part) if part else page
        z = zoom / scale
        big = np.asarray(where.resize((max(1, round(where.width * z)), max(1, round(where.height * z))), Image.BOX if z < 1 else Image.BICUBIC), float)
        if big.shape[0] <= small.shape[0] or big.shape[1] <= small.shape[1]:
            return -1, scale, 0, 0
        score, left, top = match(big, small)
        return score, scale, left / z + (part[0] if part else 0), top / z + (part[1] if part else 0)

    best = max((at(s, 0.06) for s in np.geomspace(0.12, 1.6, 70)), key=lambda b: b[0])
    for zoom, around in ((0.15, 0.04), (0.4, 0.008)):
        _, s, left, top = best
        room = 60 * s
        part = tuple(round(v) for v in (max(0, left - room), max(0, top - room), min(page.width, left + size * s + room), min(page.height, top + size * s + room)))
        best = max((at(t, zoom, part) for t in s * np.linspace(1 - around, 1 + around, 9)), key=lambda b: b[0])
    score, s, left, top = best
    return float(score), float(s), float(left - box[0] * s), float(top - box[1] * s)


def cut_out(im, loops):
    """Without the white paper around it. The edge takes its color from just inside, or it would keep a white rim."""
    a = np.array(im).astype(float)
    light = a[..., :3].min(axis=2)
    parts, _ = label(light >= 243)
    outside = np.unique(np.r_[parts[0], parts[:, 0], parts[:, -1]])
    paper = np.isin(parts, outside[outside > 0])
    if loops:
        parts, _ = label(light >= 253)
        sizes = np.bincount(parts.ravel())
        sizes[0] = 0
        paper |= np.isin(parts, np.flatnonzero(sizes > 1500))
    inside = ~binary_dilation(paper, iterations=2)
    nearest = distance_transform_edt(~inside, return_indices=True)[1]
    color = np.where(inside[..., None], a[..., :3], a[nearest[0], nearest[1], :3])
    solid = ((255 - a[..., :3]) * (255 - color)).sum(2) / np.maximum(((255 - color) ** 2).sum(2), 1)
    alpha = np.where(inside, 1.0, np.where(paper, 0.0, np.clip(solid, 0, 1)))
    return Image.fromarray(np.dstack([color, alpha * 255]).round().astype('uint8'), 'RGBA')


def with_top(profile, portrait, found, loops):
    """The profile as it's saved, with TOP more rows. Colors are multiplied by how solid they are while scaling."""
    _, s, left, top = found
    wide = round(profile.width * SCALE)
    high = TOP + round(LAP * SCALE)
    x0, y0 = int(np.floor(left)), int(np.floor(top - MORE * s))
    x1, y1 = int(np.ceil(left + profile.width * s)), int(np.ceil(top + LAP * s))
    clear = portrait.getchannel('A').getextrema()[0] == 0
    part = Image.new('RGBA', (x1 - x0, y1 - y0), (0, 0, 0, 0) if clear else (255, 255, 255, 255))
    part.paste(portrait, (-x0, -y0))
    if not clear:
        part = cut_out(part, loops)
    a = np.array(part).astype('float32')
    a[..., :3] *= a[..., 3:] / 255
    step, x, y = s / SCALE, left - x0, top - MORE * s - y0
    if step > 1:  # smaller first, or it gets jagged
        size = (round(a.shape[1] / step), round(a.shape[0] / step))
        a = np.dstack([np.asarray(Image.fromarray(a[..., c]).resize(size, Image.BOX)) for c in range(4)])
        x, y, step = x / step, y / step, 1
    strip = np.dstack([np.asarray(Image.fromarray(a[..., c]).transform((wide, high), Image.AFFINE, (step, 0, x, 0, step, y), Image.BICUBIC)) for c in range(4)])
    below = np.array(profile.resize((wide, HIGH), Image.LANCZOS)).astype(float)
    below[..., :3] *= below[..., 3:] / 255
    out = np.zeros((HIGH + TOP, wide, 4))
    out[TOP:] = below
    much = np.ones((high, 1, 1))
    much[TOP:, 0, 0] = np.linspace(1, 0, high - TOP)
    out[:high] = strip * much + out[:high] * (1 - much)
    alpha = np.clip(out[..., 3:], 0, 255)
    color = np.where(alpha > 0, out[..., :3] * 255 / np.maximum(alpha, 1), 0)
    return Image.fromarray(np.dstack([np.clip(color, 0, 255), alpha]).round().astype('uint8'), 'RGBA')


def sticks_out(im, x, y):
    """How far it sticks out above the box on the page, in its pixels, and whether it goes on past where that ends."""
    left, line = x * SCALE - EYES[0] * 2, y * SCALE + TOP - EYES[1] * 2
    solid = im.getchannel('A').point(lambda a: 255 if a > 60 else 0)
    part = lambda a, b: solid.crop((round(left) + a * 2, 0, round(left) + b * 2, round(line))).getbbox()
    seen = part(0, WIDE)
    return (line - seen[1]) / 2 if seen else 0, bool(part(WIDE - 1, WIDE))


def key(name):
    return re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-')


def one(name, face):
    """(name, rows added, how far it sticks out, what to say about it, the picture as a file)."""
    try:
        profile = picture(f'{name} Profile.png')
        portrait = picture(f'{name} Portrait.png', 2600)
        if profile.height != FULL:
            return name, None, 0, f'its profile art is {profile.height}px high, not {FULL}', None
        found = find(profile, portrait, face[0])
        if found[0] < GOOD:
            return name, 0, 0, f'the whole drawing doesn\'t match ({found[0]:.2f})', None
        im = with_top(profile, portrait, found, name in LOOPS)
        high, goes_on = sticks_out(im, *face)
        file = io.BytesIO()
        im.save(file, 'WEBP', quality=90, method=6)
        flat = (np.asarray(im)[0, :, 3] > 60).sum() > 8
        why = 'cut off there too' if flat else f'sticks out {high:.0f}px, more than {HIGHEST}' if high > HIGHEST else 'reaches too far right' if goes_on else ''
        return name, TOP, high, why or f'ok, {high:.0f}px ({found[0]:.2f})', file.getvalue()
    except Exception as e:
        return name, None, 0, f'{type(e).__name__}: {e}', None


def main():
    args = sys.argv[1:]
    out = OUT
    if '--out' in args:
        at = args.index('--out')
        out = Path(args[at + 1])
        del args[at:at + 2]
        out.mkdir(parents=True, exist_ok=True)
    trying = out != OUT
    tops_file, cut_file = GEAR / 'genshin-tops.json', GEAR / 'genshin-cutoff.json'
    tops = json.loads(tops_file.read_text('utf8')) if tops_file.exists() else {}
    cut = json.loads(cut_file.read_text('utf8'))
    text = (GEAR / 'genshin.ts').read_text('utf8')
    places = re.search(r'faces: \{ usual: \[(\d+), (\d+)\], others: \{(.*?)\} \}', text)
    usual = (int(places[1]), int(places[2]))
    others = {n.strip("' "): (int(x), int(y)) for n, x, y in re.findall(r"([\w' ]+): \[(\d+), (\d+)\]", places[3])}
    names = args or [n for n in cut if trying or n not in tops]
    problems, new, files = [], [], {}
    with ProcessPoolExecutor(4) as pool:
        for name, top, high, said, file in pool.map(one, names, [others.get(n, usual) for n in names]):
            print(f'{name}: {said}')
            if top is None:
                problems.append(f'- Genshin, {name}: no whole top yet ({said}). Until then, their art stays inside the box.\n')
                continue
            tops[name] = top
            if file:
                files[name] = file
            fits = said.startswith('ok')
            if fits and name in cut:
                cut.remove(name)
            new.append(f'- {name}: ' + (f'sticks out of the box by {high:.0f}px' if fits else f'**stays inside the box**: {said}') + f', `src/assets/gear/genshin/profiles/{key(name)}.webp`\n')
    # All at the end, with the lists: a picture without its line there would be in the wrong place on the page.
    for name, file in files.items():
        (out / f'{key(name)}.webp').write_bytes(file)
    if trying or not names:
        return
    tops_file.write_text(json.dumps(dict(sorted(tops.items())), indent=2, ensure_ascii=False) + '\n', 'utf8', newline='\n')
    cut_file.write_text(json.dumps(sorted(cut), indent=2, ensure_ascii=False) + '\n', 'utf8', newline='\n')
    TMP.mkdir(exist_ok=True)
    (TMP / 'genshin-tops-new.md').write_text(''.join(new), 'utf8')
    (TMP / 'genshin-tops-problems.md').write_text(''.join(problems), 'utf8')


if __name__ == '__main__':
    main()
