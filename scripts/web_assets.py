"""Build a static browser client from the shared UI, excluding private files and native QA."""
import base64
import hashlib
from pathlib import Path
import re
import shutil
import tempfile
import xml.etree.ElementTree as ET
import zipfile

ROOT = Path(__file__).resolve().parents[1]
UI = ROOT / 'src' / 'ui'
WEB = ROOT / 'web'
VENDOR = ROOT / 'src' / 'vendor'


def source(name):
    if not re.fullmatch(r'[\w-]+\.(?:css|js)', name):
        raise ValueError(name)
    return next((d / name).read_text(encoding='utf-8-sig')
                for d in (WEB, UI, VENDOR, ROOT / 'nursebuddy' / 'lib') if (d / name).is_file())


def deck_photos():
    entries = ET.parse(ROOT / 'src' / 'DeckPhotos.props').findall('ItemGroup/DeckPhoto')
    if not entries:
        raise ValueError('Missing presentation photo manifest')
    for entry in entries:
        name = entry.get('Include', '')
        if not re.fullmatch(r'photo-[a-z0-9_-]+\.jpg', name) or (UI / name).is_symlink():
            raise ValueError(f'Invalid presentation photo: {name}')
        yield UI / name


def build(destination):
    destination.mkdir(exist_ok=True, parents=True)
    html = (UI / 'index.html').read_text(encoding='utf-8')
    start = html.index('<section id="access">')
    end = html.index('<div id="root"')
    login = (WEB / 'login.html').read_text(encoding='utf-8')
    html = html[:start] + login + '\n    ' + html[end:]
    html = html.replace("<title>护研智核</title>", """<title>护研智核 · 护理科研工作台</title>
    <meta name="referrer" content="same-origin">
    <meta name="theme-color" content="#007e70">""")
    html = html.replace("base-uri 'none'", "connect-src 'self' https:; base-uri 'none'")
    html = html.replace('</head>', """  <link rel="stylesheet" href="web.css">
    <link rel="preload" as="script" href="workspace.js" fetchpriority="high">
  </head>""")
    # Keep the complete login path in the first response. Only the exact startup
    # code below is permitted inline. No dependency on a deferred tool download.
    links = r'<link rel="stylesheet" href="([^"]+)"\s*/?>'
    css = '\n'.join(source(name) for name in re.findall(links, html))
    html = re.sub(links, '', html)
    html = html.replace('</head>', '<style>\n' + css + '\n</style>\n  </head>')
    tag = r'<script src="([^"]+)"></script>'
    scripts = re.findall(tag, html)
    excluded = {'android.js', 'qa.js', 'core.js', 'boot.js', 'pptxgenjs.js'}
    if not excluded.issubset(scripts) or scripts[-1] != 'boot.js':
        raise ValueError('Review changed native script manifest')
    startup = "'use strict';\n" + '\n;\n'.join(map(source, ['bridge.js', 'core.js', 'boot.js']))
    if '</script' in startup.lower() or '</style' in css.lower():
        raise ValueError('Unexpected inline closing tag')
    digest = base64.b64encode(hashlib.sha256(startup.encode()).digest()).decode()
    html = html.replace("script-src 'self';", f"script-src 'self' 'sha256-{digest}';")
    html = re.sub(tag, '', html).replace('</body>', '<script>' + startup + '</script>\n  </body>')
    (destination / 'index.html').write_bytes(html.encode())
    tools = ['files.js', *(name for name in scripts if name not in excluded | {'jszip.js', 'jstat.js'})]
    workspace = '\n;\n'.join(map(source, tools)) + '\n;\nwindow.nurseWorkspaceReady = true;\n'
    (destination / 'workspace.js').write_bytes(workspace.encode())
    sources = [VENDOR / 'pptxgenjs.js', VENDOR / 'jszip.js', VENDOR / 'jstat.js',
               UI / 'mark.svg', UI / 'hero.svg', UI / 'buddy.png', UI / 'yixiao.png',
               *deck_photos(), ROOT / 'docs' / 'photo-sources.md']
    for name in ('lucide', 'jstat', 'jszip', 'pptxgenjs'):
        sources.append(VENDOR / (name + '-LICENSE.txt'))
    for path in sources:
        shutil.copyfile(path, destination / path.name)


if __name__ == '__main__':
    output = ROOT / '交付' / 'NurseSeed-web-1.8.zip'
    output.parent.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        stage = Path(tmp) / 'app'
        build(stage)
        local = ROOT / 'build' / 'web'
        local.mkdir(exist_ok=True, parents=True)
        with zipfile.ZipFile(output, 'w', zipfile.ZIP_DEFLATED) as package:
            for file in sorted(stage.iterdir()):
                package.write(file, 'app/' + file.name)
                shutil.copyfile(file, local / file.name)
        print(output.name, len(list(stage.iterdir())), 'files')
