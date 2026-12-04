import assert from 'node:assert/strict';
import {createServer} from 'vite';

const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
try{
  const {contextualSuggestions}=await vite.ssrLoadModule('/agent/contextualSuggestions.ts');
  const {styleSources,recurringFormula}=await vite.ssrLoadModule('/styleEvidence.ts');
  const {stylingMemories}=await vite.ssrLoadModule('/agent/declaredTaste.ts');
  const today='2026-12-04',now=Date.parse(today);
  const basic={owned:[],hasPlan:false,hasFormula:false,hasMemory:false,hasPhoto:false,hasLook:false,hasCandidate:false,now};
  const garments=[
    {id:'top',name:'검정 셔츠',color:'#222222',category:'상의',ownership:'owned',createdAt:today},
    {id:'bottom',name:'아이보리 팬츠',color:'#faf9eb',category:'하의',ownership:'owned',createdAt:'2026-11-01'},
  ];
  const wear=date=>({id:date,date,garmentIds:['top','bottom']});
  const observed=dates=>recurringFormula(styleSources(garments,dates.map(wear),[],{},today).worn);
  assert.equal(observed([]),undefined);
  assert.equal(observed([today,today,'2027-01-01']),undefined);
  assert.equal(observed([today,'2026-12-01']).days,2);
  assert.equal(observed([today,'2026-12-01']).colors.length,2);
  assert.deepEqual(stylingMemories(['연락처 010-0000-0000','오버핏은 좋아하지 않아요']),[{terms:['오버핏'],avoid:true}]);
  assert.deepEqual(contextualSuggestions(basic).map(q=>q.action??'send'),['send','link']);
  const personal={...basic,owned:garments,hasFormula:true};
  assert.deepEqual(contextualSuggestions(personal),contextualSuggestions(personal));
  assert.equal(contextualSuggestions(personal)[0].garmentId,'top');
  assert.ok(contextualSuggestions(personal).some(q=>q.text.includes('자주 입은')));
  assert.equal(contextualSuggestions({...personal,selected:garments[1]})[0].garmentId,'bottom');
  assert.ok(contextualSuggestions({...personal,hasPhoto:true}).every(q=>q.text.includes('사진')));
  assert.ok(!contextualSuggestions({...personal,weather:{at:0,sky:'rain'}}).some(q=>q.text.includes('비 오는')));
  assert.ok(contextualSuggestions({...basic,owned:garments,hasPlan:true}).some(q=>q.text.includes('예정')));
  console.log('PASS dated wear evidence, allowed preference terms and contextual question routing');
}finally{await vite.close();}
