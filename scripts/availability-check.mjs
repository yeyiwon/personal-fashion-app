import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {canWear,forJourney,withAvailability} from '../availability.ts'
const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',logLevel:'error'})
try{
 const {arrange,firstConditions,shuffleLook,lookShortfall}=await vite.ssrLoadModule('/lookEngine.ts')
 const {executeOutfit,wardrobeTools}=await vite.ssrLoadModule('/agent/outfitAgent.ts')
 const base=['세탁','보관','수선','가방','재킷','바지'].map((name,i)=>({id:String(i),name,category:i===5?'하의':'상의',color:'#888888',condition:i===1?'보관 중':i===2?'수선 필요':'착용 중',createdAt:'',updatedAt:''}))
 const bag={id:'jeju',end:'2026-12-14',packed:['3']}
 const items=withAvailability(base,['0'],[bag],'2026-12-14')
 const ids=xs=>xs.map(g=>g.id).sort()
 assert.deepEqual(ids(items.filter(canWear)),['4','5'])
 assert.deepEqual(ids(arrange(items,firstConditions,{locked:['0','3']})),['4','5'])
 assert.deepEqual(ids(arrange(forJourney(items,'jeju'),firstConditions,{locked:['3']})),['3','5'])
 assert.deepEqual(ids(forJourney(items,'busan').filter(canWear)),['4','5'])
 assert.equal(canWear(withAvailability(base,[],[bag],'2026-12-15')[3]),true)
 assert.equal(canWear(forJourney(withAvailability(base,['3'],[bag],'2026-12-14'),'jeju')[3]),false)
 assert.equal(wardrobeTools.verify_outfit(['0','5'],items,[]),false)
 const result=executeOutfit('',items,firstConditions,{color:'',style:'',signals:{}},{lockedIds:['0']})
 assert.match(result.message,/세탁 중/)
 assert.ok(shuffleLook(items,items,['0']).every(canWear))
 assert.match(lookShortfall(items.slice(0,4)).join(),/세탁 중/)
 console.log('PASS home, chat, pin, shuffle, trip, expiry, mixed states')
}finally{await vite.close()}
