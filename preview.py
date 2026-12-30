"""Bundle all assets into self-contained HTML. The weather feature still uses Open-Meteo."""
from pathlib import Path
from base64 import b64encode
import re
from hashlib import sha256
import json

assets = Path('app/src/main/assets')
def read(name):
    return (assets / name).read_text(encoding='utf8')

def encoded(name):
    return b64encode((assets/name).read_bytes()).decode()

def embedded_font(match):
    return f'url(data:font/woff2;base64,{encoded(match.group(1))})'

css = re.sub(r'url\(([^)]+\.woff2)\)', embedded_font, read('style.css'))
files = {name:encoded(name) for name in ['ort.js','matte.js','engine.wasm','u2netp.onnx','types.onnx','three.js']}
modules = ['const embedded = '+json.dumps(files), '''
async function binary(name){
 const value=atob(embedded[name])
 const out=new Uint8Array(value.length)
 for(let i=0;i<value.length;i++)out[i]=value.charCodeAt(i)
 return out.buffer
}
''']
for name in ['icons', 'controls', 'art', 'storage', 'images', 'traits', 'photo', 'model','weather','sky','studio','picker','inspector','app']:
    code = read(name + '.js')
    code = re.sub(r"import \{[^}]*\} from '[^']+'", '', code)
    code = code.replace('export ', '')
    if name == 'storage':
        code = 'const {openDB,save,loadImage,withImages}=(()=>{\n'+code+'\nreturn {openDB,save,loadImage,withImages}})()'
    modules.append(code)
script = '\n;\n'.join(modules)
digest = b64encode(sha256(script.encode()).digest()).decode()
html = read('index.html').replace("script-src 'self'", f"font-src data:; script-src 'sha256-{digest}'")
html = html.replace('<link rel="stylesheet" href="style.css" />', '<style>'+css+'</style>')
html = html.replace('<script type="module" src="app.js"></script>', '<script type="module">'+script+'</script>')
for file in sorted(assets.glob('*-LICENSE.txt')):
    html += '\n<!-- '+read(file.name)+' -->'
Path('build').mkdir(exist_ok=True)
Path('build/Garderob.html').write_text(html, encoding='utf8')
