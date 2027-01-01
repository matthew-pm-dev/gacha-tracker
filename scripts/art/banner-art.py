"""Downloads official banner art and saves small copies for the app (src/assets/banners/).

    python scripts/art/banner-art.py          only what's missing
    python scripts/art/banner-art.py --all    everything again (after changing the size below)
    python scripts/art/banner-art.py --jobs <file> [--out <folder>]
                                              the ones the banner updater asks for (docs/BANNERS.md)

Needs Pillow and curl. New banners of Genshin, HSR, ZZZ and Endfield get theirs through --jobs, every
day on GitHub; HI3's come with its own updater (scripts/hi3/). What was picked by hand is in banner-art.json next to this file, and wins:
    game, file  -> src/assets/banners/<game>/<file>.webp. The name has to be the one the app looks
                   for: <type>-<start date>-<banner name>, or just the type for standard banners,
                   or just an item's name for all banners of it (HI3)
                   (src/games/bannerartkey.ts; a test checks them).
    url         -> the picture, or
    wiki, title -> a picture on a wiki, by its file name
    figure      -> true for a character picture without a background: put on the right, in front of a blur of its own colors

    portrait    -> true for upright art, like a Light Cone's: a tilted card on the right, in front of a blur of itself

    part        -> [left, right], where the subject is, as fractions of the width: the card ends there.
                   For art with its subject on the left, where the card's text covers it. What's left of
                   it stays; where the picture ends, it goes on mirrored and blurred

    box         -> HI3 equipment, the weapon on the right and its stigmata next to it: "panel" for the
                   last picture of a debut post (weapon in the left panel, then the stigmata), which only
                   needs swapping around. Or where the weapon is, [left, top, right, bottom] as fractions,
    stigmata    -> and with that, the names of their pictures on the wiki, or a url and the boxes in it

SIZE: the live logger shows them up to 900 px wide (.pull-history in src/index.css), the cards on the
banner picker about 280 px, so 960x540 stays sharp. A page loads only the banners it lists. Change it,
and run with --all, whenever they're shown at another size (see "Conventions" in CLAUDE.md).
"""
import argparse, io, json, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import quote
from PIL import Image, ImageChops, ImageEnhance, ImageFilter, ImageOps, ImageStat

SIZE = (960, 540)
QUALITY = 72
HERE = Path(__file__).resolve().parent
OUT = HERE.parent.parent / 'src' / 'assets' / 'banners'


def px(n):
    """Sizes below are for a picture 360 high."""
    return round(n * SIZE[1] / 360)


def get(url):
    r = subprocess.run(['curl', '-sLgf', '-m', '60', '--compressed', '-A', 'gacha-tracker-import/1.0', url], capture_output=True)
    if r.returncode:
        raise RuntimeError(f'curl error {r.returncode}: {url}')
    return r.stdout


def wiki_url(host, title):
    q = f'https://{host}/api.php?action=query&prop=imageinfo&iiprop=url&format=json&titles=' + quote('File:' + title)
    page = next(iter(json.loads(get(q))['query']['pages'].values()))
    if 'imageinfo' not in page:
        raise NotThere(f'not on {host}: {title}')
    return page['imageinfo'][0]['url']


