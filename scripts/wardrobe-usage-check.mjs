import assert from 'node:assert/strict'
import {wardrobeUsage} from '../agent/wardrobeUsage.ts'
const g=(id,category,extra={})=>({id,name:id,category,color:'#272727',...extra})
const pool=[g('A','상의'),g('B','상의'),g('C','하의'),g('D','하의'),g('E','신발'),
  g('X','상의',{ownership:'candidate'}),g('Y','상의',{washing:true})]
const rows=['2026-11-15','2026-11-16','2026-11-16','2026-12-15','2026-12-16'].map(date=>({date,garmentIds:['A','C']}))
const q='잘 안 입는 옷으로 코디해줘'
const ask=(text=q,wear=rows,opts={},enabled=true,items=pool,current=['A','C'])=>wardrobeUsage(text,items,wear,'2026-12-15',current,{occasion:'일상',weather:'추움'},{useWeather:true,...opts},enabled)
const stats=ask('내 옷장 활용도 알려줘')
assert.match(stats.answer,/6개 중 2개.*33%/)
assert.deepEqual(stats.ids,['B','D','E','Y'])
assert.deepEqual(ask('덜 입은 옷 보여줘').ids,['B','D','Y'])
const pick=ask()
assert.equal(pick.kind,'outfit')
assert.match(pick.answer,/2일/)
assert.ok(pick.ids.includes('B')&&!pick.ids.includes('X')&&!pick.ids.includes('Y'))
assert.ok(ask(q,rows,{locked:['C']}).ids.includes('C'))
assert.equal(ask(q,rows,{locked:['Y']}).ids,undefined)
assert.equal(ask(q,[],{}).ids,undefined)
assert.equal(ask(q,rows,{},false).ids,undefined)
assert.equal(ask('잘 안 입는 옷 삭제해줘'),undefined)
assert.equal(ask('잘 안 입는 옷은 빼줘'),undefined)
const limited=pool.filter(g=>['A','B','C','E'].includes(g.id))
assert.equal(ask(q,[...rows,{date:'2026-09-01',garmentIds:['B','C']}],{},true,limited).ids,undefined)
assert.equal(ask(q,rows,{},true,limited.map(g=>g.id==='B'?{...g,season:'여름'}:g)).ids,undefined)
console.log('wardrobe usage: counts, dates, no history, opt-out, pins, availability, seasonal filtering and novelty OK')

const why=(extra={},opts={},current=[],enabled=false)=>ask('네이비 니트는 왜 추천 안 해?',[],opts,enabled,
  [...pool,g('K','상의',{name:'네이비 니트',...extra})],current)
for(const [state,reason] of [[{washing:true},'세탁 중'],[{packedFor:['t']},'여행 가방'],[{condition:'수선 필요'},'수선 필요'],[{condition:'보관 중'},'보관 중'],[{season:'여름'},'여름']]){
  assert.ok(why(state).answer.includes(reason),why(state).answer)
}
assert.match(why({season:'여름'},{useWeather:false}).answer,/추천 후보/)
assert.match(why({},{locked:['A']}).answer,/고정/)
assert.match(why({},{},['K']).answer,/이미/)
assert.match(why({},{memory:{explicit:[{terms:['니트'],avoid:true}]}},[],true).answer,/피하고/)
assert.match(ask('상의 왜 빠졌어?').answer,/3개/)
assert.match(ask('X 왜 추천 안 해?').answer,/찾지 못/)
assert.equal(ask('네이비 니트 추천해줘'),undefined)
console.log('Recommendation explanation checks passed')
