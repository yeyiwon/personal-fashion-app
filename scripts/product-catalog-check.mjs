import assert from 'node:assert/strict';
import {parseProductPage,productURL,privateAddress,siteOf} from '../server/product-catalog.mjs';
import {validateEvidence} from '../productEvidence.ts';
const page=productURL('https://www.29cm.co.kr/products/1441801?tracking=discard');
assert.equal(page.href,'https://www.29cm.co.kr/products/1441801');
for(const address of ['https://www.29cm.co.kr/','http://www.29cm.co.kr/products/1441801','https://name@www.29cm.co.kr/products/1441801','https://127.0.0.1/p','https://[::1]/p','https://localhost/p','https://shop.internal/p','https://shop.example.com:8443/p','https://shop.test/p'])assert.equal(productURL(address),null,address);
assert.equal(productURL('https://www.cos.com/ko-kr/product.coat.1354261001.html?utm_source=x&fbclid=y&pid=7').href,'https://www.cos.com/ko-kr/product.coat.1354261001.html?pid=7');
for(const a of ['10.1.2.3','127.0.0.1','169.254.169.254','172.20.0.1','192.168.0.10','100.64.1.1','0.0.0.0','::1','fd00::1','fe80::1','::ffff:10.0.0.1'])assert.equal(privateAddress(a),true,a);
for(const a of ['8.8.8.8','104.16.0.1','172.32.0.1','2606:4700::1'])assert.equal(privateAddress(a),false,a);
assert.equal(siteOf('global.musinsa.com'),siteOf('www.musinsa.com'));assert.equal(siteOf('shop.brand.co.kr'),'brand.co.kr');
const generic=productURL('https://www.cos.com/ko-kr/product.coat.1354261001.html');
const g=parseProductPage('<script type="application/ld+json">'+JSON.stringify({'@type':'Product',name:'Wool coat',brand:'COS',image:'https://media.cos.com/assets/coat.jpg',offers:{'@type':'Offer',price:'390000',priceCurrency:'KRW'}})+'</script><img class="product-detail" src="https://ads.example.net/banner.jpg">',generic);
assert.equal(g.brand,'COS');assert.equal(g.options[0].price,390000);assert.deepEqual(g.images.map(i=>i.url),['https://media.cos.com/assets/coat.jpg']);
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

const {labelQueries,matchingOption,orderCandidates}=await import('../captureSearch.ts');
const {categoryFromText}=await import('../localVision.ts');
assert.deepEqual(labelQueries('RN 123456\n브랜드: BELLO\n품번:1441801'),['1441801','BELLO']);
assert.equal(labelQueries('100% Cotton\nSKU: 76647-98-S')[0],'76647-98-S');
assert.equal(labelQueries('7\nQ\nCs.\nFree Encyclopedia')[0],'Free Encyclopedia');
assert.equal(labelQueries('2408SSAPCC36\n2408SSAPCC36').length,1);
const variants=[{id:'1',sku:'shirt-S'},{id:'2',sku:'shirt-M'}];
assert.equal(matchingOption(variants,page.href,'SHIRT-m').id,'2');
assert.equal(matchingOption(variants,page.href+'?variant=1','shirt-M').id,'1');
assert.equal(matchingOption(variants,page.href,'shirt'),undefined);
assert.equal(matchingOption([...variants,{id:'3',sku:'shirt-M'}],page.href,'shirt-M'),undefined);
assert.equal(matchingOption(variants,page.href+'?variant=missing','shirt-M'),undefined);
const listed=[{title:'Wikimedia project lapel pins'},{title:'Free knowledge t-shirt (Unisex)'},{title:'The Workhorse Hoodie'},{title:'Canvas Shoes'}];
assert.deepEqual(orderCandidates(listed,categoryFromText,''),[listed[1],listed[2],listed[3],listed[0]]);
assert.equal(orderCandidates(listed,categoryFromText,'신발')[0],listed[3]);
assert.equal(listed[0].title,'Wikimedia project lapel pins');
const sparse=parseProductPage('<script type="application/ld+json">'+JSON.stringify({'@type':'Product',name:'QA',sku:'label-1'})+'</script>',page);
assert.equal(sparse.options[0].sku,'label-1');assert.equal(sparse.options[0].price,null);
console.log('PASS label clues, ambiguous variants, stable apparel ranking and product metadata without offers');
const {catalogSwatch}=await import('../captureSearch.ts');
const names=['블랙','화이트','네이비'];
assert.equal(catalogSwatch('','CLASSIC LOGO TEE black',names),'블랙');
assert.equal(catalogSwatch('Navy','Black Tee',names),'네이비');
assert.equal(catalogSwatch('','Tee black / white',names),undefined);
assert.equal(catalogSwatch('Natural','Tee black',names),undefined);

