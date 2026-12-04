import assert from 'node:assert/strict';
import {catalogSize,embeddedGarmentChart,linkedGarmentChart} from '../server/product-size-chart.mjs';
import {closestSizes,compareFit,lowerLayerNotes,measuredRow,productFitFields,validChart} from '../fitEvidence.ts';
import {validateEvidence} from '../productEvidence.ts';

const url='https://store.wikimedia.org/products/royal-wikipedia-globe-t-shirt-with-wikipedia-written-in-multiple-languages';
const guide='https://cdn.shopify.com/s/files/1/0160/7500/files/Anvil_Size_Guide_2019.pdf?v=1598542444';
const sourceLink='<a href="'+guide+'">Sizing Guide</a>';
const chart=linkedGarmentChart(new URL(url),sourceLink);
assert.deepEqual(chart.rows.find(r=>r.size==='M'),{size:'M',values:{hemRound:40,length:28.5}});
assert.equal(chart.rows.length,6);
assert.equal(measuredRow(chart,'4XL'),undefined);
assert.equal(linkedGarmentChart(new URL(url),sourceLink.replace('1598542444','2')),undefined);
assert.equal(linkedGarmentChart(new URL(url+'/different'),sourceLink),undefined);
assert.equal(validChart(chart,url+'/different'),undefined);
assert.equal(validChart({...chart,rows:[...chart.rows,chart.rows[0]]},url),undefined);
assert.equal(validChart({...chart,unit:'mm'},url),undefined);
assert.equal(validChart({...chart,rows:[{size:'M',values:{hemRound:-1}}]},url),undefined);

const response={url,sizeChart:chart,options:[{id:'medium',size:catalogSize('Medium')},{id:'4x',size:catalogSize('4X-Large')}]};
assert.equal(productFitFields(response,'medium').selectedSize,'M');
assert.equal(productFitFields(response,'4x').selectedSize,'4XL');
assert.equal(productFitFields(response,'no-such-variant').selectedSize,undefined);
assert.equal(productFitFields({...response,sizeChart:undefined},'medium').selectedSize,'M');
const fields={match:'confirmed',method:'link',url,...productFitFields(response,'medium')};
assert.equal(validateEvidence(fields).sizeChart.rows.length,6);
assert.equal(validateEvidence({...fields,match:'reference'}).sizeChart,undefined);
assert.equal(validateEvidence({...fields,match:'reference'}).selectedSize,undefined);
assert.equal(validateEvidence({...fields,url:url+'/another'}).sizeChart,undefined);

// QA-only tape inputs verify normalisation and absent evidence; these are never product data.
const tape={size:'내 옷',unit:'cm',values:{hemFlat:50.8,back:70,chestFlat:52}};
const m=measuredRow(chart,'M');
assert.deepEqual(compareFit(m,tape),[{key:'hemRound',candidateCm:101.6,referenceCm:101.6,deltaCm:0}]);
assert.equal(compareFit(m,measuredRow(chart,'L')).length,2);
assert.equal(compareFit(m,{...m,sourceUrl:'https://other.example/guide'}).length,1);
assert.equal(compareFit({size:'a',unit:'cm',values:{sleeve:60}},{size:'b',unit:'cm',values:{sleeveCenter:82}}).length,0);
assert.deepEqual(closestSizes(chart.rows.map(r=>measuredRow(chart,r.size)),tape),{sizes:['M'],measures:['hemRound']});
const ambiguous={...tape,values:{hemRound:101.6,hemFlat:60}};
assert.equal(compareFit(m,ambiguous).length,0);
assert.equal(closestSizes([m],tape),undefined);
console.log('PASS linked manufacturer chart, unavailable sizes, source identity, explicit variants, tape methods, size comparison and missing evidence');

const markup='<table><caption>제품 실측 (cm)</caption><tr><th>사이즈</th><th>밑단 단면</th><th>뒷목 중심 총장</th></tr><tr><th>S</th><td>49</td><td>66.5</td></tr></table>';
assert.deepEqual(embeddedGarmentChart(new URL(url),markup).rows,[{size:'S',values:{hemFlat:49,back:66.5}}]);
for(const invalid of [markup.replace('제품 실측','신체 치수'),markup.replace('(cm)',''),markup.replace('49','48~50'),markup+markup]){
  assert.equal(embeddedGarmentChart(new URL(url),invalid),undefined);
}
console.log('PASS descriptive HTML chart, explicit units and refused ambiguous sources');

const shoe={size:'착용화',unit:'cm',values:{bootShaft:32,bootTopOuter:34}};
assert.match(lowerLayerNotes({size:'바지',unit:'cm',values:{legOpeningFlat:15}},shoe)[0],/4 cm 작아/);
assert.equal(lowerLayerNotes({size:'치마',unit:'cm',values:{hemRound:34}},shoe).length,0);
assert.match(lowerLayerNotes({size:'치마',unit:'cm',values:{skirtLength:53}},shoe)[0],/53 cm.*32 cm/);
console.log('PASS trouser single-leg opening and boot outer circumference, skirt and shaft datum isolation');
