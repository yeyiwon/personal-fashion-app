import {validChart,type FitFields} from './fitEvidence.ts';
export const destinations = {owned:'보유 의류',candidate:'위시리스트',temporary:'임시 코디 의류'} as const;
/** Where a piece can be, including out of the wardrobe but kept because past looks or wear records show it. */
export const placements = {...destinations,archived:'옷장에서 뺀 옷'} as const;
export type Ownership = keyof typeof placements;
export interface ProductEvidence extends FitFields {
  match: 'confirmed'|'reference'|'unidentified';
  method:'photo'|'link';
  url?:string;
  imageUrl?:string;
  title?:string;
  sku?:string;
  variant?:string;
  listedPrice?:number;
  currency?:string;
  colorName?:string;
}
export function validateEvidence(p:ProductEvidence):ProductEvidence {
  function link(value:string) {
    const u=new URL(value);
    if(u.protocol!=='https:'||u.username||u.password||value.length>2048)throw Error('상품 출처 주소를 확인해 주세요.');
    return u.href;
  }
  if(!p || !['confirmed','reference','unidentified'].includes(p.match)||!['photo','link'].includes(p.method))throw Error('상품 확인 상태가 올바르지 않아요.');
  const out:ProductEvidence={match:p.match,method:p.method};
  if(p.url)out.url=link(p.url);
  else if(p.match!=='unidentified')throw Error('확인한 상품의 출처가 필요해요.');
  if(p.imageUrl)out.imageUrl=link(p.imageUrl);
  if(p.match==='confirmed'){
    const sizeChart=validChart(p.sizeChart,out.url!);
    if(sizeChart)out.sizeChart=sizeChart;
    if(typeof p.selectedSize==='string' && p.selectedSize.trim() && p.selectedSize.length<=50)out.selectedSize=p.selectedSize;
    for(const k of ['title','sku','variant','currency','colorName'] as const){
      if(p[k]!==undefined){if(typeof p[k]!=='string'||p[k]!.length>180)throw Error('상품 정보가 올바르지 않아요.');out[k]=p[k];}
    }
    if(p.listedPrice!=null && Number.isFinite(p.listedPrice)&&p.listedPrice>=0)out.listedPrice=p.listedPrice;
  }
  return out;
}