const {garmentType,brandCorrection,evidenceRank}=await import('../captureSearch.ts');
assert.equal(brandCorrection('VICIPEDIA'),'Wikipedia');
assert.equal(brandCorrection('76647-98-S'),'');
assert.equal(garmentType('Globe hoodie (Unisex)'),'hoodie');
assert.equal(garmentType('Globe royal t-shirt (unisex)'),'t-shirt');
const suggestions=[{title:'Globe hoodie'},{title:'Globe royal t-shirt'},{title:'Wikimedia notebook'}];
assert.equal(evidenceRank(suggestions,categoryFromText,'상의',{type:'t-shirt'})[0],suggestions[1]);
const marked={title:'Catalogue item',sku:'76647-98-S'};
assert.equal(evidenceRank([...suggestions,marked],categoryFromText,'상의',{type:'t-shirt',query:'76647-98-s'})[0],marked);
const {describePixels,visualDistance}=await import('../visualProduct.ts');
const make=(rgb)=>new Uint8ClampedArray(Array.from({length:16},()=>[...rgb,255]).flat());
const blue=describePixels(make([0,0,180]),4,4);
assert.equal(visualDistance(blue,blue),0);
assert.ok(visualDistance(blue,describePixels(make([180,0,0]),4,4))>0);
assert.throws(()=>describePixels(new Uint8ClampedArray(64),4,4));
console.log('PASS subtype priority, OCR suggestion, verified SKU priority and local image distance');
assert.equal(garmentType('Merino Pullover'),'sweater');
assert.equal(garmentType('Leather Blazer'),'jacket');
console.log('PASS knit and jacket candidate subtypes');

const boot=productURL('https://www.musinsa.com/products/7121520');
const gallery='https://image.msscdn.net/thumbnails/images/goods_img/20260820/7121520/test.jpg';
const detail='https://shoecreation.hgodo.com/IMAGE/65528_detail_05.jpg';
const candidates=parseProductPage(`<meta property="og:type" content="product"><meta property="og:title" content="키코 부츠">
<meta property="og:image" content="${gallery}?w=192"><section class="product-detail">
<img src="${gallery}?w=1200"><img alt="content-img-05" data-src="${detail}">
<a href="/products/7121664"><img src="https://image.msscdn.net/other.jpg"></a>
<img src="https://unknown.example/photo.jpg"></section><footer><img src="https://image.msscdn.net/banner.jpg"></footer>`,boot);
assert.deepEqual(candidates.images.map(i=>i.url),[detail,gallery+'?w=1200']);
console.log('PASS detail sheet, gallery resolution, other products and approved image hosts');

const {receiptItems}=await import('../purchaseReview.ts');
assert.deepEqual(receiptItems('판매처: 검수 상점\n상품명: 흰 티셔츠\n상품 금액: 12,000원\n상품명:\n검은 바지\n결제금액: 35,000원'),[
  {name:'흰 티셔츠',shop:'검수 상점',price:12000},{name:'검은 바지',shop:'검수 상점',price:null},
]);
assert.deepEqual(receiptItems('Item name: Classic Tee\nItem price: 26'), [{name:'Classic Tee',shop:'',price:null}]);
assert.deepEqual(receiptItems('배송 주소: 서울\n결제 금액: 9,000원'),[]);
assert.deepEqual(receiptItems('코튼 셔츠 12,000원\n니트 배송비 3,000원',name=>name.includes('셔츠')), [{name:'코튼 셔츠',shop:'',price:12000}]);
console.log('PASS receipt item boundaries and unknown prices');
{
  const page=productURL('https://shop.brand.com/products/wool-runner');
  const r=parseProductPage('<meta property="og:type" content="product"><meta property="og:title" content="Wool Runner"><meta property="og:site_name" content="Brand"><meta property="og:image" content="http://shop.brand.com/cdn/shop/files/a.jpg?v=1"><meta property="product:price:amount" content="1,190.00"><meta property="product:price:currency" content="KRW">',page);
  assert.equal(r.brand,'Brand');assert.equal(r.images[0].url,'https://shop.brand.com/cdn/shop/files/a.jpg?v=1');assert.equal(r.options[0].price,1190);
  const agg=parseProductPage('<script type="application/ld+json">'+JSON.stringify({'@type':'Product',name:'Coat',offers:{'@type':'AggregateOffer',lowPrice:'99000',priceCurrency:'KRW'}})+'</script>',productURL('https://shop.brand.com/p/coat'));
  assert.equal(agg.options[0].price,99000);
  console.log('PASS generic storefront meta fallbacks: http og:image, meta price, site name, aggregate offer');
}
