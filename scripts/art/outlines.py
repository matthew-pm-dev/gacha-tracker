"""How far everyone's profile art sticks out above the box at the top of their page, for src/games/gear/<game>-outlines.json.

    python scripts/art/outlines.py

Run daily by gear.yml, after the pictures are made, and by hand after changing one or moving someone (`faces`). Always does
everyone: it takes seconds. The page uses it to know whether the link back has to make room (src/games/gear/outline.ts).
Per picture, by its file name: the height in pixels on the page, for each STEP pixels from the box's left edge.
Needs Pillow.
"""
import json, re
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent.parent
GEAR = ROOT / 'src' / 'games' / 'gear'
ART = ROOT / 'src' / 'assets' / 'gear'
STEP, WIDE = 10, 240


def genshin_places():
    """Whose eyes are where, and how much was added at the top."""
    text = (GEAR / 'genshin.ts').read_text('utf8')
    found = re.search(r'faces: \{ usual: \[(\d+), (\d+)\], others: \{(.*?)\} \}', text)
    others = {key(n.strip("' ")): (int(x), int(y)) for n, x, y in re.findall(r"([\w' ]+): \[(\d+), (\d+)\]", found[3])}
    tops = {key(n): top for n, top in json.loads((GEAR / 'genshin-tops.json').read_text('utf8')).items()}
    return (int(found[1]), int(found[2])), others, tops


def key(name):
    return re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-')


def outline(im, left, line, scale=2):
    """`left` and `line`: where the box's left and upper edge are in the file, which is `scale` times as large as on the page."""
    solid = im.convert('RGBA').getchannel('A').point(lambda a: 255 if a > 60 else 0)
    heights = []
    for x in range(0, WIDE, STEP):
        seen = solid.crop((round(left + x * scale), 0, round(left + (x + STEP) * scale), round(line))).getbbox()
        heights.append(round((line - seen[1]) / scale) if seen else 0)
    return heights


def main():
    usual, others, tops = genshin_places()
    k = 572 / 1320
    for game in ('genshin', 'zzz'):
        found = {}
        for file in sorted((ART / game / 'profiles').glob('*.webp')):
            with Image.open(file) as im:
                if game == 'genshin':  # as placed in src/index.css: the eyes are 82px from the left and 68px from the top of the box
                    x, y = others.get(file.stem, usual)
                    found[file.stem] = outline(im, x * k - 164, y * k + tops.get(file.stem, 0) - 136)
                else:  # cut to size already, starting 50px above the box
                    found[file.stem] = outline(im, 0, 100)
        lines = ',\n'.join(f'  {json.dumps(name)}: {json.dumps(heights)}' for name, heights in found.items())
        (GEAR / f'{game}-outlines.json').write_text(f'{{\n{lines}\n}}\n', 'utf8', newline='\n')
        print(f'{game}: {len(found)}')


if __name__ == '__main__':
    main()
