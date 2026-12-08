// MY · "내 기록으로 추천 순서 다듬기": what the on-device ranking model learned, measured on the person's later
// records, and the switch that lets it re-order the home recommendation. No research dashboard: one sentence
// of evidence, one switch, one undo.
import {useEffect,useState} from 'react';
import {useStudio} from '../studio';
import {Switch} from './controls';
import {learningEnabled} from '../learning/recorder';
import {refreshRanker,rollbackRanker,setApplying,type RankerStatus} from '../learning/apply';
import {MIN} from '../learning/personalRanker';
const pct=(x:number)=>Number.isFinite(x)?Math.round(x*100)+'%':'–';
export default function PersonalRanking(){
  const {mode,notify}=useStudio();
  const [st,setSt]=useState<RankerStatus|null>(null),[busy,setBusy]=useState(false);
  useEffect(()=>{let live=true;void refreshRanker(mode).then(s=>{if(live)setSt(s);}).catch(()=>{if(live)setSt(null);});return()=>{live=false;};},[mode]);
  if(!learningEnabled(mode))return <p className="ranker-note">취향 학습 기록이 꺼져 있어 추천 순서를 학습하지 않아요.</p>;
  if(!st)return <p className="ranker-note" aria-busy="true">기록을 확인하고 있어요…</p>;
  const e=st.evaluation,ready=!!st.latest&&st.latest.data==='real';
  return <div className="ranker" data-state={st.on&&st.applied?'on':ready?'ready':'learning'}>
    <div className="ranker-head">
      <div><strong>내 선택으로 추천 순서 다듬기</strong>
        <small>{ready?`나중 기록 ${e?.testSessions??0}회로 확인했어요`:e?.reason??`코디를 ${MIN.trainChoices+MIN.testChoices}회쯤 고르면 비교할 수 있어요`}</small></div>
      {ready&&<Switch label="추천 순서에 반영" checked={st.on&&!!st.applied} change={async on=>{setBusy(true);await setApplying(mode,on);setSt(await refreshRanker(mode));setBusy(false);notify(on?'홈 추천 순서에 반영했어요.':'원래 추천 순서로 돌아갔어요.');}}/>}
    </div>
    {e&&Number.isFinite(e.model.pairwiseAcc)&&<div className="ranker-compare" aria-label={`내가 고른 코디를 맞힌 비율: 기존 ${pct(e.rule.pairwiseAcc)}, 학습 ${pct(e.model.pairwiseAcc)}`}>
      <div><span>기존 추천</span><i style={{['--v' as string]:e.rule.pairwiseAcc}}/><b>{pct(e.rule.pairwiseAcc)}</b></div>
      <div data-model=""><span>내 기록 학습</span><i style={{['--v' as string]:e.model.pairwiseAcc}}/><b>{pct(e.model.pairwiseAcc)}</b></div>
      <small>함께 보인 코디 중 실제로 고른 코디를 더 높게 둔 비율</small>
    </div>}
    {st.applied&&<button type="button" className="my-inline-action" disabled={busy} onClick={async()=>{setBusy(true);await rollbackRanker(mode);setSt(await refreshRanker(mode));setBusy(false);notify('이전 순서로 되돌렸어요.');}}>마지막 학습 되돌리기</button>}
  </div>;
}
