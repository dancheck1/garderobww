"""Compare the release contents to the tested local assets and manifest."""
from pathlib import Path
from xml.etree import ElementTree
from zipfile import ZipFile

source = Path('app/src/main')
manifest = ElementTree.parse(source / 'AndroidManifest.xml')
assert not manifest.findall('uses-permission')
with ZipFile('build/Garderob.apk') as apk:
    assert apk.testzip() is None
    required = {'classes.dex', 'AndroidManifest.xml', 'resources.arsc', 'res/drawable/icon.xml'}
    assert required.issubset(apk.namelist())
    assets = list((source / 'assets').glob('*'))
    for path in assets:
        assert apk.read('assets/' + path.name) == path.read_bytes(), path
    assert not any(name.endswith(('.jks', '.keystore', '.json')) for name in apk.namelist())
    print('APK OK:', len(assets), 'assets identical, DEX and resources present')
