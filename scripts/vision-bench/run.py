"""Drive scripts/vision-bench in headless Chromium against a folder of <id>.jpg + <id>.gt.png.
usage: run.py CASES_DIR OUT.json [--base http://127.0.0.1:5188] [--throttle 4] [--sequence]
Reports per-case quality, timing, renderer memory peak, and errors. Photos never leave this machine."""
import json, sys, time, threading, argparse, pathlib, statistics
import psutil
from playwright.sync_api import sync_playwright
ap = argparse.ArgumentParser(); ap.add_argument('cases'); ap.add_argument('out')
ap.add_argument('--base', default='http://127.0.0.1:5188'); ap.add_argument('--throttle', type=float, default=1)
ap.add_argument('--worker', default='')
ap.add_argument('--limit', type=int, default=0); ap.add_argument('--args', default='')
a = ap.parse_args(); cases = pathlib.Path(a.cases)
ids = [m['id'] for m in json.load(open(cases/'cases.json'))] if (cases/'cases.json').exists() else sorted(p.stem for p in cases.glob('*.jpg'))
if a.limit: ids = ids[:a.limit]
peak = {'rss': 0}; stop = False
def sample(pid):
    while not stop:
        try:
            procs = [p for p in psutil.Process(pid).children(recursive=True)]
            peak['rss'] = max(peak['rss'], sum(p.memory_info().rss for p in procs if 'renderer' in ' '.join(p.cmdline())))
        except Exception: pass
        time.sleep(.05)
with sync_playwright() as p:
    browser = p.chromium.launch(args=[x for x in a.args.split(',') if x])
    page = browser.new_page()
    def serve(route):
        f = cases / route.request.url.split('/bench-cases/')[1]
        route.fulfill(path=str(f)) if f.exists() else route.fulfill(status=404)
    page.route('**/bench-cases/**', serve)
    if a.worker: page.route('**/cutout-worker.js', lambda r: r.fulfill(path=a.worker, content_type='text/javascript'))
    errors = []; page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(a.base + '/scripts/vision-bench/index.html'); page.wait_for_function('document.title==="ready"', timeout=60000)
    if a.throttle > 1:
        page.context.new_cdp_session(page).send('Emulation.setCPUThrottlingRate', {'rate': a.throttle})
    pid = psutil.Process().children(recursive=True)
    root = next(x for x in pid if 'chrom' in x.name().lower())
    t = threading.Thread(target=sample, args=(root.pid,), daemon=True); t.start()
    rows = []
    for i, cid in enumerate(ids):
        r = page.evaluate('id=>window.bench.run(id)', cid); rows.append(r)
        h, g = r['heuristic'], r['guided']
        print(f"{i+1:02d} {cid:28s} heur={h and h['iou']} guided={g and g['iou']} agree={r['agreement']} model={r['modelMs']}ms {r['modelError']}", flush=True)
    e2e = [page.evaluate('id=>window.bench.e2e(id)', cid) for cid in ids]
    info = page.evaluate('window.bench.info()')
    # Reload after release: Cache Storage should serve the runtime and model, also offline.
    page.evaluate('window.bench.release()'); t0 = time.time(); page.evaluate('id=>window.bench.run(id)', ids[0]); reload_ms = round((time.time()-t0)*1000)
    reload_info = page.evaluate('window.bench.info()')
    page.context.set_offline(True); page.evaluate('window.bench.release()')
    offline = page.evaluate('id=>window.bench.run(id)', ids[0]); page.context.set_offline(False)
    stop = True; browser.close()
def pick(r, policy, th=0):
    h, g = r['heuristic'], r['guided']
    if policy == 'current': return h or g
    if policy == 'guided': return g or h
    if policy == 'crosscheck': return (h if h and (r['agreement'] or 0) >= th else None) or g or h
def stats(policy, th=0):
    got = [pick(r, policy, th) for r in rows]; ok = [x for x in got if x]
    ious = [x['iou'] if x else 0 for x in got]
    return dict(policy=policy + (f'@{th}' if th else ''), errors=len(got)-len(ok), meanIou=round(statistics.mean(ious), 4),
      under90=sum(i < .9 for i in ious), worst=round(min(ious), 3), medianDeltaE=statistics.median(x['deltaE'] for x in ok), colorOver10=sum(x['deltaE'] > 10 for x in ok))
model = [r['modelMs'] for r in rows]
policies = [stats('current'), stats('guided')] + [stats('crosscheck', t) for t in (.7, .8, .85, .9)]
summary = dict(e2e=dict(errors=sum(1 for r in e2e if r['error']), needsReview=sum(1 for r in e2e if r['needsReview']), medianMs=statistics.median(r['ms'] for r in e2e), maxMs=max(r['ms'] for r in e2e)),
  cases=len(rows), policies=policies, modelErrors=sum(1 for r in rows if r['modelError']),
  meanGuideIou=round(statistics.mean(r['guideIou'] for r in rows if r['guideIou'] is not None), 4),
  firstModelMs=model[0], medianLaterModelMs=statistics.median(model[1:]), p90LaterModelMs=sorted(model[1:])[int(.9*len(model[1:]))],
  medianRefineMs=statistics.median(r['refineMs'] for r in rows), info=info, reloadAfterReleaseMs=reload_ms, reloadInfo=reload_info,
  offlineAfterRelease=bool(offline['guided'] or offline['heuristic']) and not offline['modelError'],
  peakRendererMB=round(peak['rss'] / 2**20), pageErrors=errors[:5], throttle=a.throttle)
json.dump(dict(summary=summary, rows=rows, e2e=e2e), open(a.out, 'w'), ensure_ascii=False, indent=1)
print(json.dumps(summary, ensure_ascii=False))
