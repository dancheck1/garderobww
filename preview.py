"""Bundle all assets into self-contained HTML. The weather feature still uses Open-Meteo."""
from pathlib import Path
from base64 import b64encode
import re
from hashlib import sha256
import argparse
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--fitting', action='store_true', help='Build only the lightweight 3D fitting room')
fitting=parser.parse_args().fitting

assets = Path('app/src/main/assets')
def read(name):
    return (assets / name).read_text(encoding='utf8')

def encoded(name):
    return b64encode((assets/name).read_bytes()).decode()

def embedded_font(match):
    return f'url(data:font/woff2;base64,{encoded(match.group(1))})'

css = re.sub(r'url\(([^)]+\.woff2)\)', embedded_font, read('style.css'))
files = ['ort.js','matte.js','engine.wasm','u2netp.onnx','types.onnx','three.js','ogl.js','cloth.bin','avatar.bin','groom.bin',
         'score-worker.js','fitcheck.onnx','captions.bin'] + [f'fashion-{n}.bin' for n in range(5)]
modules = ['''
async function binary(name){
 const value=atob(document.getElementById('asset-'+name).textContent)
 const out=new Uint8Array(value.length)
 for(let i=0;i<value.length;i++)out[i]=value.charCodeAt(i)
 return out.buffer
}
''']
common = ['icons','controls','art','storage','images','traits','model','figure-mesh','avatar','face-data','head-data','transfer','studio-light',
          'portrait','figure','mirror','fitting']
full = ['sky','photo','weather','studio','picker','inspector','captions','catalog','samples','patterns','inspiration','vision','recommend','taste','ideas','app']
for name in common + ([] if fitting else full):
    code = read(name + '.js')
    code = re.sub(r"import \{[^}]*\} from '[^']+'", '', code)
    code = code.replace('export ', '')
    if name == 'storage':
        public = 'openDB,save,loadImage,withImages,vectorRevision,savedVector,cacheVector'
        code = 'const {'+public+'}=(()=>{\n'+code+'\nreturn {'+public+'}})()'
    modules.append(code)
if fitting:
    modules.append(Path('tools/try-on.js').read_text(encoding='utf8'))
    files = ['ogl.js','cloth.bin','avatar.bin','groom.bin']
script = '\n;\n'.join(modules)
digest = b64encode(sha256(script.encode()).digest()).decode()
html = read('index.html').replace("script-src 'self'", f"font-src data:; script-src 'sha256-{digest}'")
if fitting:
    html = html.replace('Личный гардероб','3D-примерка').replace("https://api.open-meteo.com https://geocoding-api.open-meteo.com","")
    html = re.sub(r'<nav.*?</nav>', '', html)
html = html.replace('<link rel="stylesheet" href="style.css" />', '<style>'+css+'</style>')
html = html.replace('<script type="module" src="app.js"></script>', '<script type="module">'+script+'</script>')
for file in sorted(assets.glob('*-LICENSE.txt')):
    html += '\n<!-- '+read(file.name)+' -->'
Path('build').mkdir(exist_ok=True)
output = Path('build/Try-on.html' if fitting else 'build/Garderob.html')
with output.open('w', encoding='utf8', newline='\n') as stream:
    before, after = html.split('</body>', 1)
    stream.write(before)
    for name in files:
        stream.write(f'<script type="application/octet-stream" id="asset-{name}">')
        stream.write(encoded(name))
        stream.write('</script>\n')
    if not fitting:
        for pic in sorted(assets.glob('taste-*.jpg')):
            stream.write(f'<script type="application/octet-stream" id="asset-{pic.name}">data:image/jpeg;base64,{encoded(pic.name)}</script>\n')
    stream.write('</body>'+after)
