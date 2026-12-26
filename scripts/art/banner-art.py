"""Downloads official banner art and saves small copies for the app (src/assets/banners/).

    python scripts/art/banner-art.py          only what's missing
    python scripts/art/banner-art.py --all    everything again (after changing the size below)
    python scripts/art/banner-art.py --jobs <file> [--out <folder>]
                                              the ones the banner updater asks for (docs/BANNERS.md)

Needs Pillow and curl. New banners of Genshin, HSR, ZZZ and Endfield get theirs through --jobs, every
day on GitHub. What was picked by hand is in banner-art.json next to this file, and wins:
    game, file  -> src/assets/banners/<game>/<file>.webp. The name has to be the one the app looks
                   for: <type>-<start date>-<banner name>, or just the type for standard banners
                   (bannerArtKey in src/games/bannerart.ts; a test checks them).
    url         -> the picture, or
    wiki, title -> a picture on a wiki, by its file name
    figure      -> true for a character picture without a background: put on the right of an empty card

    part        -> [left, right] as fractions of the width: only show that part, on the right of the
                   card. For art with its subject on the left, where the card's text covers it

SIZE: cards on the banner picker are about 260 to 450 px wide, so 640x360 stays sharp on most
screens. Change it, and run with --all, whenever the cards change size.
"""
import argparse, io, json, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import quote
from PIL import Image, ImageChops, ImageOps

SIZE = (640, 360)
QUALITY = 72
HERE = Path(__file__).resolve().parent
OUT = HERE.parent.parent / 'src' / 'assets' / 'banners'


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
    """The picture on the right of an empty card, its left edge fading out."""
    fade = Image.linear_gradient('L').rotate(90).resize((60, im.height))
    alpha = im.getchannel('A')
    alpha.paste(ImageChops.multiply(alpha.crop((0, 0, 60, im.height)), fade), (0, 0))
    im.putalpha(alpha)
    card = Image.new('RGBA', SIZE, (0, 0, 0, 0))
    card.paste(im, (SIZE[0] - im.width, max(0, (SIZE[1] - im.height) // 2)))
    return card


def shrink(data, figure, part):
    im = Image.open(io.BytesIO(data))
    if part:
        im = im.convert('RGBA').crop((int(im.width * part[0]), 0, int(im.width * part[1]), im.height))
        return right_side(im.resize((round(im.width * SIZE[1] / im.height), SIZE[1]), Image.LANCZOS))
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
    """The first of the updater's choices that's on the wiki, and its part."""
    for p in a['pictures']:
        try:
            return wiki_url(a['wiki'], p['title']), p.get('part')
        except NotThere:
            pass
    raise NotThere('no picture on the wiki yet')


def one(a, folder, again):
    out = folder / a['game'] / (a['file'] + '.webp')
    if out.exists() and not again:
        return None
    try:
        if 'pictures' in a:
            url, part = picture(a)
        else:
            url, part = a.get('url') or wiki_url(a['wiki'], a['title']), a.get('part')
        im = shrink(get(url), a.get('figure'), part)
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
