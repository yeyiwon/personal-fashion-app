"""Builds ml02_walkthrough.ipynb (run: python3 make_notebook.py && jupyter nbconvert --execute --inplace ml02_walkthrough.ipynb)."""
import nbformat as nbf
C = []
md = lambda s: C.append(nbf.v4.new_markdown_cell(s)); code = lambda s: C.append(nbf.v4.new_code_cell(s))
md("""# ML 02 · 실제 데이터 파이프라인과 지속 선호 학습

이 노트북은 BELLO 앱이 기기 안에 기록한 **추천 노출·선택 기록**을 읽어 학습·평가하는 전체 흐름을 직접 실행합니다.

- 실제 기록 파일이 있으면 `REAL = 'bello-학습기록.json'` 경로를 넣으세요 (설정 › 데이터 관리 › 학습 기록 내보내기). 파일은 이 폴더의 `data/`에 두면 Git에 올라가지 않습니다.
- 없으면 **시뮬레이션 사용자**를 씁니다. 시뮬레이션 결과는 실제 취향을 학습했다는 증거가 아닙니다. 파이프라인이 맞게 작동하는지, 어떤 방법이 어떤 조건에서 유리한지를 보는 실험입니다.""")
code("""import json, subprocess, numpy as np, matplotlib.pyplot as plt
import dataset as D, features as F, metrics as Me, models as M, simulate as S
import logging; from matplotlib import font_manager as fm; logging.getLogger('matplotlib.font_manager').setLevel(logging.ERROR)
have = {f.name for f in fm.fontManager.ttflist}   # first installed Korean-capable font (Mac / Linux)
plt.rcParams['font.family'] = next((f for f in ['Apple SD Gothic Neo', 'AppleGothic', 'Noto Sans CJK KR', 'Noto Sans CJK JP', 'NanumGothic'] if f in have), 'DejaVu Sans'); plt.rcParams['axes.unicode_minus'] = False
REAL = None   # e.g. 'data/bello-학습기록.json'
pool = S.policy_pool(); S.FEATURES = names = pool['featureNames']
ids = sorted({g for s in pool['sessions'] for g in s['garments']})
data = json.load(open(REAL)) if REAL else S.simulate(S.User(7, ids, latent_share=.5), pool, 200, uid='nb')
sessions, report = D.load(data); print('출처:', 'real' if REAL else 'SIMULATED'); print(report); D.describe(sessions)""")
md("""## 1. 데이터 분포

세션 하나 = BELLO가 후보 코디를 보여준 한 번. 사람이 **본** 후보(exposed)와 **고른** 후보(selected·saved·worn)만 학습 신호가 됩니다. 아무것도 안 고르고 지나간 세션은 '싫다'가 아니라 '정보 없음'으로 둡니다.""")
code("""fig, ax = plt.subplots(1, 3, figsize=(13, 3.2))
ax[0].hist([len(s.exposed) for s in sessions], bins=range(0, 6), rwidth=.8); ax[0].set_title('세션당 본 후보 수')
kinds = ['선택', '거절', '무응답']; vals = [sum(bool(s.chosen()) for s in sessions), sum(bool(s.rejected) for s in sessions), sum(not s.chosen() and not s.rejected for s in sessions)]
ax[1].bar(kinds, vals); ax[1].set_title('세션 결과')
occ = D.describe(sessions)['occasions']; ax[2].bar(list(occ), list(occ.values())); ax[2].set_title('상황별 세션'); plt.tight_layout()""")
md("""## 2. 특징 계약 f1 (37개)과 TS↔Python 일치

앱(`learning/features.ts`)이 저장한 특징과 Python(`features.py`)이 같은 스냅숏에서 다시 계산한 값이 같아야 학습한 모델을 앱에서 그대로 쓸 수 있습니다.""")
code("""worst = max(abs(a - b) for s in data['sessions'] for c in s['candidates'] for a, b in zip(c['features'], F.recompute(s)[c['candidateId']]))
print(f'후보 {sum(len(s["candidates"]) for s in data["sessions"])}개, 최대 |TS − Python| = {worst:.1e}')
X = np.vstack([s.features for s in sessions])
fig, ax = plt.subplots(figsize=(13, 3)); ax.boxplot(X, showfliers=False); ax.set_xticks(range(1, len(names) + 1), names, rotation=90, fontsize=7); ax.set_title('특징 분포 (정규화 전)'); plt.tight_layout()""")
md("""## 3. 시간 분할과 누수 점검

학습은 과거, 평가는 그 이후 세션. 같은 세션이 양쪽에 들어가지 않는지 확인합니다.""")
code("""train, test = D.time_split(sessions, .3); k = int(len(train) * .15); fit_, val = train[:-k], train[-k:]
assert not ({s.id for s in train} & {s.id for s in test}); assert max(s.at for s in train) <= min(s.at for s in test)
print(len(fit_), 'train /', len(val), 'val /', len(test), 'test sessions — 겹침 없음, 시간 순서 유지')
st = M.Standardizer(np.vstack([s.features for s in fit_]))
Xi, Xj, W = D.pairs(fit_); Vi, Vj, VW = D.pairs(val); Xp, yp = D.pointwise(fit_); Vp, vy = D.pointwise(val)
print('학습 비교쌍', len(Xi), '/ 검증 비교쌍', len(Vi))""")
md("""## 4. 선형 모델 vs 신경망, 손실 함수 비교

- **Pairwise logistic**: 고른 코디 점수 > 본 다른 코디 점수가 되도록. ℓ = log(1 + e^{−(s_i − s_j)})
- **BCE (pointwise)**: 본 코디 하나하나가 골라졌는지 0/1로 맞히기. ℓ = −[y log σ(z) + (1−y) log(1−σ(z))]
- 둘 다 L2(λ/2‖W‖²), Adam, 미니배치, 코사인 학습률, 검증 손실 기반 조기 종료.""")
code("""runs = {}
m = M.linear(len(names)); runs['선형 pairwise'] = (m, M.fit(m, M.pair_loss_grads, (st(Xi), st(Xj), W), (st(Vi), st(Vj), VW), lam=1e-2))
m = M.linear(len(names)); runs['선형 BCE'] = (m, M.fit(m, M.bce_loss_grads, (st(Xp), yp), (st(Vp), vy), lam=1e-2))
m = M.mlp(len(names), (16, 8)); runs['MLP pairwise λ=0.03'] = (m, M.fit(m, M.pair_loss_grads, (st(Xi), st(Xj), W), (st(Vi), st(Vj), VW), lam=3e-2))
m = M.mlp(len(names), (64, 32)); runs['큰 MLP λ=0 (과적합 확인)'] = (m, M.fit(m, M.pair_loss_grads, (st(Xi), st(Xj), W), (st(Vi), st(Vj), VW), lam=0, patience=10**9))
fig, ax = plt.subplots(1, len(runs), figsize=(15, 3))
for a, (k, (_, h)) in zip(ax, runs.items()):
    e, tr, va = zip(*h); a.plot(e, tr, label='train'); a.plot(e, va, label='val'); a.set_title(k, fontsize=9); a.legend(fontsize=7)
plt.tight_layout()""")
md("""## 5. 순위 평가

행동 지표(실데이터에서도 계산 가능): 고른 것 > 본 다른 것 비율, 본 후보 중 1위 적중. 오라클 지표(시뮬레이션만): 숨은 효용 기준 NDCG@3·@5.""")
code("""fi = {n: i for i, n in enumerate(names)}
fns = {'A 규칙 엔진': lambda s: s.features[:, fi['rule_score']], **{k: (lambda m: lambda s: m.score(st(s.features)))(m) for k, (m, _) in runs.items()}}
G = M.BayesPairwise(len(names), fi['rule_score'], 1.0, .5).fit(st(Xi) - st(Xj), W); fns['G 베이즈(규칙 사전)'] = lambda s: G.score(st(s.features))
for k, fn in fns.items():
    row = Me.behavioural(fn, test)
    if not REAL: row.update(Me.oracle(fn, test))
    print(f'{k:24s}', {a: round(b, 3) for a, b in row.items()})
p = 1 / (1 + np.exp(-runs['선형 BCE'][0].score(st(D.pointwise(test)[0])))); print('BCE 보정:', Me.calibration(p, D.pointwise(test)[1]))""")
md("""## 6. 내보내기와 앱(TypeScript) 추론 비교

`experiment.py`가 만든 모델 항목(`results/model_entry_synthetic.json`)을 앱의 `learning/scorer.ts`로 다시 계산하고, 앱 레지스트리가 **Shadow로만** 받는지, 합성 모델 승인을 거절하는지 확인합니다.""")
code("""print(subprocess.run(['node', 'research/ml02-learning-pipeline/parity.mjs'], cwd='../..', capture_output=True, text=True).stdout)""")
md("""## 7. 해석 주의

- 위 숫자는 데이터 출처 표시를 반드시 같이 봅니다. `SIMULATED`면 사용자 취향을 배운 결과가 아닙니다.
- 실제 기록이 수십 세션 미만이면 모델을 바꾸지 않고 규칙 엔진 + 베이즈 사전(G)으로 둡니다. 근거는 `README.md`의 실험 표.""")
nb = nbf.v4.new_notebook(); nb.cells = C; nb.metadata["kernelspec"] = {"name": "python3", "display_name": "Python 3", "language": "python"}
nbf.write(nb, "ml02_walkthrough.ipynb")
