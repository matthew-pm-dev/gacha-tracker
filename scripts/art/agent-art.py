"""The art at the top of ZZZ's agent pages: Mindscape art behind (cards/), the agent in front (profiles/), and the colors with it.

    python scripts/art/agent-art.py              only what's missing
    python scripts/art/agent-art.py --all        everything again (after changing a size)
    python scripts/art/agent-art.py Yixuan Zhao  these again (after changing their placement)

Run daily by gear.yml for new agents. Needs Pillow, numpy, scipy and curl.
agent-art.json has every agent's face in their portrait on the wiki, in pixels of the original. Whoever isn't in it gets
their face found (findface.py) and a line written, with `found`: how well their icon matched, 0.9 or more is normal.
To correct one, change the line (and take out `found`), then run this with their name:
    eyes       the middle between the eyes, [from the left, from the top]. With a mask or an animal's head: the middle of the face
    chin       how far it is from there to the chin
and only where needed:
    grow       times the usual size, for agents who are larger or smaller than others in the game
    at, size   where the eyes go in the picture and how far the chin is from them there, in pixels, instead of what's worked out
    above, wide   how far it may stick out above the box, and how wide the picture is, in pixels
    hide       parts of the portrait to leave out: [left, top, right, bottom], or the corners of another shape, [x, y, x, y, ...]
    portrait, mindscape   whose picture, if it isn't under their own name
    behind     someone standing behind them, with the same settings
The portraits have no common framing, so each is cut and scaled to put every face in the same place, at the same size.
Without a face, only the background is made, and the page puts the small portrait in front. Without a background, the agent
keeps the plain header. Every run tries again. Colors are picked once, from the Mindscape art: changes by hand in
zzz-backdrops.json are kept. How it all works: docs/CHARACTER-ART.md.
"""
import importlib.util, io, json, math, re, sys, unicodedata
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path
from urllib.parse import quote
from PIL import Image, ImageChops, ImageDraw
from findface import GOOD, find_face

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
GEAR = ROOT / 'src' / 'games' / 'gear'
TMP = ROOT / 'tmp'
OUT = ROOT / 'src' / 'assets' / 'gear' / 'zzz'
WIKI = 'zenless-zone-zero.fandom.com'

# As shown on the page (.profile-art and .cut-out-card in src/index.css); the files are twice as large, for sharp screens.
SHARP = 2
PROFILE = (340, 253)
# The box is 130px high and starts at 50. Whatever fits sticks out of it, up to the link above. What would be cut off flat there ends at the box instead.
# Everyone's head, from the hair to the chin, should fill it about the same, whatever the hair. But faces shouldn't
# differ much in size, so a hat rather sticks out.
BOX = 50
ABOVE = 36
HEAD = 90
FACE = (25, 33)  # from the eyes to the chin, at least and at most
HAIR = BOX + 4  # where the hair starts
EYES = (82, BOX + 68)  # the middle between the eyes, and the lowest they go
NAME = 170  # where the name starts (.cut-out-card in src/index.css)
USUAL_HAIR = 2.2  # above the eyes, in faces. For when it's over 4: then there's an umbrella behind them, or a tall hat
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


def hair_above(alpha, eyes, chin):
    """How high the head goes above the eyes, in the same unit as `chin`. Straight up in several columns: what's beside the head doesn't count."""
    x, y = eyes
    heights = []
    for i in range(-4, 5):
        column = alpha.crop((round(x + i * chin / 12), 0, round(x + i * chin / 12) + 1, y)).get_flattened_data()
        heights.append(next((up for up, a in enumerate(reversed(column)) if a <= 128), y))
    return sorted(heights)[4]


def lopsided(im, left, top, scale):
    """How far to move an agent to the left, so the space before them is as wide as the one up to their name: many have hair or a weapon on one side only."""
    box = (left, top + BOX / scale, left + NAME / scale, top + (BOX + 130) / scale)
    seen = im.getchannel('A').crop(tuple(round(v) for v in box)).resize((NAME, 130), Image.BOX).point(lambda a: 255 if a > 128 else 0)
    rows = [seen.crop((0, y, NAME, y + 1)).getbbox() or (NAME, 0, 0, 0) for y in range(130)]
    return max(0, sum(row[0] - (NAME - row[2]) for row in rows) / 130 / 2)


def profile(name, place):
    """The part in sight, with the head filling the height. Empty where the portrait ends."""
    im = picture(f'Agent {place.get("portrait", name)} Portrait.png')
    for part in place.get('hide', []):
        corners = part if len(part) > 4 else [part[0], part[1], part[2], part[1], part[2], part[3], part[0], part[3]]
        ImageDraw.Draw(im).polygon(corners, fill=(0, 0, 0, 0))
    eyes, chin = place['eyes'], place['chin']
    hair = hair_above(im.getchannel('A'), eyes, chin) / chin
    if hair > 4:
        hair = USUAL_HAIR
    size = place.get('size') or min(FACE[1], max(FACE[0], HEAD / (hair + 1))) * place.get('grow', 1)
    at = place.get('at') or (EYES[0], min(EYES[1], HAIR + hair * size))
    scale = size / chin
    width = place.get('wide', PROFILE[0])
    left, top = (eyes[i] - at[i] / scale for i in (0, 1))
    if 'at' not in place and 'behind' not in place:
        left += lopsided(im, left, top, scale) / scale
    box = tuple(round(v) for v in (left, top, left + width / scale, top + PROFILE[1] / scale))
    front = im.crop(box).resize((SHARP * width, SHARP * PROFILE[1]), Image.LANCZOS)
    front.paste(0, (0, 0, front.width, SHARP * (BOX - place.get('above', ABOVE))))
    if 'behind' not in place:
        return front
    back = profile(name, place['behind'])
    back.alpha_composite(front)
    return back


