"""Renders the synthetic sheets and checks them against their golden models.

Run from the repo root:  python3 -I scripts/synth/build.py [--preview DIR] [model ...]

For each model, writes to fixtures/synthetic/ (git-ignored, regenerable):
  <model>-clean.pdf   vector, text layer, at the view's stated scale
  <model>-nts.pdf     vector, text layer, NOT TO SCALE: sizes off on purpose, labels true
  <model>-rot3.pdf    vector, text layer, the whole sheet turned 3 degrees
  <model>-scan.png    raster from the clean sheet with paper tone, blur, noise and dust; no text layer
Then reads each PDF back with pdftotext -layout: every dimension label must be there as often as the model
uses it. The clean sheet must pass; the other PDFs are reported. Exit 1 if a clean sheet misses a label.
"""
import json, os, re, subprocess, sys, tempfile

sys.dont_write_bytecode = True  # keep scripts/synth free of __pycache__
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image, ImageFilter
from sheet import render, written_by_dims
from layouts import LAYOUTS

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
OUT = os.path.join(ROOT, 'fixtures', 'synthetic')
MODELS = {  # name: golden model, relative to the repo root (sheet numbers follow this order)
    'test2-gutter-section': 'tests/fixtures/test2-gutter-section.json',
    'st24-pedestal': 'tests/fixtures/generalization/st24-pedestal.json',
    'st32-transverse': 'tests/fixtures/generalization/st32-transverse.json',
    'roadway-typical': 'tests/fixtures/synthetic/roadway-typical.json',
}
VARIATIONS = ['clean', 'nts', 'rot3']
SCAN_DPI = 150

def check_layout(name, model, layout):
    """Every callout is written somewhere on the sheet, and the layout writes nothing the model lacks."""
    problems = []
    for v in model['views']:
        lay = layout.get(v['id'], {})
        texts = {c['text'] for c in v.get('callouts', [])}
        hinted = {h['text'] for h in lay.get('callouts', [])}
        dimtexts = {t for ts in lay.get('dimtext', {}).values() for t in ts}
        for c in v.get('callouts', []):
            if not (written_by_dims(c, v.get('dimensions', [])) or c['text'] in hinted or c['text'] in dimtexts):
                problems.append(f'{name}/{v["id"]}: callout not placed: {c["text"]}')
        for t in hinted - texts:
            problems.append(f'{name}/{v["id"]}: layout writes text that is not a callout: {t}')
        for did, ts in lay.get('dimtext', {}).items():
            d = next(d for d in v['dimensions'] if d['id'] == did)
            for t, label in zip(ts, d['labels']):
                if not t.startswith(label) or t not in texts:
                    problems.append(f'{name}/{v["id"]}: dimtext {t!r} must start with {label!r} and be a callout')
    return problems

def expected_labels(model):
    want = {}
    for v in model['views']:
        for d in v.get('dimensions', []):
            for t in d['labels'] + ([d['overall']['label']] if d.get('overall') else []):
                want[t] = want.get(t, 0) + 1
    return want

def count(label, text):
    return len(re.findall(r"(?<![\w.'\"-])" + re.escape(label) + r'(?!\w)', text))

def pdf_text(pdf, mode='-layout'):
    return subprocess.run(['pdftotext', mode, pdf, '-'], check=True, capture_output=True, text=True).stdout

def verify(pdf, model):
    """Labels short in pdftotext -layout. A label -layout splits but -raw reads whole (rotated text) is
    reported as split, not missing."""
    text, raw = pdf_text(pdf), pdf_text(pdf, '-raw')
    missing = []
    for label, n in expected_labels(model).items():
        got = count(label, text)
        if got < n:
            whole = count(label, raw) >= n
            missing.append(f'{label} ({got}/{n}{", whole in -raw" if whole else ""})')
    words = {w for v in model['views'] for c in v.get('callouts', []) for w in c['text'].split()}
    flat = ' '.join(text.split())
    missing_words = sorted(w for w in words if w not in flat)
    return missing, missing_words

def scan(pdf, png, seed):
    with tempfile.TemporaryDirectory() as tmp:
        base = os.path.join(tmp, 'page')
        subprocess.run(['pdftoppm', '-r', str(SCAN_DPI), '-gray', '-png', '-singlefile', pdf, base], check=True)
        img = Image.open(base + '.png').convert('L')
    img = img.filter(ImageFilter.GaussianBlur(1.1))
    a = np.asarray(img, dtype=np.float32) / 255.0
    rng = np.random.default_rng(seed)
    h, w = a.shape
    a = 0.14 + 0.80 * a                                              # paper tone, toner never quite black
    yy, xx = np.mgrid[0:h, 0:w]
    a *= 1.0 - 0.07 * (xx / w) - 0.04 * ((yy - h / 2) / h) ** 2      # uneven lamp
    a += rng.normal(0, 0.055, a.shape)                              # sensor noise
    dust = rng.random(a.shape) < 0.0012
    a[dust] *= rng.uniform(0.2, 0.6, dust.sum())
    Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8), 'L').save(png, optimize=True)

def main(argv):
    preview = None
    if '--preview' in argv:
        i = argv.index('--preview'); preview = argv[i + 1]; argv = argv[:i] + argv[i + 2:]
    names = argv or list(MODELS)
    os.makedirs(OUT, exist_ok=True)
    failed, rows = False, []
    for no, name in enumerate(MODELS, 1):
        if name not in names:
            continue
        with open(os.path.join(ROOT, MODELS[name]), encoding='utf-8') as f:
            model = json.load(f)
        layout = LAYOUTS[name]
        probs = check_layout(name, model, layout)
        if probs:
            print('\n'.join(probs)); failed = True; continue
        for var in VARIATIONS:
            pdf = os.path.join(OUT, f'{name}-{var}.pdf')
            size = render(model, layout, pdf, var, no, os.path.basename(MODELS[name]))
            missing, words = verify(pdf, model)
            n = sum(expected_labels(model).values())
            rows.append((name, var, size, 'all ' + str(n) if not missing else 'MISSING ' + ', '.join(missing), ', '.join(words) or '-'))
            if var == 'clean' and missing:
                failed = True
            if preview:
                os.makedirs(preview, exist_ok=True)
                subprocess.run(['pdftoppm', '-r', '60', '-png', '-singlefile', pdf, os.path.join(preview, f'{name}-{var}')], check=True)
        png = os.path.join(OUT, f'{name}-scan.png')
        scan(os.path.join(OUT, f'{name}-clean.pdf'), png, seed=no)
        rows.append((name, 'scan', size, 'raster, no text layer', '-'))
    print(f'{"model":22} {"variation":9} {"sheet":5} {"dimension labels in text layer":34} callout words missing')
    for r in rows:
        print(f'{r[0]:22} {r[1]:9} {r[2]:5} {r[3]:34} {r[4]}')
    print(f'\nwrote {OUT}')
    return 1 if failed else 0

if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
