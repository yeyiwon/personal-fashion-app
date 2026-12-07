import {swatches} from '../fashionColors';

const fashionWords = [...swatches.map(s=>s.name),'검정','검은색','흰색','파란색','미니멀','클래식','캐주얼','스트리트','스포티','빈티지','스타일','실루엣','핏','색상','계열','색감',
  '와이드','오버핏','오버사이즈','슬림','크롭','레귤러','레이어링','팬츠','바지','스커트','원피스','니트','셔츠','재킷','코트','데님','청바지','스니커즈','로퍼','부츠','가방'];
export function declaredTastes(message:string) {
  return message.split(/(?<=[.!?。！？])\s*|\n/).map(s=>s.trim()).filter(s=>{
    if (!s||s.length>200||/[?？]|(?:너|친구|가족|엄마|아빠|부모님|동생|언니|누나|형|오빠|동료|그녀|그 사람|그분)(?:은|는|가|이|께서)|오늘|이번|내일|지 말|저장하지|기억하지/.test(s)) return false;
    return fashionWords.some(word=>s.includes(word)) &&
      /(?:좋아해|선호해|싫어해|안 좋아해|좋아하지 않아|선호하지 않아|즐겨 입어)(?:요)?[.!。！]?$/.test(s);
  }).map(s=>s.replace(/[.!。！]$/,''));
}

export function stylingMemories(notes:string[]) {
  return notes.slice(-12).flatMap(note=>{
    const terms:string[]=note.match(/오버핏|레귤러핏|슬림핏|크롭|와이드|미니멀|캐주얼|클래식|짧은 상의|긴 상의|레이어링/g)??[];
    const color=swatches.find(s=>note.includes(s.name));
    if(color)terms.push(color.name);
    return terms.length?[{terms:[...new Set(terms)],avoid:/싫|않|피하|제외|추천하지|안\s*좋/.test(note)}]:[];
  });
}
