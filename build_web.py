"""Build the installable HTTPS edition, keeping Android and standalone HTML independent."""
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parent
assets = root / 'app/src/main/assets'
web = root / 'web'
target = root / 'build/web'
target.mkdir(exist_ok=True, parents=True)
files = {p.name: p.read_bytes() for p in assets.iterdir() if p.is_file()}
files.update({p.name: p.read_bytes() for p in web.iterdir() if p.is_file() and p.name != 'sw.js'})
html = files['index.html'].decode().replace("worker-src blob:", "worker-src 'self' blob:")
html = html.replace('</head>', '''  <link rel="manifest" href="./manifest.webmanifest">
    <link rel="apple-touch-icon" href="./hanger-180.png">
    <link rel="icon" href="./hanger-192.png">
    <script defer src="./install.js"></script>
  </head>''')
files['index.html'] = html.encode()
worker = (web / 'sw.js').read_bytes()
digest = hashlib.sha256(worker)
for name, data in sorted(files.items()):
    digest.update(name.encode())
    digest.update(hashlib.sha256(data).digest())
version = digest.hexdigest()[:16]
offline = {name: hashlib.sha256(files[name]).hexdigest()
           for name in sorted(files) if not name.endswith('.txt')}
config = f'const version = "{version}"\nconst files = {json.dumps(offline)}\n'
files['sw.js'] = config.encode() + worker
with ZipFile(root / 'build/Garderob-web.zip', 'w', compression=ZIP_DEFLATED) as archive:
    for name, data in sorted(files.items()):
        (target / name).write_bytes(data)
        archive.writestr(name, data)
print(f'Web {version} · {len(files)} files · {target}')
