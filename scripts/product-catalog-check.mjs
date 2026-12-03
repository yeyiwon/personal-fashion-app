import assert from 'node:assert/strict';
import {parseProductPage,productURL} from '../server/product-catalog.mjs';
import {validateEvidence} from '../productEvidence.ts';
const page=productURL('https://www.29cm.co.kr/products/1441801?tracking=discard');
assert.equal(page.href,'https://www.29cm.co.kr/products/1441801');
for(const address of ['https://example.com/products/hats','https://www.29cm.co.kr/','http://www.29cm.co.kr/products/1441801','https://name@www.29cm.co.kr/products/1441801'])assert.equal(productURL(address),null);
const p=parseProductPage('<script type="application/ld+json">'+JSON.stringify({'@graph':[{'@type':'Product',name:'QA shirt',brand:{name:'QA'},image:['https://img.29cm.co.kr/item/photo.jpg','https://example.com/arbitrary.png'],offers:{'@type':'Offer',price:23000,priceCurrency:'KRW'}}]})+'</script>',page);
assert.equal(p.brand,'QA');assert.equal(p.options[0].price,23000);assert.equal(p.options[0].sku,'');assert.equal(p.images.length,1);
assert.throws(()=>parseProductPage('<title>Login</title>',page));
assert.equal(parseProductPage('<meta property="og:type" content="product"><meta property="og:title" content="QA &amp; shirt">',page).title,'QA & shirt');
console.log('PASS known product routes, source metadata, missing evidence and bounded image origins');

const record={match:'reference',method:'photo',url:page.href,sku:'external',listedPrice:23000,title:'Advertised item'};
assert.deepEqual(validateEvidence(record),{match:'reference',method:'photo',url:page.href});
assert.equal(validateEvidence({...record,match:'confirmed'}).sku,'external');
assert.deepEqual(validateEvidence({match:'unidentified',method:'photo'}),{match:'unidentified',method:'photo'});
assert.throws(()=>validateEvidence({match:'confirmed',method:'link'}));
console.log('PASS reference metadata isolation, missing source and unidentified original');
