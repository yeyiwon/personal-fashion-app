"""Train inference/kindModel.json from features of real garment photos.

usage: python3 scripts/train-kind-model.py <dir>   (train.jsonl, val.jsonl, test.jsonl from extract-kind-features.mjs)
Limits are chosen on out-of-fold predictions of train+val. The test split is only reported.
"""
import base64, json, sys
import numpy as np

KIND = {'dress': 3, 'hat': 5, 'longsleeve': 0, 'outwear': 2, 'pants': 1, 'shirt': 0, 'shoes': 4, 'shorts': 1, 'skirt': 1, 't-shirt': 0}
NAMES = ['상의', '하의', '아우터', '원피스', '신발', '기타']
K, H, EPOCHS, DECAY = 6, 32, 30, 4e-3

def features(p, ratio):  # must match kindFeatures in inference/kindModel.ts
    a = p[..., 3]; g = p[..., :3].mean(-1) * a; area = max(a.sum(), 1); m = g.sum() / area; g = g - m * a
    gy, gx = np.gradient(g); mag = np.hypot(gx, gy); ang = np.arctan2(gy, gx); ang = np.where(ang < 0, ang + np.pi, ang)
    bins = np.floor(ang / np.pi * 6).astype(int) % 6
    hog = np.stack([(mag * (bins == b)).reshape(8, 6, 8, 6).sum((1, 3)) for b in range(6)], -1)
    sat = ((p[..., :3].max(-1) - p[..., :3].min(-1)) * a).sum() / area
    centre = np.abs(gx[:, 20:28]).reshape(8, 6, 8).mean((1, 2))
    return np.r_[a.reshape(12, 4, 12, 4).mean((1, 3)).ravel(), 2 * np.sqrt(hog / (hog.sum() + 1e-6)).ravel(), centre * 8,
                 2 * np.log(ratio), 4 * np.abs(a - a[:, ::-1]).mean(), m, sat]

def load(name):
    X, F, Y = [], [], []
    for line in open(f'{sys.argv[1]}/{name}.jsonl'):
        r = json.loads(line)
        if not r['ok'] or r.get('fallback'): continue
        p = np.frombuffer(base64.b64decode(r['px']), np.uint8).reshape(48, 48, 4) / 255
        x = features(p, r['ratio'])
        if r.get('kf'): assert np.abs(x - r['kf']).mean() < .01, 'features differ from kindModel.ts'  # px is 8-bit, so an edge can change bins
        X.append(x); F.append(features(p[:, ::-1], r['ratio'])); Y.append(KIND[r['cl']])
    return np.array(X), np.array(F), np.array(Y)

def predict(X, W):
    o = np.maximum(X @ W[0] + W[1], 0) @ W[2] + W[3]; e = np.exp(o - o.max(1, keepdims=True)); return e / e.sum(1, keepdims=True)

def train(X, F, Y, seed):
    A, B, rng = np.r_[X, F], np.r_[Y, Y], np.random.default_rng(seed)
    W = [rng.normal(0, .05, (A.shape[1], H)), np.zeros(H), rng.normal(0, .05, (H, K)), np.zeros(K)]
    cw = (len(B) / K / np.bincount(B, minlength=K)) ** .5; ms = [0 * w for w in W]; vs = [0 * w for w in W]; t = 0; T = EPOCHS * (len(B) // 64)
    for _ in range(EPOCHS):
        for i in np.array_split(rng.permutation(len(B)), len(B) // 64):
            x = A[i] + rng.normal(0, .3, (len(i), A.shape[1])); y = B[i]; d = (rng.random((len(i), H)) > .3) / .7
            h = np.maximum(x @ W[0] + W[1], 0) * d; o = h @ W[2] + W[3]; p = np.exp(o - o.max(1, keepdims=True)); p /= p.sum(1, keepdims=True)
            q = np.full_like(p, .05 / K); q[range(len(i)), y] += .95; p = (p - q) * cw[y][:, None] / len(i)
            gh = (p @ W[2].T) * (h > 0) / .7; G = [x.T @ gh + DECAY * W[0], gh.sum(0), h.T @ p + DECAY * W[2], p.sum(0)]; t += 1; lr = 1e-3 * (1 - t / T) + 1e-5
            for j in range(4):
                ms[j] = .9 * ms[j] + .1 * G[j]; vs[j] = .999 * vs[j] + .001 * G[j] ** 2
                W[j] = W[j] - lr * (ms[j] / (1 - .9 ** t)) / (np.sqrt(vs[j] / (1 - .999 ** t)) + 1e-8)
    return W

def suggest(p, limits, doubt, pair):  # must match suggestKinds
    b = int(p.argmax())
    if b in (0, 2) and p[2] > doubt and not (b == 2 and p[2] >= limits[2]): return [b, 2 - b] if p[0] + p[2] >= pair else []
    return [b] if p[b] >= limits[b] else []

def report(name, P, Y, *rule):
    S = [suggest(p, *rule) for p in P]; shown = [i for i, s in enumerate(S) if s]
    print(f'{name}: n={len(Y)} argmax={np.mean(P.argmax(1) == Y):.3f} offered={len(shown) / len(Y):.3f} contains-truth={np.mean([Y[i] in S[i] for i in shown]):.3f} two-kinds={sum(len(s) == 2 for s in S)}')
    for c in range(K):
        q = [i for i in shown if Y[i] == c]; print(f'  {NAMES[c]} offered {len(q)}/{(Y == c).sum()} right {sum(c in S[i] for i in q)}')

def quantise(w):
    s = np.abs(w).max() / 127; return {'scale': float(s), 'data': base64.b64encode((np.round(w / s) + 128).astype(np.uint8).tobytes()).decode()}

X, F, Y = (np.r_[a, b] for a, b in zip(load('train'), load('val'))); Xe, _, Ye = load('test')
both = np.r_[X, F]; mean, spread = both.mean(0).round(4), (both.std(0) + .05).round(4)
X, F, Xe = ((v - mean) / spread for v in (X, F, Xe))
fold = np.random.default_rng(1).integers(0, 5, len(Y)); P = np.zeros((len(Y), K))
for k in range(5): P[fold == k] = predict(X[fold == k], train(X[fold != k], F[fold != k], Y[fold != k], k))
limits = np.full(K, 1.1)
for c in range(K):
    for th in np.arange(.4, .99, .01):
        q = P[:, c] >= max(th, .4); q &= P.argmax(1) == c
        if q.sum() > 15 and (Y[q] == c).mean() >= .95: limits[c] = round(float(th), 2); break
rule = (limits, .06, .8)
W = train(X, F, Y, 0); W = [np.round(w, 5) for w in W]; w1, w2 = quantise(W[0]), quantise(W[2])
Q = [np.frombuffer(base64.b64decode(q['data']), np.uint8).reshape(s).astype(float) - 128 for q, s in ((w1, W[0].shape), (w2, W[2].shape))]
W[0], W[2] = Q[0] * w1['scale'], Q[1] * w2['scale']
report('out-of-fold', P, Y, *rule); report('test', predict(Xe, W), Ye, *rule); print('limits', limits)
json.dump({'mean': mean.tolist(), 'spread': spread.tolist(), 'bias1': W[1].tolist(), 'bias2': W[3].tolist(), 'w1': w1, 'w2': w2,
           'limits': limits.tolist(), 'outerDoubt': .06, 'pairLimit': .8}, open('inference/kindModel.json', 'w'))
