"""The small square portraits of ZZZ's agents (characters/), cut so every face fills the frame, about as in the game's character select.

    python scripts/art/agent-tiles.py             only agents who aren't in agent-tiles.json yet
    python scripts/art/agent-tiles.py --all       everyone's picture again (after changing SIZE)
    python scripts/art/agent-tiles.py Yixuan Zhao these again (after changing their line)

Run daily by gear.yml, after the updater, which saves new agents' whole icon. Needs Pillow, numpy, scipy and curl.
The wiki's icons leave some small or low in the frame. The pictures of the game's own character select (slanted, too narrow
for a square) are the same art, so the script finds where one sits in the icon: that's how close the game goes. agent-tiles.json
has the result: [left, top, side] of the square in the icon, in pixels. To correct one, change it and run this with their name.
Who can't be found keeps the whole icon, and the next run tries again.
"""
import importlib.util, io, json, sys
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image
from findface import GOOD, SURE, flat, search

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('agent_art', HERE / 'agent-art.py')
agent_art = importlib.util.module_from_spec(spec)
spec.loader.exec_module(agent_art)

PLACES = HERE / 'agent-tiles.json'
OUT = agent_art.OUT / 'characters'
GAME = 'https://static.nanoka.cc'
SIZE = 200  # a bit larger than twice what the tiles show on most screens
MIDDLE = (122, 110)  # the middle of the square, in the game's picture (256x250)
SIDE = 205  # and its side: a little less of the agent than the game shows from top to bottom


def get(path):
    return agent_art.banner_art.get(f'{GAME}/{path}')


def game_pictures(agents):
    """The name of each agent's picture in the game's files, without outfits. Only agents who are out."""
    version = json.loads(get('manifest.json'))['zzz']['live']
    listed = {c['en'].lower(): c['icon'].replace('IconRole', 'IconRoleSelect') for c in json.loads(get(f'zzz/{version}/character.json')).values()}
    found = {}
    for a in agents:
        names = {a[k].lower() for k in ('name', 'full', 'short') if a.get(k)}
        same = [i for en, i in listed.items() if en in names] or [i for en, i in sorted(listed.items(), key=lambda e: -len(e[0])) if any(f' {en} ' in f' {n} ' for n in names)]  # the longest: both Billys have "Billy" in them
        if same:
            found[a['name']] = same[0]
    return found


def place_of(icon, seen):
    """[left, top, side] in the icon, and how alike the two pictures were. Some icons are tilted, the game's picture isn't."""
    back = flat(icon)
    turned = lambda deg: seen.rotate(deg, Image.BICUBIC)
    best = (*search(back, seen, 64, np.geomspace(0.5, 2.2, 36)), 0)
    if best[0] < SURE:
        best = max(best, *((*search(back, turned(deg), 64, np.geomspace(0.6, 1.8, 20)), deg) for deg in range(-28, 29, 4)))
    score, k, left, top = max(best[:4], search(back, turned(best[4]), 128, np.geomspace(best[1] / 1.05, best[1] * 1.05, 11)))
    side = min(icon.width, icon.height, SIDE * k)
    at = lambda start, middle, most: round(max(0, min(most - side, start + middle * k - side / 2)))
    return [at(left, MIDDLE[0], icon.width), at(top, MIDDLE[1], icon.height), int(side)], score


def find(job):
    name, icon, seen = job
    return name, *place_of(icon, seen)


def main():
    agents = json.loads((agent_art.GEAR / 'zzz-characters.json').read_text('utf-8'))
    places = json.loads(PLACES.read_text('utf-8')) if PLACES.exists() else {}
    names = [a['name'] for a in agents]
    asked = sys.argv[1:]
    todo = names if '--all' in asked else asked or [n for n in names if n not in places]
    unknown = [n for n in todo if n not in names]
    if unknown:
        sys.exit(f'Not on the list of agents: {", ".join(unknown)}')
    if not todo:
        return
    full = {a['name']: a.get('full', a['name']) for a in agents}
    with ThreadPoolExecutor(6) as pool:
        icons = dict(zip(todo, pool.map(lambda n: agent_art.picture(f'Agent {full[n]} Icon.png'), todo)))
        new = [n for n in todo if n not in places]
        files = game_pictures([a for a in agents if a['name'] in new]) if new else {}
        for n in new:
            if n not in files:
                print(f'{n}: no picture in the game\'s files yet, keeps the whole icon')
        seen = dict(zip(files, pool.map(lambda f: Image.open(io.BytesIO(get(f'assets/zzz/{f}.webp'))).convert('RGBA'), files.values())))
    with ProcessPoolExecutor(4) as pool:
        for name, place, score in pool.map(find, [(n, icons[n], seen[n]) for n in files]):
            print(f'{name}: {place}, {score:.2f} alike')
            if score >= GOOD:
                places[name] = place
            else:
                print(f'{name}: not found in their icon, which stays whole')
    for n in todo:
        if n in places:
            left, top, side = places[n]
            size = min(SIZE, side)
            icons[n].resize((size, size), Image.LANCZOS, box=(left, top, left + side, top + side)).save(OUT / f'{agent_art.art_key(n)}.webp', quality=86, method=6)
    PLACES.write_text('{\n' + ',\n'.join(f'  {json.dumps(k, ensure_ascii=False)}: {json.dumps(v)}' for k, v in sorted(places.items())) + '\n}\n', 'utf-8', newline='\n')


if __name__ == '__main__':
    main()
