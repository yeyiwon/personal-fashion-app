import {createServer} from 'vite'
import assert from 'node:assert/strict'
const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',optimizeDeps:{noDiscovery:true}})
try{
  const {wardrobeSearch}=await vite.ssrLoadModule('/agent/wardrobeSearch.ts')
  const items=['울 트라우저','체크 셔츠','팬츠','슬랙스','청바지'].map((name,i)=>({
    name,id:String(i),category:i===1?'상의':'하의',ownership:i===3?'wishlist':'owned',color:i===4?'#ffffff':'#181818'
  }))
  const wear=['2024-02-01','2024-02-29','2024-03-01','2023-12-31','2024-03-04'].map((date,i)=>({
    date,garmentIds:[['0','1','4','3','gone'],['2','1'],['4'],['0'],['0']][i]
  }))
  const find=(q,date='2024-03-03')=>wardrobeSearch(q,items,wear,date)?.ids
  assert.deepEqual(find('지난달에 입었던 검은색 바지 찾아줘'),['2','0'])
  assert.deepEqual(find('지난 달 입은 옷 보여줘'),['1','2','0','4'])
  assert.deepEqual(find('지난달 입었던 옷 찾아줘','2024-01-01'),['0'])
  assert.deepEqual(find('어제 뭐 입었지?'),[])
  assert.deepEqual(find('최근 3일 입은 옷 보여줘'),['4'])
  assert.deepEqual(find('이번 주 입은 흰 바지 보여줘'),['4'])
  assert.deepEqual(find('내 옷장에서 체크 셔츠 찾아줘'),['1'])
  assert.deepEqual(find('지난번 뭐 입었지?'),['4'])
  const {wardrobeFollowup:pair,wardrobeTurn}=await vite.ssrLoadModule('/agent/wardrobeFollowup.ts')
  const previous={kind:'wardrobe',source:'내 옷장',ids:find('지난달에 입었던 검은색 바지 찾아줘')}
  const ask='그 바지에 어울리는 상의 골라줘'
  const pending=pair(ask,previous,items)
  assert.deepEqual(pending.ids,['2','0'])
  const next={...previous,...pending}
  assert.deepEqual(pair('두 번째',next,items).ids,['0','1'])
  assert.deepEqual(pair('1번',next,items).ids,['2','1'])
  assert.deepEqual(pair('3번',next,items).ids,['2','0'])
  assert.deepEqual(pair('1번',next,items.filter(g=>g.id!=='2')).ids,[])
  assert.deepEqual(pair('1번',next,items.map(g=>({...g,washing:g.id==='1'}))).ids,[])
  assert.match(pair('1번',next,items.map(g=>({...g,washing:g.id==='2'}))).answer,/세탁 중/)
  assert.equal(pair(ask,undefined,items),undefined)
  assert.equal(pair('오늘 출근 코디 추천해줘',previous,items),undefined)
  assert.deepEqual(pair(ask,{...previous,ids:['1','4']},items).ids,['4','1'])
  const preview={...previous,...pair(ask,{...previous,ids:['4']},items)}
  const more=[...items,...['니트','레이스 셔츠','러플 블라우스','플리츠 셔츠','레이스 니트'].map((name,i)=>({
    ...items[1],name,id:'t'+i,washing:i===3,ownership:i===4?'candidate':'owned'
  }))]
  const revise=(q,last,ids=['t0','t1'])=>wardrobeTurn(q,last,more,[{date:'2024-02-29',garmentIds:ids}],'2024-03-01')
  const swapped=revise('바지는 그대로 두고 상의만 다른 걸로',preview)
  assert.deepEqual(swapped.ids,['4','t0'])
  const excluded=revise('어제 입은 옷은 빼줘',{...previous,...swapped})
  assert.deepEqual(excluded.ids,['4','t2'])
  assert.deepEqual(revise('다른 걸로',{...previous,...excluded}).ids,excluded.ids)
  const style=revise('좀 더 여성스럽게',preview)
  assert.deepEqual(style.ids,['4','t1'])
  assert.deepEqual(revise('다른 걸로',{...previous,...style}).ids,['4','t2'])
  assert.match(revise('어제 입은 옷은 빼줘',preview,[]).answer,/기록이 없어/)
  assert.match(revise('어제 입은 옷은 빼줘',preview,['4']).answer,/기준 옷/)
  assert.deepEqual(revise('바지만 바꿔줘',preview).ids,preview.ids)
  assert.equal(revise('프로필 바꿔줘',preview),undefined)
  assert.equal(revise('다른 걸로',previous),undefined)
  const {completePair}=await vite.ssrLoadModule('/agent/completePair.ts')
  const accessories=['신발','가방'].map(category=>({...items[1],id:category,name:category,category}))
  const closet=[...more,...accessories]
  const accept=(row=preview,pins=[],inventory=closet,history=[],q='이 조합으로 할래')=>
    completePair(q,row,inventory,history,{pins,conditions:{occasion:'일상',weather:'선선함'}})
  assert.deepEqual(accept().ids.sort(),['1','4','가방','신발'])
  assert.deepEqual(accept(preview,[],items).ids.sort(),['1','4'])
  assert.deepEqual(accept(preview,['0']).ids,[])
  assert.deepEqual(accept(preview,[],closet.filter(g=>g.id!=='4')).ids,[])
  assert.deepEqual(accept(preview,[],closet.map(g=>({...g,washing:g.id==='1'}))).ids,[])
  assert.deepEqual(accept(preview,[],closet.map(g=>({...g,washing:g.id==='신발',ownership:g.id==='가방'?'candidate':g.ownership}))).ids.sort(),['1','4'])
  assert.deepEqual(accept({...previous,...excluded},[],closet,[{date:'2024-02-29',garmentIds:['신발']}]).ids.sort(),['4','t2','가방'])
  assert.equal(accept(previous),undefined)
  assert.equal(accept(preview,[],closet,[],'이 조합으로 할래 말래 고민 중'),undefined)
  const rain='오늘 비 오는데 출근할 때 입을 옷 골라줘'
  for(const q of [rain,'오늘 날씨 보여줘','내 옷장에서 바지 삭제해줘','오늘 입기 좋은 옷 보여줘']) assert.equal(find(q),undefined)
  const {interpret}=await vite.ssrLoadModule('/agent/modelRouter.ts')
  const result=await interpret(rain,{occasion:'일상',weather:'선선함'},false,new AbortController().signal)
  assert.deepEqual(result.conditions,{occasion:'출근',weather:'비·눈'})
  assert.ok(result.tools.includes('outfit'))
  console.log('wardrobe search + rain routing OK')
}finally{await vite.close()}
