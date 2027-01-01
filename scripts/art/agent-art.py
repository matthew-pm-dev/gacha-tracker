"""The art at the top of ZZZ's agent pages: Mindscape art behind (cards/), the agent in front (profiles/), and the colors with it.

    python scripts/art/agent-art.py              only what's missing
    python scripts/art/agent-art.py --all        everything again (after changing a size)
    python scripts/art/agent-art.py Yixuan Zhao  these again (after changing their placement)

Needs Pillow and curl. agent-art.json has every agent's face in their portrait on the wiki, in pixels of the original:
    eyes       the middle between the eyes, [from the left, from the top]. With a mask or an animal's head: the middle of the face
    chin       how far it is from there to the chin
and only where needed:
    at, size   where the eyes go in the box and how far the chin is from them there, instead of EYES and EYES_TO_CHIN
    portrait, mindscape   whose picture, if it isn't under their own name
    behind     someone standing behind them, with the same settings
The portraits have no common framing, so each is cut and scaled to put every face in the same place, at the same size.
Whoever isn't in agent-art.json keeps the plain header. Colors are picked once, from the Mindscape art: changes by hand in
zzz-backdrops.json are kept. How it all works: docs/CHARACTER-ART.md.
"""
import importlib.util, io, json, math, re, sys, unicodedata
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image, ImageChops

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
GEAR = ROOT / 'src' / 'games' / 'gear'
OUT = ROOT / 'src' / 'assets' / 'gear' / 'zzz'
WIKI = 'zenless-zone-zero.fandom.com'

# As shown on the page (.profile-art and .cut-out-card in src/index.css); the files are twice as large, for sharp screens.
SHARP = 2
PROFILE = (340, 223)
EYES = (74, 83)  # `faces.usual` in src/games/gear/zzz.ts is the same place
EYES_TO_CHIN = 21
CARD_WIDTH = 780
SOFT = 90

spec = importlib.util.spec_from_file_location('banner_art', HERE / 'banner-art.py')
banner_art = importlib.util.module_from_spec(spec)
spec.loader.exec_module(banner_art)


def art_key(name):
    """As in src/games/gear/artkey.ts."""
    plain = re.sub("[\u0300-\u036f'\u2019]", '', unicodedata.normalize('NFD', name)).lower()
    return re.sub('[^a-z0-9]+', '-', plain).strip('-')


def picture(title):
    return Image.open(io.BytesIO(banner_art.get(banner_art.wiki_url(WIKI, title) + '&format=original'))).convert('RGBA')


def profile(name, place):
    """The part in sight, with the face in its place. Empty where the portrait ends."""
    im = picture(f'Agent {place.get("portrait", name)} Portrait.png')
    scale = place.get('size', EYES_TO_CHIN) / place['chin']
    at = place.get('at', EYES)
    left, top = (place['eyes'][i] - at[i] / scale for i in (0, 1))
    box = tuple(round(v) for v in (left, top, left + PROFILE[0] / scale, top + PROFILE[1] / scale))
    front = im.crop(box).resize(tuple(SHARP * v for v in PROFILE), Image.LANCZOS)
    if 'behind' not in place:
        return front
    back = profile(name, place['behind'])
    back.alpha_composite(front)
    return back


def flat_at_top(im):
    """Cut off at the top edge: then it must not stick out of the box."""
    return im.getchannel('A').crop((0, 0, im.width, 1)).getextrema()[1] > 128


