"""Run window.bench.color on every case in a color dataset (make_color_dataset.py) and save raw results.
usage: run_color.py CASES_DIR OUT.json [--base http://127.0.0.1:5188]. Scoring: scripts/color/score-palette.mjs"""
import json, sys, argparse, pathlib
from playwright.sync_api import sync_playwright
ap = argparse.ArgumentParser(); ap.add_argument('cases'); ap.add_argument('out'); ap.add_argument('--base', default='http://127.0.0.1:5188')
a = ap.parse_args(); cases = pathlib.Path(a.cases); meta = json.load(open(cases/'colors.json'))
with sync_playwright() as p:
    browser = p.chromium.launch(); page = browser.new_page()
    page.route('**/bench-cases/**', lambda r: r.fulfill(path=str(cases / r.request.url.split('/bench-cases/')[1])))
    page.goto(a.base + '/scripts/vision-bench/index.html'); page.wait_for_function('document.title==="ready"', timeout=60000)
    rows = []
    for i, m in enumerate(meta):
        r = page.evaluate('id=>window.bench.color(id)', m['id']); r['truth'] = m; rows.append(r)
        print(f"{i+1:02d} {m['id'][:44]:44s} old={r['old']['gt']} pal={[c['hex'] for c in r['palette']['gt']['colors']]}", flush=True)
    browser.close()
json.dump(rows, open(a.out, 'w'), ensure_ascii=False, indent=1)
