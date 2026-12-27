"""Bundle the same UI into a single local HTML preview, with no external requests."""
from pathlib import Path
from base64 import b64encode
import re
from hashlib import sha256

assets = Path('app/src/main/assets')
def read(name):
    return (assets / name).read_text(encoding='utf8')

def embedded_font(match):
    font = b64encode((assets / match.group(1)).read_bytes()).decode()
    return f'url(data:font/woff2;base64,{font})'

css = re.sub(r'url\(([^)]+\.woff2)\)', embedded_font, read('style.css'))
modules = []
for name in ['icons', 'art', 'storage', 'photo', 'model', 'app']:
    code = read(name + '.js')
    code = re.sub(r"import \{[^}]*\} from '[^']+'", '', code)
    code = code.replace('export ', '')
    if name == 'storage':
        code = 'const {openDB,save}=(()=>{\n'+code+'\nreturn {openDB,save}})()'
    modules.append(code)
script = '\n;\n'.join(modules)
digest = b64encode(sha256(script.encode()).digest()).decode()
html = read('index.html').replace("default-src 'self';", f"default-src 'self'; font-src data:; script-src 'sha256-{digest}';")
html = html.replace('<link rel="stylesheet" href="style.css" />', '<style>'+css+'</style>')
html = html.replace('<script type="module" src="app.js"></script>', '<script type="module">'+script+'</script>')
for license in ('Manrope','Lucide'):
    html += '\n<!-- '+read(license+'-LICENSE.txt')+' -->'
Path('build').mkdir(exist_ok=True)
Path('build/Garderob.html').write_text(html, encoding='utf8')
