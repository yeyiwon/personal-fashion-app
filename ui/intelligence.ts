// Intelligence Atmosphere: the material reflects only work that is actually happening.
// Sources report their own phase (a model download with real bytes, an inference in a worker, an answer
// being written). Nothing here invents progress, and nothing loops: CSS reacts to a single attribute
// on <html>, and "done" is a one-time state that clears itself.

export type IntelligencePhase='preparing'|'thinking'|'responding';
type Shown=IntelligencePhase|'done'|'error'|'idle';

const active=new Map<string,IntelligencePhase>();
const rank:Record<IntelligencePhase,number>={preparing:1,thinking:2,responding:3};
let settle:ReturnType<typeof setTimeout>|undefined;

function show(phase:Shown){
  const root=typeof document==='undefined'?null:document.documentElement;
  if(!root?.dataset)return;
  // Writing the same value still invalidates style on <html>; progress events arrive many times a second.
  if((root.dataset.intelligence??'idle')===phase)return;
  if(phase==='idle')delete root.dataset.intelligence;else root.dataset.intelligence=phase;
}
function current():IntelligencePhase|null{
  let best:IntelligencePhase|null=null;
  for(const phase of active.values())if(!best||rank[phase]>rank[best])best=phase;
  return best;
}

/** Report or update a running activity. */
export function setActivity(id:string,phase:IntelligencePhase){
  clearTimeout(settle);
  active.set(id,phase);
  show(current()!);
}

/** End an activity. 'done' and 'error' are shown once, briefly, only if nothing else is still running. */
export function endActivity(id:string,result:'done'|'error'|'cancelled'='done'){
  if(!active.delete(id))return;
  const next=current();
  clearTimeout(settle);
  if(next){show(next);return;}
  // A cancelled request is often replaced by the next one at once; hold the light briefly so it does not blink.
  if(result==='cancelled'){settle=setTimeout(()=>show('idle'),450);return;}
  show(result);
  settle=setTimeout(()=>show('idle'),result==='error'?1600:900);
}

export function intelligenceSnapshot(){return {active:Object.fromEntries(active),shown:typeof document==='undefined'?null:document.documentElement?.dataset?.intelligence??'idle'};}