def flat_at_top(im, above):
    """Cut off at the top edge: then it must not stick out of the box."""
    top = SHARP * (BOX - above)
    return im.getchannel('A').crop((0, top, im.width, top + 1)).getextrema()[1] > 128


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
    agents = {a['name']: a for a in json.loads((GEAR / 'zzz-characters.json').read_text(encoding='utf-8'))}
    again = sys.argv[1:]
    unknown = [n for n in again if n != '--all' and n not in places and n not in agents]
    if unknown:
        sys.exit(f'No such agent: {", ".join(unknown)}')

    def load(file, empty):
        path = GEAR / file
        return json.loads(path.read_text(encoding='utf-8')) if path.exists() else empty

    cut = set(load('zzz-cutoff.json', []))
    backdrops = load('zzz-backdrops.json', {})
    problems, added = [], []
    week = (date.today() - timedelta(7)).isoformat()

    def missing(name, e, then):
        """The wiki often needs a few days for a new agent's art: until then it's no news. The next run tries again."""
        print(f'{name}: {e}. {then}')
        if not isinstance(e, banner_art.NotThere) or agents.get(name, {}).get('released', '') < week:
            problems.append(f"{name}'s art couldn't be made ({e}). {then}")

    def save(name):
        targets = [OUT / folder / f'{art_key(name)}.webp' for folder in ('profiles', 'cards')]
        redo = '--all' in again or name in again
        if not redo and all(t.exists() for t in targets) and name in backdrops:
            return
        full = agents.get(name, {}).get('full', name)
        place = {'portrait': full, **places.get(name, {})}
        for target in targets:
            target.parent.mkdir(parents=True, exist_ok=True)
        try:
            if redo or not targets[1].exists() or name not in backdrops:
                back = picture(f'Mindscape {place.get("mindscape", full)} Default.png')
                color = colors(back)
                back = back.resize((CARD_WIDTH * SHARP, round(back.height * CARD_WIDTH * SHARP / back.width)), Image.LANCZOS)
                soft_left(back).save(targets[1], 'WEBP', quality=80, method=6)
                backdrops.setdefault(name, color)
        except Exception as e:
            return missing(name, e, 'They keep what they had: for a new agent, the plain header.')
        try:
            found = None
            if 'eyes' not in place:
                found, score = find_face(picture(f'Agent {place["portrait"]} Portrait.png'), picture(f'Agent {full} Icon.png'))
                if score < GOOD:
                    raise ValueError(f'the best match for their icon is only {score:.2f}')
                place.update(found)
            front = profile(name, place)
            front.save(targets[0], 'WEBP', quality=80, method=6)
        except Exception as e:
            return missing(name, e, 'Their small portrait stands in front of the background. To place them by hand: docs/CHARACTER-ART.md.')
        (cut.add if flat_at_top(front, place.get('above', ABOVE)) else cut.discard)(name)
        if found:
            places[name] = {**places.get(name, {}), **found, 'found': round(score, 2)}
            added.append(name)
        print(f'{name}: {sum(t.stat().st_size for t in targets) // 1024} KB' + (f', face found ({score:.2f})' if found else ''))

    with ThreadPoolExecutor(6) as pool:
        list(pool.map(save, {**places, **agents}))

    def write(path, text):
        path.write_text(text, encoding='utf-8', newline='\n')

    def lines(data):
        return '{\n' + ',\n'.join(f'  {json.dumps(n, ensure_ascii=False)}: {json.dumps(v, ensure_ascii=False)}' for n, v in sorted(data.items())) + '\n}\n'

    write(GEAR / 'zzz-cutoff.json', json.dumps(sorted(cut), indent=2, ensure_ascii=False) + '\n')
    write(GEAR / 'zzz-backdrops.json', lines(backdrops))
    write(HERE / 'agent-art.json', lines(places))
    # For gear.yml: what didn't work, and whose banner to have a look at.
    TMP.mkdir(exist_ok=True)
    write(TMP / 'agent-art-problems.md', ''.join(f'- ZZZ: {p}\n' for p in sorted(problems)))
    write(TMP / 'agent-art-new.md', ''.join(f'- {n}: https://matthew-pm-dev.github.io/gacha-tracker/#/game/zzz/loadouts/{quote(n)}\n' for n in sorted(added)))


if __name__ == '__main__':
    main()
