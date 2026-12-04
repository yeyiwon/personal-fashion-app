import assert from 'node:assert/strict';
import {createServer} from 'vite';

const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
try{
  const {reviseOutfit,executeOutfit}=await vite.ssrLoadModule('/agent/outfitAgent.ts');
  const {firstConditions}=await vite.ssrLoadModule('/lookEngine.ts');
  const garment=(id,name,category,extra={})=>({id,name,category,color:'#34343a',ownership:'owned',...extra});
  const clothes=[
    garment('top','티셔츠','상의'),garment('pants','검정 바지','하의'),
    garment('coat','실크 재킷','아우터',{ownership:'candidate'}),
    garment('repair','수선 중인 바지','하의',{condition:'수선 필요'}),
    garment('next','아이보리 바지','하의'),garment('skirt','플레어 스커트','하의'),
  ];
  const current=['top','pants','coat'];
  const change=reviseOutfit('재킷은 그대로 두고 바지만 바꿔 줘',clothes,current,['top']);
  assert.deepEqual(change.ids,['top','next','coat']);
  assert.deepEqual(change.pins,['top','coat']);
  assert.deepEqual(reviseOutfit('바지만 바꿔 줘',clothes,current,['pants']).ids,current);
  assert.deepEqual(reviseOutfit('좀 더 여성스럽게 해 줘',clothes,current,['coat']).ids,['top','skirt','coat']);
  assert.deepEqual(reviseOutfit('좀 더 여성스럽게 해 줘',clothes.slice(0,5),current,[]).ids,current);
  const look=executeOutfit('이 옷을 중심으로 출근 코디해 줘',clothes,firstConditions,{style:'',color:'',signals:{}},{anchorId:'coat',lockedIds:['top']});
  assert.ok(look.ids.includes('top')&&look.ids.includes('coat'));
  assert.ok(look.ids.every(id=>clothes.some(g=>g.id===id)&&id!=='repair'));
  assert.equal(executeOutfit('코디해 줘',clothes,firstConditions,{style:'',color:'',signals:{}},{anchorId:'missing'}).ids.length,0);
  console.log('Collaborative styling checks passed');
}finally{await vite.close();}
