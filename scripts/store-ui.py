#!/usr/bin/env python3
"""
Kleine adb-Hilfe für scripts/store-screens.sh: findet Text auf dem Bildschirm über uiautomator und tippt ihn an.

  store-ui.py texts                      sichtbare Texte mit Mittelpunkt
  store-ui.py tap|tapx|tapi <text> [n] [warten]   enthält | genau | genau ohne Groß- und Kleinschreibung
  store-ui.py scrollto <text> <y> [x]    wischen, bis der Text bei y steht (x: genauer Text)
  store-ui.py shot <datei>               Bildschirmfoto
  store-ui.py link <pfad> [warten]       daylight://<pfad> öffnen
  store-ui.py swipe x1 y1 x2 y2 [ms]
"""
import os, re, subprocess, sys, time, unicodedata, xml.etree.ElementTree as ET

PKG = 'de.behla.daylight'

def adb(*args, out=False):
    r = subprocess.run(['adb', *args], capture_output=True)
    return r.stdout if out else None

def dump():
    for _ in range(3):
        adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml')
        raw = adb('exec-out', 'cat', '/sdcard/ui.xml', out=True)
        try:
            return ET.fromstring(raw)
        except ET.ParseError:
            time.sleep(0.5)
    raise SystemExit('dump failed')

def nodes(root):
    for n in root.iter('node'):
        label = n.get('text') or n.get('content-desc') or ''
        m = re.findall(r'\d+', n.get('bounds', ''))
        if label and len(m) == 4:
            x1, y1, x2, y2 = map(int, m)
            yield label, ((x1 + x2) // 2, (y1 + y2) // 2), (x1, y1, x2, y2)

def fold(text):
    # Groß und klein gleich, auch Türkisch: Android schreibt Knöpfe als DEĞİŞTİR, Python als DEĞIŞTIR
    plain = ''.join(c for c in unicodedata.normalize('NFKD', text.casefold()) if not unicodedata.combining(c))
    return plain.replace('ı', 'i')

def find(text, exact=False):
    root = dump()
    hits = [(l, c, b) for l, c, b in nodes(root) if (l == text if exact else text.lower() in l.lower())]
    # Eine ScrollView hält auch Elemente außerhalb des Bildschirms; die sichtbaren zuerst
    hits.sort(key=lambda h: not (150 < h[1][1] < 2300))
    return hits

cmd = sys.argv[1]
if cmd == 'texts':
    for l, c, b in nodes(dump()):
        print(c, repr(l[:70]))
elif cmd in ('tap', 'tapx', 'tapi'):
    # Wartet bis zu STORE_UI_WAIT Sekunden (Standard 15) auf den Text, ein ausgelasteter Emulator ist langsam
    idx = int(sys.argv[3]) if len(sys.argv) > 3 else 0
    deadline = time.time() + float(os.environ.get('STORE_UI_WAIT', '15'))
    while True:
        hits = find(sys.argv[2], exact=cmd == 'tapx') if cmd != 'tapi' else [h for h in nodes(dump()) if fold(h[0]) == fold(sys.argv[2])]
        if hits and len(hits) > idx or time.time() > deadline:
            break
        time.sleep(1)
    if not hits or len(hits) <= idx:
        sys.exit(f'not found: {sys.argv[2]}')
    x, y = hits[idx][1]
    adb('shell', 'input', 'tap', str(x), str(y))
    time.sleep(float(sys.argv[4]) if len(sys.argv) > 4 else 1.2)
elif cmd == 'has':
    sys.exit(0 if find(sys.argv[2]) else 1)
elif cmd == 'shot':
    open(sys.argv[2], 'wb').write(adb('exec-out', 'screencap', '-p', out=True))
elif cmd == 'link':
    adb('shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', 'daylight://' + sys.argv[2], PKG)
    time.sleep(float(sys.argv[3]) if len(sys.argv) > 3 else 2)
elif cmd == 'swipe':
    adb('shell', 'input', 'swipe', *sys.argv[2:6], sys.argv[6] if len(sys.argv) > 6 else '400')
    time.sleep(1)
elif cmd == 'scrollto':
    # scrollto <text> <zielY> [exact]: wischt, bis der Text bei zielY steht
    target = int(sys.argv[3]); exact = len(sys.argv) > 4
    for _ in range(12):
        hits = find(sys.argv[2], exact=exact)
        hits = [h for h in hits if 560 < h[1][1] < 2150] or hits
        if hits and 560 < hits[0][1][1] < 2150:
            y = hits[0][1][1]
            if abs(y - target) < 12: break
            d = max(-1300, min(1300, y - target))
            start = 1500 if d > 0 else 700
            subprocess.run(['adb', 'shell', 'input', 'swipe', '540', str(start), '540', str(start - d), '900'])
            time.sleep(1.2)
        else:
            subprocess.run(['adb', 'shell', 'input', 'swipe', '540', '1900', '540', '900', '600'])
            time.sleep(1)
elif cmd == 'tapat':
    # tapat <text> <x>: auf der Höhe des Textes bei x tippen, etwa ein Symbol rechts neben einem Kartentitel
    deadline = time.time() + float(os.environ.get('STORE_UI_WAIT', '15'))
    while not (hits := [h for h in find(sys.argv[2], exact=True) if 150 < h[1][1] < 2300]) and time.time() < deadline:
        time.sleep(1)
    if not hits:
        sys.exit(f'not found: {sys.argv[2]}')
    adb('shell', 'input', 'tap', sys.argv[3], str(hits[0][1][1]))
    time.sleep(3)