def flat_edge(alpha):
    """Where a picture is cut off in a straight line from top to bottom: many points start at once. Only in the left third."""
    solid = alpha.point(lambda a: 255 if a > 128 else 0)
    filled = list(solid.resize((alpha.width, 1), Image.BOX).get_flattened_data())
    for x in range(alpha.width // 3):
        if filled[x] - (filled[x - 3] if x > 2 else 0) > 255 / 6:
            return max(0, x - 3)
    return None


def soft_left(im):
    """Where the art is cut off flat at the left, it fades in: that edge is in the middle of the box."""
    alpha = im.getchannel('A')
    edge = flat_edge(alpha)
    if edge is None:
        return im
    fade = Image.new('L', im.size, 255)
    fade.paste(0, (0, 0, edge, im.height))
    fade.paste(Image.linear_gradient('L').rotate(90).resize((SOFT * SHARP, im.height)), (edge, 0))
    im.putalpha(ImageChops.multiply(alpha, fade))
    return im


# OKLCH, as in scripts/gear/color.ts: colors with the same lightness look equally bright.
def to_oklch(rgb):
    r, g, b = (v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in (c / 255 for c in rgb))
    l = (0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b) ** (1 / 3)
    m = (0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b) ** (1 / 3)
    s = (0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b) ** (1 / 3)
    a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
    bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
    return 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, math.hypot(a, bb), math.degrees(math.atan2(bb, a)) % 360


def hex_of(l, c, h):
    """Colors a screen can't show get less colorful, not another hue."""
    a, b = c * math.cos(math.radians(h)), c * math.sin(math.radians(h))
    l3 = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3
    m3 = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3
    s3 = (l - 0.0894841775 * a - 1.291485548 * b) ** 3
    rgb = (4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3, -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3, -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3)
    if c > 0.001 and any(v < -0.0005 or v > 1.0005 for v in rgb):
        return hex_of(l, c - 0.002, h)
    rgb = (min(1, max(0, v)) for v in rgb)
    return '#' + ''.join(f'{round(255 * (v * 12.92 if v <= 0.0031308 else 1.055 * v ** (1 / 2.4) - 0.055)):02x}' for v in rgb)


def main_color(im):
    """Hue and colorfulness most of a picture has, colorful parts counting more."""
    seen = [to_oklch(p[:3]) for p in im.resize((96, 48), Image.BOX).get_flattened_data() if p[3] > 128]
    near = lambda h: [(l, c, h2) for l, c, h2 in seen if abs((h2 - h + 180) % 360 - 180) < 25]
    hue = max(range(0, 360, 5), key=lambda h: sum(c for _, c, _ in near(h)))
    group = near(hue)
    x, y = (sum(c * f(math.radians(h)) for _, c, h in group) for f in (math.cos, math.sin))
    return math.degrees(math.atan2(y, x)) % 360, sum(c * c for _, c, _ in group) / sum(c for _, c, _ in group)


def colors(back):
    """The gradient behind the art (dark at the edges, bright in the middle) and the buttons."""
    im = back.crop(back.getbbox())
    hue, color = main_color(im)
    left, _ = main_color(im.crop((0, 0, im.width // 3, im.height)))
    yellow = max(0, 1 - abs(hue - 85) / 50)  # a dark yellow is brown
    return {'dark': hex_of(0.27, min(0.09, color), left), 'bright': hex_of(0.52 + 0.14 * yellow, min(0.19, color * 2), hue), 'button': hex_of(0.77, min(0.15, color * 1.6), hue)}


def main():
    places = json.loads((HERE / 'agent-art.json').read_text(encoding='utf-8'))
    full = {a['name']: a.get('full', a['name']) for a in json.loads((GEAR / 'zzz-characters.json').read_text(encoding='utf-8'))}
    again = sys.argv[1:]
    unknown = [n for n in again if n != '--all' and n not in places]
    if unknown:
        sys.exit(f'Not in agent-art.json: {", ".join(unknown)}')

    def load(file, empty):
        path = GEAR / file
        return json.loads(path.read_text(encoding='utf-8')) if path.exists() else empty

    cut = set(load('zzz-cutoff.json', []))
    backdrops = load('zzz-backdrops.json', {})

    def save(name):
        targets = [OUT / folder / f'{art_key(name)}.webp' for folder in ('profiles', 'cards')]
        if '--all' not in again and name not in again and all(t.exists() for t in targets) and name in backdrops:
            return
        place = {'portrait': full.get(name, name), **places[name]}
        front = profile(name, place)
        back = picture(f'Mindscape {place.get("mindscape", full.get(name, name))} Default.png')
        backdrops.setdefault(name, colors(back))
        back = back.resize((CARD_WIDTH * SHARP, round(back.height * CARD_WIDTH * SHARP / back.width)), Image.LANCZOS)
        for target, im in zip(targets, (front, soft_left(back))):
            target.parent.mkdir(parents=True, exist_ok=True)
            im.save(target, 'WEBP', quality=80, method=6)
        (cut.add if flat_at_top(front) else cut.discard)(name)
        print(f'{name}: {sum(t.stat().st_size for t in targets) // 1024} KB')

    with ThreadPoolExecutor(6) as pool:
        list(pool.map(save, places))
    (GEAR / 'zzz-cutoff.json').write_text(json.dumps(sorted(cut), indent=2, ensure_ascii=False) + '\n', encoding='utf-8', newline='\n')
    lines = ',\n'.join(f'  {json.dumps(n, ensure_ascii=False)}: {json.dumps(c)}' for n, c in sorted(backdrops.items()))
    (GEAR / 'zzz-backdrops.json').write_text(f'{{\n{lines}\n}}\n', encoding='utf-8', newline='\n')


if __name__ == '__main__':
    main()
