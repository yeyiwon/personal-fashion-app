// YEIWON CORE product modules: entity normalization/evidence, price comparison, query parsing.
import assert from 'node:assert/strict';
import {createServer} from 'vite';
const v=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',logLevel:'error'});
try{
  const E=await v.ssrLoadModule('/core/product/entity.ts');
  assert.equal(E.normalizeSku('dx-1234 001'),'DX1234001');assert.equal(E.normalizeSku('a1'),'');
  assert.equal(E.normalizeBrand('Taylor Stitch Inc.'),'taylorstitch');
  assert.equal(E.canonicalUrl('https://WWW.musinsa.com/products/1/?utm=x#a'),'https://www.musinsa.com/products/1');assert.equal(E.canonicalUrl('http://x.com/a'),'');
  assert.equal(E.identityKey({brand:'Nike',sku:'DX-1234'}),'sku:nike:DX1234');
  assert.deepEqual(E.parsePrice('129,000원'),{amount:129000,currency:'KRW'});assert.deepEqual(E.parsePrice('$42.50'),{amount:42.5,currency:'USD'});assert.equal(E.parsePrice('문의'),null);
  const at='2026-12-08T00:00:00.000Z';
  const p=E.normalizeProduct({url:'https://www.29cm.co.kr/products/1/',title:' 울 코트 ',brand:'BELLO',options:[{label:'S',sku:'BC-01',price:290000,currency:'KRW',size:'S'},{label:'M',sku:'BC-01',price:290000,currency:'KRW',size:'M'}],salePrice:'250,000원',images:[{url:'http://insecure/x.jpg'},{url:'https://img/x.jpg'}]},'json-ld',at);
  assert.equal(p.title.value,'울 코트');assert.equal(p.sku.value,'BC01');assert.equal(p.key,'sku:bello:BC01');
  assert.deepEqual(p.listPrice.value,{amount:290000,currency:'KRW'});assert.deepEqual(p.salePrice.value,{amount:250000,currency:'KRW'});
  assert.equal(p.material.status,'unverified');assert.equal(p.material.value,null,'unknown stays null');assert.deepEqual(p.sizes,['S','M']);assert.equal(p.images.length,1);
  const q=E.normalizeProduct({url:'https://a.com/p',title:'x',options:[{price:10,currency:'USD'},{price:12,currency:'USD'}],salePrice:'$20'},'storefront',at);
  assert.equal(q.listPrice.status,'unverified','differing option prices are not one list price');assert.equal(q.salePrice.status,'unverified','no sale without a confirmed list price');
  assert.equal(E.correct(p.material,'울 100%').source,'user');
  const P=await v.ssrLoadModule('/core/product/price.ts');
  const now=Date.parse('2026-12-08T12:00:00Z'),h=n=>new Date(now-n*36e5).toISOString();
  let log=[];const o=(seller,amount,shipping,at,extra={})=>({productKey:'k',seller,kind:'list',amount,currency:'KRW',shipping,coupon:null,option:null,stock:'in',checkedAt:at,source:'t',url:'https://x',...extra});
  log=P.addObservation(log,o('a',100000,0,h(30)));log=P.addObservation(log,o('a',100000,0,h(2)));assert.equal(log.length,1,'same price checked again moves time');
  log=P.addObservation(log,o('a',95000,0,h(1)));log=P.addObservation(log,o('b',90000,3000,h(3)));log=P.addObservation(log,o('c',80000,null,h(4)));
  log=P.addObservation(log,o('d',50000,0,h(24*10)));log=P.addObservation(log,o('e',60000,0,h(1),{stock:'out'}));log=P.addObservation(log,{...o('f',10000,0,h(1)),productKey:'other'});
  const c=P.comparePrices(log,'k',now);
  assert.equal(c.cheapest.seller,'c');assert.ok(c.notes.some(n=>/배송비/.test(n)));assert.ok(c.notes.some(n=>/7일/.test(n)));assert.ok(c.notes.some(n=>/품절/.test(n)));
  assert.ok(!c.offers.some(x=>x.seller==='f'),'other product never mixed');
  assert.deepEqual(c.history.find(x=>x.seller==='a').points.map(x=>x.amount),[100000,95000]);
  assert.equal(P.freshness(h(30),now),'stale');assert.equal(P.freshness(h(200),now),'expired');
  const {parseShopping}=await v.ssrLoadModule('/agent/shoppingQuery.ts');
  let s=parseShopping('내가 가진 검은색 바지에 어울리는 재킷');assert.equal(s.category,'아우터');assert.deepEqual(s.relation,{kind:'goes_with',category:'하의',colors:['블랙']});
  s=parseShopping('기존 옷과 겹치지 않는 아이보리색 가방');assert.equal(s.category,'가방');assert.deepEqual(s.colors,['아이보리']);assert.equal(s.relation.kind,'not_duplicate');
  s=parseShopping('출근할 때 입을 수 있는 단정한 상의');assert.equal(s.category,'상의');assert.equal(s.occasion,'출근');assert.ok(s.styles.includes('단정한'));
  s=parseShopping('내가 좋아하는 스타일이면서 10만 원 이하인 신발');assert.equal(s.category,'신발');assert.equal(s.priceMax,100000);assert.ok(s.styles.includes('@preference'));
  s=parseShopping('검정 말고 5~8만원 울 니트, 나이키 빼고');assert.deepEqual(s.excludes.colors,['블랙']);assert.equal(s.priceMin,50000);assert.equal(s.priceMax,80000);assert.ok(s.materials.includes('울'));
  console.log('PASS product core: sku/brand/url identity, price parsing, per-field evidence (unknown stays null), sale only below list, corrections; same-product price comparison, staleness, shipping, stock, history; Korean shopping constraints (relation, exclusions, price ranges)');
}finally{await v.close();}
