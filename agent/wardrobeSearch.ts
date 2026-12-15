import type {Garment} from '../domain'
import type {WearEntry} from '../styleJournal'
import {matchesGarment} from '../fashionColors'
import {shiftDate} from '../lookEngine'
import {canWear} from '../availability'

function period(q:string,today:string){
  const first=today.slice(0,8)+'01'
  if(/지난달|저번달/.test(q)){
    const end=shiftDate(first,-1)
    return {start:end.slice(0,8)+'01',end,label:Number(end.slice(5,7))+'월'}
  }
  if(q.includes('이번달'))return {start:first,end:today,label:'이번 달'}
  if(q.includes('어제')){
    const date=shiftDate(today,-1)
    return {start:date,end:date,label:'어제'}
  }
  if(/지난주|저번주|이번주/.test(q)){
    const monday=shiftDate(today,-((new Date(today+'T12:00:00').getDay()+6)%7))
    return q.includes('이번주')?{start:monday,end:today,label:'이번 주'}:
      {start:shiftDate(monday,-7),end:shiftDate(monday,-1),label:'지난주'}
  }
  const days=q.match(/최근(\d{1,3})일/)
  if(days&&Number(days[1])>0)return {start:shiftDate(today,1-Number(days[1])),end:today,label:'최근 '+days[1]+'일'}
  if(q.includes('오늘'))return {start:today,end:today,label:'오늘'}
}

const aliases:Record<string,string[]>={
  바지:['바지','팬츠','트라우저','슬랙스','청바지'],청바지:['청바지','데님 팬츠','데님 진'],
  치마:['치마','스커트'],스커트:['치마','스커트'],자켓:['재킷','자켓','블레이저'],
  운동화:['운동화','스니커'],가디건:['가디건','카디건'],줄무늬:['스트라이프','줄무늬'],
}
function has(g:Garment,word:string){
  if((word==='바지'||word==='청바지')&&g.category==='하의'&&/(?:^|\s)진$/.test(g.name))return true
  return (Object.hasOwn(aliases,word)?aliases[word]:[word]).some(term=>matchesGarment(g,term))
}

// Read-only. Leave styling, changes to the current outfit and shopping to their own routes.
export function wardrobeSearch(question:string,items:Garment[],wear:WearEntry[],today:string){
  const q=question.replace(/\s+/g,'')
  if(/날씨|입기좋|등록|취소|수정|추천|골라|어울|바꿔|입을|코디해|일정|예정|상품|구매|위시|여행|저장|삭제|지워|기억|가격|https?:|빼고|제외|말고|안입|못입/.test(q))return
  let range=period(q,today)
  if(!range&&/지난번|저번에/.test(q)){
    const date=wear.reduce((latest,row)=>row.date<=today&&row.date>latest?row.date:latest,'')
    range={start:date,end:date,label:date||'지난번'}
  }
  const past=/입었던|입었|입은|신었던|신은|착용한|착장기록/.test(q)
  const ask=/찾아|찾기|보여|검색|뭐입|뭘입/.test(q)
  if(!ask&&!(range&&past)&&!q.includes("착장기록"))return
  if(range&&!past&&!/지난|저번|어제/.test(q))return
  if(!past&&/코디|착장/.test(q))return
  const term=question.replace(/지난번|저번에|(?:지난|저번|이번)\s*(?:달|주)|최근\s*\d{1,3}\s*일|어제|오늘/g,' ')
    .replace(/(?:내\s*)?옷장(?:에서|에|에는)?|입었던|입었(?:어요|어|지|나요|더라)?|입은|신었던|신은|착용한|착장\s*기록|찾아|찾기|검색|보여/g,' ')
    .replace(/(?:해)?\s*(?:주세요|줄래요|줄래|줘요|줘)|[?.!,]/g,' ')
    .replace(/검은색?|검정색?|까만색?/g,'블랙 ').replace(/하얀색?|흰색?/g,'화이트 ').replace(/남색/g,'네이비 ')
    .trim().split(/\s+/).map(s=>s.replace(/(?:들을|들|을|를)$/,''))
    .filter(s=>s&&!/^(에|에는|동안|내|좀|있는|옷|의류|뭐|뭘|착장|코디|해|다|전부|전체|지금|가능한)$/.test(s))
  const owned=items.filter(g=>!g.ownership||g.ownership==='owned')
  if(!range&&!past&&!q.includes('옷장')&&(!term.length||!term.some(t=>owned.some(g=>has(g,t))||/바지|니트|셔츠|가방|신발|코트|원피스|상의|하의|아우터|재킷|스커트|운동화/.test(t))))return
  const last=new Map<string,string>()
  if(past||range)for(const row of wear){
    if(!row.date||row.date>today||(range&&(row.date<range.start||row.date>range.end)))continue
    for(const id of row.garmentIds)if((last.get(id)??'')<row.date)last.set(id,row.date)
  }
  const found=owned.filter(g=>(!range&&!past||last.has(g.id))&&term.every(t=>has(g,t))&&(!q.includes('지금')||canWear(g)))
    .sort((a,b)=>(last.get(b.id)??'').localeCompare(last.get(a.id)??''))
  const where=range?range.label+' 착용 기록':past?'착용 기록':'내 옷장'
  const answer=found.length?where+'에서 '+found.length+'벌을 찾았어요.'+(found.length>12?' 먼저 12벌을 보여드릴게요.':''):
    where+'에서 조건에 맞는 옷을 찾지 못했어요.'
  return {answer,pairRequest:undefined,ids:found.slice(0,12).map(g=>g.id)}
}
