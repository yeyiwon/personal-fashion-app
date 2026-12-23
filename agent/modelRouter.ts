import {
  deviceIntents,
  readLocalIntent,
  type StyleTool,
} from '../stylistActions';
import { occasions, type Conditions } from '../lookEngine';

// A small supervised nearest-neighbour intent model. Examples label intents;
// the model has no access to garment IDs and cannot supply an outfit.
const training = {
  일상: [
    '학교 갈 때 편하게 입고 싶어',
    '동네 산책에 뭘 걸칠까',
    '집 앞 카페에 나갈 차림',
    '친구랑 밥 먹을 때 옷 골라줘',
    '오늘 뭐 입지',
    '내 옷으로 편한 한 벌 골라줘',
  ],
  출근: [
    '회사 회의에 뭘 입을까',
    '고객사 미팅에 어울릴 차림',
    '사무실 가는 날 단정한 옷',
    '면접 보러 갈 때 옷 골라줘',
    '출근길에 입을 옷',
    '거래처 발표 날 깔끔한 복장',
  ],
  데이트: [
    '소개팅 저녁에 입을 옷',
    '데이트할 때 어떤 옷이 좋아',
    '연인이랑 기념일 저녁 차림',
    '좋아하는 사람이랑 만날 때 입을 옷',
  ],
  여행: [
    '여행 갈 때 입기 좋은 옷',
    '주말 나들이 차림',
    '공항 가는 날 편한 옷',
    '출장 짐에 넣을 옷',
    '여행지에서 걸어 다닐 복장',
  ],
  other: [
    '다음 주 기온 알려줘',
    '비가 올까',
    '이 셔츠 가격 비교',
    '오늘 뉴스 알려줘',
    '집에 가는 길 알려줘',
    '음악 추천해 줘',
    '세탁은 어떻게 해',
    '색상 팔레트만 보고 싶어',
    '뭐 먹지',
    '코디는 필요 없어',
  ],
} as const;
type Class = keyof typeof training;
function grams(text: string) {
  const s = text
    .toLowerCase()
    .normalize('NFC')
    .replace(/[^가-힣a-z0-9]/g, '');
  const result = new Set<string>();
  for (let i = 0; i < s.length - 1; i++) {
    result.add(s.slice(i, i + 2));
    if (i + 2 < s.length) result.add(s.slice(i, i + 3));
  }
  return result;
}
const examples = Object.entries(training).flatMap(([label, rows]) =>
  rows.map((row) => ({ label: label as Class, terms: grams(row) })),
);
const df = new Map<string, number>();
for (const { terms } of examples)
  for (const term of terms) df.set(term, (df.get(term) ?? 0) + 1);
const weight = (term: string) =>
  1 + Math.log((examples.length + 1) / (1 + (df.get(term) ?? 0)));
function classify(question: string) {
  const q = grams(question),
    ranked = examples
      .map(({ label, terms }) => {
        let dot = 0,
          queryLength = 0,
          length = 0;
        for (const token of q) {
          const w = weight(token) ** 2;
          queryLength += w;
          if (terms.has(token)) dot += w;
        }
        for (const token of terms) length += weight(token) ** 2;
        return { label, score: dot / Math.sqrt(length * queryLength || 1) };
      })
      .sort((a, b) => b.score - a.score);
  return ranked[0];
}
export async function interpret(
  question: string,
  previous: Conditions,
  useDevice: boolean,
  signal: AbortSignal,
  context?:string,
) {
  const classification = classify(question);
  let tools = readLocalIntent(question);
  const related =
    classification.score >= 0.14 && classification.label !== 'other';
  if (
    related &&
    !tools.includes('outfit') &&
    (!tools.length || /차림|복장|걸칠|꾸며/.test(question))
  )
    tools = [...tools, 'outfit'];
  if (/코디(?:는|가)?\s*(?:필요 없|하지 마)/.test(question))
    tools = tools.filter((k) => k !== 'outfit');
  let model = '기기 내 문장 분류·규칙';
  let modelOccasion: Conditions['occasion'] | undefined;
  if (!useDevice && typeof location !== 'undefined' && ['127.0.0.1','localhost'].includes(location.hostname)) {
    try {
      const response = await fetch('/api/styling-intent', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:question,context}),signal:AbortSignal.any([signal,AbortSignal.timeout(18000)])});
      if (response.ok && response.headers.get('content-type')?.includes('application/json')) {
        const intent = await response.json();
        if (Array.isArray(intent.tools) && intent.tools.length <= 4 && intent.tools.every((t:unknown)=>['outfit','palette','shopping','weather'].includes(String(t)))) {
          tools = intent.tools;
          model = 'Mac 기기 언어 모델';
          const mapped:Record<string,Conditions['occasion']> = {everyday:'일상',work:'출근',date:'데이트',travel:'여행'};
          modelOccasion = mapped[intent.occasion];
        }
      }
    } catch {signal.throwIfAborted();}
  }
  if (useDevice) {
    try {
      tools = await deviceIntents(question, signal,context);
      model = '기기 언어 모델';
    } catch {
      signal.throwIfAborted();
      model = '기기 언어 모델 미응답 · 로컬 문장 분류';
    }
  }
  signal.throwIfAborted();
  const inferred =
    classification.label !== 'other' && related
      ? classification.label
      : previous.occasion;
  const occasion = occasions.find((o) => question.includes(o)) ?? modelOccasion ?? (/포멀|오피스|면접|회의|회사|직장/.test(question)?'출근':inferred);
  let weather = previous.weather;
  if (/비\s*오|비가|눈\s*오|눈이|장마/.test(question)) weather = '비·눈';
  else if (/춥|추운|한파|쌀쌀/.test(question)) weather = '추움';
  else if (/덥|더운|폭염|따뜻/.test(question)) weather = '따뜻함';
  else if (/선선/.test(question)) weather = '선선함';
  return {
    tools: tools as StyleTool[],
    model,
    conditions: { occasion, weather },
  };
}

// Stream only prefixes of verified outfit descriptions. The model cannot add
// garments or change the IDs used to render and apply the recommendation.
export async function streamDescription(question:string,sentences:string[],signal:AbortSignal,show:(value:string)=>void,context?:string){
  signal.throwIfAborted();
  if (!['localhost','127.0.0.1','[::1]'].includes(location.hostname)) return null;
  try{
    const response=await fetch('/api/styling-intent',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({text:question,sentences,context}),signal:AbortSignal.any([signal,AbortSignal.timeout(20000)])});
    if(!response.ok||!response.headers.get('content-type')?.includes('application/x-ndjson')||!response.body)return null;
    const reader=response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer='',answer='',done=false;
    try{
      for(;;){
        const part=await reader.read();
        if(part.done)break;
        buffer+=part.value;
        const lines=buffer.split('\n');buffer=lines.pop()??'';
        for(const line of lines){
          if(!line.trim())continue;
          const packet=JSON.parse(line);
          if(packet.done===true)done=true;
          if(typeof packet.text==='string'){
            const next=packet.text.trim();
            if(next&&sentences.some(sentence=>sentence.startsWith(next))){answer=next;show(next);}
            else if(next){await reader.cancel();return null;}
          }
        }
      }
    }finally{reader.releaseLock();}
    return done&&sentences.includes(answer)?answer:null;
  }catch{signal.throwIfAborted();return null;}
}
