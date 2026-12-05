import {getProduct,getProductImage,productURL,searchProducts,ShopError} from '../server/product-catalog.mjs';
const reasons={
  blocked:[502,'판매처가 자동 조회를 막았어요. 상품 페이지를 열어 이름·가격을 직접 입력하거나 상품 사진을 저장해 등록할 수 있어요.'],
  region:[502,'판매처가 이 지역에서의 조회를 막았어요. 상품 페이지에서 정보를 직접 입력해 주세요.'],
  redirect:[502,'판매처가 다른 페이지(로그인·지역 안내 등)로 보냈어요. 상품 페이지 주소가 맞는지 확인하거나 정보를 직접 입력해 주세요.'],
  missing:[404,'상품 페이지를 찾지 못했어요. 판매가 끝났거나 주소가 바뀌었을 수 있어요.'],
  'not-product':[422,'이 페이지에서 상품 정보(상품명·가격)를 찾지 못했어요. 상품 상세 페이지 주소인지 확인하거나 직접 입력해 주세요.'],
  timeout:[504,'판매처 응답이 늦어요. 잠시 뒤 다시 조회하거나 직접 입력해 주세요.'],
  'too-large':[502,'판매처 페이지가 너무 커서 읽지 못했어요. 정보를 직접 입력해 주세요.'],
  private:[422,'조회할 수 없는 주소예요.'],
};
export default async function product(req,res) {
  function reply(status,body){res.statusCode=status;res.setHeader('Content-Type','application/json; charset=utf-8');res.end(JSON.stringify(body));}
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  if(req.method!=='GET'){res.setHeader('Allow','GET');return reply(405,{error:'조회만 지원해요.'});}
  const params=new URL(req.url,'http://localhost').searchParams;
  try {
    if(params.has('q')){
      const q=params.get('q').trim();
      if([...params].length!==1 || q.length<2 || q.length>70)return reply(400,{error:'검색어를 2~70자로 입력해 주세요.'});
      return reply(200,await searchProducts(q));
    }
    const page=productURL(params.get('url'));
    if(!page)return reply(422,{error:'자동 조회를 지원하지 않는 주소예요. 링크와 직접 확인한 정보를 저장할 수 있어요.'});
    const info=await getProduct(page);
    if(params.has('image')){
      const i=params.get('image');
      if(!/^\d{1,2}$/.test(i)||(!params.has('source')&&!info.images[Number(i)]))return reply(404,{error:'선택한 사진이 없어요.'});
      const source=params.get('source');
      const index=source===null?Number(i):info.images.findIndex(image=>image.url===source);
      if(index<0)return reply(409,{error:'판매처 사진이 바뀌었어요. 상품을 다시 조회해 주세요.'});
      const {data,mime}=await getProductImage(info,index);
      res.setHeader('Content-Type',mime);res.setHeader('Cache-Control','private, max-age=300');res.end(data);return;
    }
    return reply(200,info);
  } catch (e) {
    const reason=e instanceof ShopError?e.reason:'unavailable';
    let host='';try{host=new URL(params.get('url')??'').hostname;}catch{}
    console.warn('[product] lookup failed',JSON.stringify({host,reason,detail:e instanceof ShopError?e.detail:String(e?.message??'').slice(0,80),image:params.has('image'),query:params.has('q')}));
    const [status,message]=reasons[reason]??[502,'판매처에서 상품 정보를 가져오지 못했어요. 직접 입력하거나 다른 사진을 사용할 수 있어요.'];
    return reply(status,{error:message,reason});
  }
}
