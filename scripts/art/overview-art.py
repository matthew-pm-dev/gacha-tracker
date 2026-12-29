"""Downloads the art behind the Overview's cards and saves small copies (src/assets/overview/<game>.webp).

    python scripts/art/overview-art.py              all of them
    python scripts/art/overview-art.py hi3 zzz      only these games

Needs Pillow and curl. Picked by hand, one per game; only run it to change a picture. Which part of it a
card shows is in src/games/cardart.ts. How to choose one: "Art behind the cards" in docs/OVERVIEW.md.

    url    -> the picture, or wiki and title: a picture on a wiki, by its file name
    keep   -> the part that's used, [left, top, right, bottom] as fractions: leaves out logos and titles

Every picture's bright parts are toned down to the same level (BRIGHT), so one dimming in index.css
(.game-card.art) keeps the text readable on all of them. Change either, and check the contrast printed here:
at least 4.5 for all.
"""
import io, json, subprocess, sys
from pathlib import Path
from urllib.parse import quote
from PIL import Image, ImageEnhance

SIZE = (740, 1100)  # at least this: cards are 370 px wide and up to about 550 tall, twice that for sharp screens
BRIGHT = 165
OUT = Path(__file__).resolve().parents[2] / 'src' / 'assets' / 'overview'
# As in index.css: --bg, its share (--art-dim), and the darkest text colors on it (--accent, --bad, the lighter --muted).
BG, DIM = (0x14, 0x16, 0x1A), 0.76
TEXT = [(0x6A, 0xA9, 0xFF), (0xFF, 0x7A, 0x7A), (0xB9, 0xC0, 0xCA)]

ART = {
    'genshin': dict(wiki='genshin-impact.fandom.com', title='Version 1.0 Wallpaper 2.png', keep=[0, 0, 1, 0.86]),
    'hsr': dict(wiki='honkai-star-rail.fandom.com', title='Honkai Star Rail Login Screen.png'),
    'zzz': dict(wiki='zenless-zone-zero.fandom.com', title='ZZZ Official Site - Hero Image.png', keep=[0.12, 0, 0.88, 0.73]),
    # HoYoLAB, official: "[Wallpaper] Herrscher of Finality Battlesuit and Stigmata Wallpapers Download" (post 16452295)
    'hi3': dict(url='https://upload-os-bbs.hoyolab.com/upload/2023/02/17/307eaf7150114d5372b02480ac075050_8618683773233351441.jpg', keep=[0, 0.09, 1, 0.97]),
    'endfield': dict(wiki='endfield.wiki.gg', title='Dijiang loading screen.png'),
    'arknights': dict(wiki='arknights.wiki.gg', title='Wallpaper-Arknights.jpg', keep=[0, 0.35, 1, 1]),
}


def get(url):
    r = subprocess.run(['curl', '-sLgf', '-m', '100', '--compressed', '-A', 'art-fetch/1.0', url], capture_output=True)
    if r.returncode:
        raise RuntimeError(f'curl error {r.returncode}: {url}')
    return r.stdout


def address(a):
    if 'url' in a:
        return a['url']
    q = f"https://{a['wiki']}/api.php?action=query&prop=imageinfo&iiprop=url&format=json&titles=" + quote('File:' + a['title'])
    return next(iter(json.loads(get(q))['query']['pages'].values()))['imageinfo'][0]['url']


def luminance(rgb):
    r, g, b = ((c / 255) / 12.92 if c / 255 <= 0.04045 else ((c / 255 + 0.055) / 1.055) ** 2.4 for c in rgb)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def brightest(values):
    """What all but the brightest 2% stay under."""
    return sorted(values)[int(len(values) * 0.98)]


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for game in sys.argv[1:] or ART:
        a = ART[game]
        im = Image.open(io.BytesIO(get(address(a)))).convert('RGB')
        l, t, r, b = a.get('keep', [0, 0, 1, 1])
        im = im.crop((int(l * im.width), int(t * im.height), int(r * im.width), int(b * im.height)))
        scale = max(SIZE[0] / im.width, SIZE[1] / im.height)
        if scale < 1:
            im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
        top = brightest(im.convert('L').resize((200, 120)).tobytes())
        if top > BRIGHT:
            im = ImageEnhance.Brightness(im).enhance(BRIGHT / top)
        im.save(OUT / f'{game}.webp', quality=75)
        small = im.resize((200, 120)).tobytes()
        behind = brightest([luminance([c * (1 - DIM) + d * DIM for c, d in zip(small[i:i + 3], BG)]) for i in range(0, len(small), 3)])
        contrast = min((luminance(c) + 0.05) / (behind + 0.05) for c in TEXT)
        print(f"{game}: {im.width}x{im.height}, {(OUT / f'{game}.webp').stat().st_size // 1024} kB, contrast {contrast:.1f}")


if __name__ == '__main__':
    main()