def right_side(im):
    """A cut-out character on the right of the card, in front of a blur of its own colors."""
    color = im.convert('RGBA').resize((1, 1), Image.BOX).getpixel((0, 0))[:3]
    back = Image.new('RGBA', im.size, (*color, 255))
    back.alpha_composite(im)
    card = ImageEnhance.Brightness(back.resize(SIZE).filter(ImageFilter.GaussianBlur(px(50)))).enhance(0.75)
    card.alpha_composite(im, (SIZE[0] - im.width, max(0, (SIZE[1] - im.height) // 2)))
    return card.convert('RGB')


def portrait(im):
    """Upright art as a tilted card on the right, in front of a blur of itself: how the game shows Light Cones."""
    # The wiki's pictures have a pale frame of their own, about 17 px of 904.
    im = ImageOps.crop(im.convert('RGB'), round(im.width * 0.022))
    card = ImageOps.fit(im, SIZE, Image.LANCZOS, centering=(0.5, 0.3)).filter(ImageFilter.GaussianBlur(px(12)))
    card = ImageEnhance.Brightness(card).enhance(0.8).convert('RGBA')
    framed = ImageOps.expand(high(im, px(312)), px(4), (235, 238, 245)).convert('RGBA')
    # Room around it, so that the turned edges and the shadow aren't cut off.
    room = px(30)
    sheet = Image.new('RGBA', (framed.width + 2 * room, framed.height + 2 * room))
    sheet.paste(framed, (room, room))
    sheet = sheet.rotate(-5, Image.BICUBIC)
    shadow = Image.new('RGBA', sheet.size)
    shadow.putalpha(sheet.getchannel('A').filter(ImageFilter.GaussianBlur(px(8))).point(lambda a: a * 0.6))
    at = (SIZE[0] - sheet.width + px(4), (SIZE[1] - sheet.height) // 2)
    for layer in (shadow, sheet):
        whole = Image.new('RGBA', SIZE)
        whole.paste(layer, at)
        card.alpha_composite(whole)
    return card.convert('RGB')


def up_to(im, right):
    """The card ends where the subject does (`right`, a fraction of the width), so that it's on the right. What's
    left of it stays; where the picture has nothing more there, it goes on mirrored and blurred, never empty."""
    im = high(im.convert('RGB'))
    end = round(im.width * right)
    im = im.crop((max(0, end - SIZE[0]), 0, end, SIZE[1]))
    gap = SIZE[0] - im.width
    if not gap:
        return im
    card = Image.new('RGB', SIZE)
    card.paste(im, (gap, 0))
    mirrored = ImageOps.mirror(im)
    for x in range(gap - im.width, -im.width, -im.width):
        card.paste(mirrored, (x, 0))
        mirrored = ImageOps.mirror(mirrored)
    # Blurred where it's made up, turning sharp just before the real picture starts.
    ramp = min(gap, px(24))
    mask = Image.new('L', SIZE, 0)
    mask.paste(255, (0, 0, gap, SIZE[1]))
    mask.paste(ImageOps.mirror(Image.linear_gradient('L').rotate(90)).resize((ramp, SIZE[1])), (gap - ramp, 0))
    card.paste(card.filter(ImageFilter.GaussianBlur(px(24))), (0, 0), mask)
    return card


def panel(im):
    """HI3's weapon panel: it ends where the first stigma starts, at the strongest vertical line there."""
    g = im.convert('L').resize((800, 400))
    def line(x):
        return ImageStat.Stat(ImageChops.difference(g.crop((x, 90, x + 1, 310)), g.crop((x + 2, 90, x + 3, 310)))).mean[0]
    return max(range(195, 280), key=line) / 800


def cut(im, box):
    return im.crop((int(im.width * box[0]), int(im.height * box[1]), int(im.width * box[2]), int(im.height * box[3])))


def high(im, h=SIZE[1]):
    return im.resize((round(im.width * h / im.height), h), Image.LANCZOS)


def on_dark(im):
    """Without see-through parts."""
    flat = Image.new('RGBA', im.size, (34, 38, 48, 255))
    flat.alpha_composite(im.convert('RGBA'))
    return flat


def alone(im):
    """A weapon cut out of a bigger picture, on a blurred background in its own colors."""
    w, h = px(236), SIZE[1]
    im = on_dark(im)
    scale = min(w / im.width, px(330) / im.height)
    im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
    back = im.resize((w, h)).filter(ImageFilter.GaussianBlur(px(45)))
    # Its edges fade into the background.
    mask = Image.new('L', im.size, 0)
    edge = px(10)
    mask.paste(255, (edge, edge, im.width - edge, im.height - edge))
    back.paste(im, ((w - im.width) // 2, round(h * 0.45) - im.height // 2), mask.filter(ImageFilter.GaussianBlur(px(5))))
    return back


def equipment(im, box, stigmata):
    """The weapon on the right of the card and its stigmata next to it, under the text."""
    if box == 'panel':
        end = panel(im)
        right, left = high(on_dark(cut(im, [0.01, 0.04, end, 0.96]))), high(on_dark(cut(im, [end, 0.04, 0.975, 0.96])))
    else:
        right, left = alone(cut(im.convert('RGBA'), box)), None
        if stigmata:
            tiles = [ImageOps.fit(on_dark(t), (px(150), SIZE[1]), Image.LANCZOS) for t in stigmata]
            left = Image.new('RGBA', (px(156) * len(tiles), SIZE[1]), right.getpixel((3, SIZE[1] // 2)))
            for i, t in enumerate(tiles):
                left.paste(t, (px(156) * i, 0))
    # White backgrounds are toned down: they outshine the weapon, and the text that reaches them.
    light = ImageStat.Stat(right.convert('L')).mean[0]
    if light > 150:
        right = ImageEnhance.Brightness(right).enhance(150 / light)
    card = Image.new('RGBA', SIZE, right.getpixel((3, SIZE[1] // 2)))
    x = SIZE[0] - right.width
    if left:
        card.paste(left, (x - left.width + px(6), 0))
    mask = Image.new('L', right.size, 0)
    mask.paste(255, (px(12), 0, right.width, right.height))
    card.paste(right, (x, 0), mask.filter(ImageFilter.BoxBlur((px(6), 0))))
    return card.convert('RGB')


def shrink(data, figure=None, part=None, box=None, stigmata=(), upright=None):
    im = Image.open(io.BytesIO(data))
    if upright:
        return portrait(im)
    if box:
        return equipment(im, box, stigmata)
    if part:
        return up_to(im, part[1])
    if not figure:
        return ImageOps.fit(im.convert('RGB'), SIZE, Image.LANCZOS)
    im = im.convert('RGBA')
    im = im.crop(im.getchannel('A').getbbox())
    # Wide enough to show the upper body; what doesn't fit is cut off at the bottom.
    w = min(int(SIZE[0] * 0.72), int(im.width * SIZE[1] * 1.35 / im.height))
    im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    return right_side(im)


class NotThere(RuntimeError):
    pass


def picture(a):
    """The first of the updater's choices that's there, and its address."""
    for p in a['pictures']:
        try:
            return p, p.get('url') or wiki_url(a['wiki'], p['title'])
        except NotThere:
            pass
    raise NotThere('no picture on the wiki yet')


def stigmata(s):
    """Their pictures: by their names on HI3's wiki, or parts of one picture. The card does without if there are none."""
    if not s:
        return []
    if isinstance(s, dict):
        im = Image.open(io.BytesIO(get(s['url'])))
        return [cut(im, b) for b in s['boxes']]
    try:
        return [Image.open(io.BytesIO(get(wiki_url('honkaiimpact3.fandom.com', f'{n}.png')))) for n in s]
    except NotThere:
        return []


def one(a, folder, again):
    out = folder / a['game'] / (a['file'] + '.webp')
    if out.exists() and not again:
        return None
    try:
        p, url = picture(a) if 'pictures' in a else (a, a.get('url') or wiki_url(a['wiki'], a['title']))
        im = shrink(get(url), p.get('figure'), p.get('part'), p.get('box'), stigmata(p.get('stigmata')), p.get('portrait'))
        out.parent.mkdir(parents=True, exist_ok=True)
        im.save(out, 'WEBP', quality=QUALITY, method=6)
        return f"{a['game']}/{out.name}: {out.stat().st_size // 1024} kB"
    except NotThere as e:
        return f"{'Later' if 'pictures' in a else 'FAILED'} {a['game']}/{a['file']}: {e}"
    except Exception as e:  # keep going, and say what failed
        return f"FAILED {a['game']}/{a['file']}: {e}"


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    args = argparse.ArgumentParser()
    args.add_argument('--all', action='store_true')
    args.add_argument('--jobs', type=Path, default=HERE / 'banner-art.json')
    args.add_argument('--out', type=Path, default=OUT)
    args = args.parse_args()
    with ThreadPoolExecutor(6) as pool:
        lines = [x for x in pool.map(lambda a: one(a, args.out, args.all), json.loads(args.jobs.read_text(encoding='utf-8'))) if x]
    print('\n'.join(lines) or 'Nothing missing.')
    sys.exit(any(x.startswith('FAILED') for x in lines))
