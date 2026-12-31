"""Convert Fashionpedia 2020 annotations (CC BY 4.0) without importing images.

python tools/fashionpedia.py train.json val.json
See docs/recommender.md for sources, mapping and limitations.
"""
import hashlib
import json
import mmap
import sys
from collections import defaultdict, Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CHECKS = ('f6af94fb8712bd8170a49c857e842e1227e6806c4f33f32340db0c849133e006',
          'f831f415edad12d52acde8b138fe7ebd1592b57bf0dcd6a3b63ba8cabd208223')
# Codes use the app vocabulary. "shoe" represents any footwear for this source.
TYPES = 'tee shirt tank polo knit hoodie cardigan pants jeans jogger skirt shorts dress jacket coat windbreaker blazer down bag hat scarf shoe'.split()
SHAPES = ['', 'slim', 'regular', 'relaxed', 'oversize']
DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz'

def rows(data, key):
    """Read one record at a time, keeping masks and photo URLs out of memory."""
    i = data.find(b'"' + key.encode() + b'": [')
    if i < 0:
        raise ValueError(key)
    start = data.find(b'[', i) + 1
    end = data.find(b'\n  ]', start)
    assert end > start
    while start < end:
        stop = data.find(b'\n    }', start, end)
        if stop == -1:
            break
        yield json.loads(data[start:stop+6])
        start = stop+7

def garment(c, attrs):
    if c == 0:
        return 'polo' if 1 in attrs else 'shirt'
    if c == 1:
        return 'hoodie' if 16 in attrs else 'tank' if attrs & {10,11,156} else 'tee'
    if c in [2,3]:
        return 'hoodie' if 16 in attrs else 'knit' if c == 2 else 'cardigan'
    if c == 6:
        return 'jeans' if 36 in attrs else 'jogger' if attrs & {37,48} else 'pants'
    if c in [4,9]:
        if attrs & {17,33}:
            return 'blazer'
        if attrs & {19,85}:
            return 'down'
        if attrs & {23,29,30,87}:
            return 'windbreaker'
        return 'coat' if c == 9 else 'jacket'
    return {7:'shorts',8:'skirt',10:'dress',14:'hat',23:'shoe',24:'bag',25:'scarf'}.get(c)

def cut(attrs):
    for shape, codes in [(4,{138}), (3,{131,132,137}), (1,{135,106}), (2,{136,128})]:
        if attrs & codes:
            return shape
    return 0

def near(a,b):
    # Horizontal overlap plus a plausible vertical order of the two garments.
    x,y,w,h = a[2]
    u,v,r,s = b[2]
    return (min(x+w,u+r)-max(x,u) >= .35*min(w,r) and y+h/2 < v+s/2
            and v-y-h < .4*max(h,s))

def style_hint(parts, cues):
    # Weak cues for stratification, not Fashionpedia's labels.
    if {297,300} & cues:
        return 'grunge'
    if {40,47,321} & cues:
        return 'tech'
    if {8,39,143} & cues:
        return 'y2k'
    if 'jogger' in parts or {29,48} & cues:
        return 'sport'
    if {'down','windbreaker'} & parts or {80,87} & cues:
        return 'outdoor'
    if 'blazer' in parts or 33 in cues:
        return 'formal'
    if {'polo','cardigan'} & parts or 332 in cues:
        return 'preppy'
    if {'hoodie','hat'} & parts or {131,138,320} & cues:
        return 'street'
    if 'coat' in parts or {81,329,330} & cues:
        return 'classic'
    if 'shirt' in parts or {'pants','knit'} <= parts:
        return 'smart'
    if 317 in cues and not (set(range(318,341)) & cues) and 'jeans' not in parts:
        return 'minimal'
    return 'casual'

def collect(path, expected):
    by_image = defaultdict(lambda:defaultdict(list))
    with open(path,'rb') as f, mmap.mmap(f.fileno(),0,access=mmap.ACCESS_READ) as data:
        if hashlib.sha256(data).hexdigest() != expected:
            raise ValueError('Wrong Fashionpedia 2020 input or checksum mismatch')
        for a in rows(data,'annotations'):
            c = a['category_id']
            if c > 25 or a['iscrowd']:
                continue
            attrs = set(a['attribute_ids'])
            kind = garment(c,attrs)
            if not kind:
                continue
            group = ('top' if c<=3 else 'outer' if c in [4,9] else
                     'bottom' if c in [6,7,8] else 'dress' if c==10 else kind)
            by_image[a['image_id']][group].append((kind,cut(attrs),a['bbox'],attrs))
        names = {im['id']:im['file_name'] for im in rows(data,'images')}
    assert names and set(by_image) <= names.keys()
    records = {}
    seen = set()
    for key, g in sorted(by_image.items()):
        if any(len(g[k])>1 for k in ('top','bottom','outer','dress','bag','hat','scarf')) or len(g['shoe'])>2:
            continue
        if g['dress']:
            if g['top'] or g['bottom']:
                continue
        elif not (g['top'] and g['bottom'] and near(g['top'][0],g['bottom'][0])):
            continue
        parts = [g[k][0] for k in ('top','bottom','dress','outer','bag','hat','scarf','shoe') if g[k]]
        if len(parts)<2 or names[key] in seen:
            continue
        seen.add(names[key])
        style = style_hint({p[0] for p in parts},set().union(*(p[3] for p in parts)))
        records[key] = (style, [(p[0],p[1]) for p in parts])
    print(path, len(records), Counter(row[0] for row in records.values()))
    return records,seen

def main(train_file, val_file):
    train, used = collect(train_file,CHECKS[0])
    val, held = collect(val_file,CHECKS[1])
    assert not used & held and not train.keys() & val.keys()
    labels = sorted({s for s,_ in train.values()})
    output = ['// Generated by tools/fashionpedia.py. Fashionpedia 2020, CC BY 4.0. See Fashionpedia-LICENSE.txt.',
              'export const catalogTypes = '+json.dumps(TYPES),
              'export const catalogCuts = '+json.dumps(SHAPES),
              'export const catalogStyles = '+json.dumps(labels),
              '// Per image: original id, style index, then type/cut pairs. Indexes are base 36.',
              'export const catalogRows = ' + chr(96)]
    for key,(label,parts) in train.items():
        data = ''.join(DIGITS[TYPES.index(kind)] + str(fit) for kind,fit in parts)
        output.append(str(key)+':'+DIGITS[labels.index(label)]+data)
    output.append(chr(96)+'.trim().split("\\n")')
    (ROOT/'app/src/main/assets/catalog.js').write_text('\n'.join(output)+'\n',encoding='utf8')
    cases = [[key,top,SHAPES[tc],bottom,SHAPES[bc]] for key,(_,parts) in val.items()
             if parts[0][0]!='dress' for (top,tc),(bottom,bc) in [parts[:2]]]
    assert len(cases)>100 and len(train)>=3000
    (ROOT/'tests/fashionpedia-val.json').write_text(json.dumps(cases,indent=None,separators=(',',':')).replace('],[','],\n[')+'\n',encoding='utf8')
    print(len(cases),'held-out cases')

if __name__ == '__main__':
    main(*sys.argv[1:])
