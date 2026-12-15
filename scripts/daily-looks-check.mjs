import assert from 'node:assert/strict'
import {dailyLooks} from '../dailyLooks.ts'
const today='2026-12-14'
const g=(id,category='상의',extra={})=>({id,name:id,category,color:'#567281',condition:'착용 중',...extra})
const a=g('셔츠'),b=g('니트'),c=g('반팔'),d=g('바지','하의')
const inventory=[a,b,c,d,g('위시','상의',{ownership:'candidate'}),g('수선','상의',{condition:'수선 필요'}),g('가방','상의',{packedFor:['t']}),g('세탁','상의',{washing:true})]
const get=(items,opts={},rows=[],planned=[],weather='추움')=>dailyLooks(items,{occasion:'출근',weather},opts,today,rows,planned)
const history=['2026-12-01','2026-12-02',today].map(date=>({date,garmentIds:[a.id]}))
history.push({date:'2026-12-01',garmentIds:[b.id,c.id]},{date:'2026-12-01',garmentIds:[b.id,c.id]},{date:'2026-11-14',garmentIds:[b.id,c.id]},{date:'2026-12-15',garmentIds:[b.id,c.id]})
const all=get(inventory,{useWeather:false},history,[a.id,'세탁'])
assert.equal(all.choices.length,3)
assert.equal(new Set(all.choices.map(c=>c.look.ids.slice().sort().join('|'))).size,3)
for(const {look} of all.choices){
 assert.ok(look.ids.includes(d.id))
 assert.ok(look.ids.every(id=>[a,b,c,d].some(i=>i.id===id)))
}
assert.match(all.choices[0].detail,/오늘 계획/)
assert.match(all.choices[1].detail,/기록 1일/)
assert.ok(all.notes.some(n=>n.includes('예정')))
assert.equal(get(inventory,{locked:[b.id]}).choices.length,1)
assert.equal(get(inventory,{locked:[b.id]}).choices[0].look.ids[0],b.id)
assert.equal(get([]).choices.length,0)
assert.equal(get([a,d]).choices.length,1)
assert.equal(get([a,b,d]).choices.length,2)
assert.equal(get(inventory).choices[0].look.ids[0],b.id)
assert.equal(get(inventory,{},[],[],'따뜻함').choices[0].look.ids[0],c.id)
assert.equal(get(inventory,{useWeather:false}).choices[0].look.ids[0],a.id)
assert.ok(!get(inventory).choices.some(c=>c.title.includes('덜 입은')))
console.log('PASS daily: availability, unique looks, pins, plans, 30-day wear, occasion, weather and fallback')
