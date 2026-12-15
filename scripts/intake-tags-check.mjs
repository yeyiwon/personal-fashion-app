import assert from 'node:assert/strict'
import {createServer} from 'vite'
const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'})
try{
  const {intakeTags}=await vite.ssrLoadModule('/intakeTags.ts')
  const tag=(name,records=[],fields={},fixed={})=>intakeTags({name,category:'기타',...fields},records,fixed).draft
  const name='겨울 네이비 울 코트'
  const first=tag(name)
  assert.equal(first.category,'아우터')
  assert.equal(first.color,'#293347')
  assert.equal(first.material,'울')
  assert.equal(first.season,'겨울')
  const {garmentFields}=await vite.ssrLoadModule('/domain.ts')
  const saved=garmentFields({...first,colorLocked:true,color:'#202020',category:'상의',material:'캐시미어',season:'봄'},'#ffffff')
  const next=tag('겨울_네이비 울 코트',[saved])
  for(const key of ['category','color','material','season'])assert.equal(next[key],saved[key])
  assert.equal(tag(name,[saved],{color:'#fefefe'}).color,'#fefefe')
  assert.equal(tag(name,[saved],{color:'#212121'}).color,'#202020')
  assert.equal(tag(name,[{...saved,ownership:'candidate'}]).season,'겨울')
  assert.equal(tag('옷장-1',[{...saved,name:'옷장-1'}]).material,undefined)
  assert.equal(tag(name,[saved,{...saved,material:'면'}]).material,'울')
  assert.equal(tag('네이비 니트 스커트').category,'하의')
  assert.equal(tag('네이비 셔츠',[],{product:{match:'confirmed'}}).color,undefined)
  assert.equal(tag('겨울 코트').material,undefined)
  assert.equal(tag('비건 가죽 재킷').material,undefined)
  assert.equal(tag('울 혼방 니트').material,undefined)
  assert.equal(tag('봄 가을 셔츠').season,'봄 · 가을')
  assert.equal(tag('네이비 셔츠',[],{product:{match:'reference'}}).color,undefined)
  const explicit={name,category:'하의',color:'#ffffff',material:'',season:''}
  assert.deepEqual(tag(name,[saved],explicit,{category:true,color:true,material:true,season:true}),explicit)
  assert.equal(tag(name,[],{material:'울 80%'}).material,'울 80%')
  console.log('PASS intake evidence, explicit edits, reuse, conflicts, exclusions and empty values')
}finally{await vite.close()}
