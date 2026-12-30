#!/usr/bin/env python3
"""Download the CC0 furniture + textures the apartment is built from (polyhaven.com, public domain) into assets/.
   Run with .venv-blender/bin/python. Skips what is already there."""
import json, os, urllib.request
from concurrent.futures import ThreadPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = HERE + '/assets'
MODELS = '''mid_century_lounge_chair modern_arm_chair_01 sofa_02 modern_coffee_table_01 side_table_tall_01 round_wooden_table_01
dining_chair_02 bar_chair_round_01 modern_ceiling_lamp_01 industrial_pipe_lamp potted_plant_01 potted_plant_02 potted_plant_04
book_encyclopedia_set_01 decorative_book_set_01 brass_vase_01 ceramic_vase_01 ceramic_vase_02 Camera_01 mantel_clock_01 Ukulele_01
modern_wooden_cabinet wooden_bowl_01 tea_set_01 outdoor_table_chair_set_01 vintage_binocular bronze_whale_statue wall_clock
seadogs_compass wine_bottles_01 wooden_cutting_board vintage_electric_kettle chess_set wicker_basket_01 vintage_suitcase'''.split()
TEXTURES = 'herringbone_parquet black_walnut_veneer_01 white_plaster_02 rough_linen wood_floor_deck poly_wool_herringbone oak_veneer_01'.split()
def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'asset-fetch'}), timeout=120).read()
def save(url, path):
    if os.path.exists(path): return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    data = get(url); open(path, 'wb').write(data)
def model(n):
    d = json.loads(get('https://api.polyhaven.com/files/' + n))['gltf']['2k']['gltf']
    for rel, f in d['include'].items():
        assert '..' not in rel and not rel.startswith('/')
        save(f['url'], f'{OUT}/{n}/{rel}')
    save(d['url'], f'{OUT}/{n}/{n}.gltf')
def texture(n):
    d = json.loads(get('https://api.polyhaven.com/files/' + n))
    for k, s in (('Diffuse', 'col'), ('nor_gl', 'nor'), ('Rough', 'rough')):
        if k in d: save(d[k]['2k']['jpg']['url'], f'{OUT}/tex/{n}_{s}.jpg')
with ThreadPoolExecutor(8) as ex:
    for n, f in [(n, ex.submit(model, n)) for n in MODELS] + [(n, ex.submit(texture, n)) for n in TEXTURES]:
        try: f.result()
        except Exception as e: print(n, repr(e))
