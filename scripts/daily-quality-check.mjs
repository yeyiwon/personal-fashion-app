import assert from 'node:assert/strict'
import {sampleGarments} from '../sample.ts'
import {occasions,climates} from '../lookEngine.ts'
import {dailyLooks} from '../dailyLooks.ts'
import {canWear} from '../availability.ts'
const today='2026-12-15'
const inventory=sampleGarments.map(g=>({...g,...({
  'sample-bomber':{packedFor:['trip']},'sample-skirt':{washing:true},
  'sample-trucker':{condition:'수선 필요'},'sample-sneaker':{condition:'보관 중'},
  'sample-pleats':{ownership:'candidate'},'sample-tank':{season:'여름'}
})[g.id]}))
const main=g=>['상의','하의','원피스'].includes(g.category)
const key=l=>l.items.filter(main).map(g=>g.id).sort().join('/')
const wear=[{date:today,garmentIds:['sample-bag','sample-loafer','sample-merino']}]
let cases=0,looks=0,repeated=0
for(const occasion of occasions)for(const weather of climates)for(const history of [[],wear]){
  const options={useWeather:true,memory:{explicit:[{terms:['모헤어'],avoid:true}]}}
  const {choices}=dailyLooks(inventory,{occasion,weather},options,today,history,[])
  const keys=new Set()
  cases++
  for(const {look} of choices){
    looks++
    assert.ok(look.items.every(g=>canWear(g)&&!g.ownership))
    assert.ok(!look.ids.includes('sample-cardigan'))
    if(weather==='추움')assert.ok(!look.ids.includes('sample-tank'))
    if(keys.has(key(look))){
      repeated++
    }
    keys.add(key(look))
  }
  assert.equal(choices.length,3)
}
console.log({cases,looks,repeated})
assert.equal(repeated,0)
const date={occasion:'데이트',weather:'따뜻함'}
const dress='sample-dress'
const pinned=dailyLooks(inventory,date,{locked:[dress]},today,[],[]).choices
assert.ok(pinned.length>1)
assert.ok(pinned.every(c=>c.look.ids.includes(dress)))
assert.ok(pinned.slice(1).every(c=>c.title==='소품만 바꾸기'))
const noTops=dailyLooks(inventory,date,{exclude:inventory.filter(g=>g.category==='상의').map(g=>g.id)},today,[],[])
assert.ok(noTops.choices.every(c=>c.look.ids.includes(dress)))
const ranked=dailyLooks(inventory,date,{},today,[],[],ids=>ids.slice().reverse())
assert.ok(ranked.choices[0].look.ids.includes(dress))
assert.ok(ranked.choices.slice(1).every(c=>!c.look.ids.includes(dress)))
console.log('PASS dress pins, unavailable separates, ranked dress first')
