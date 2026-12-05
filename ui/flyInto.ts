/** Shared-element hand-off: a ghost of `source` arcs into `target` and dissolves there. Resolves when it lands. */
export function flyInto(source:HTMLElement,target:HTMLElement,duration=560):Promise<void>{
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return Promise.resolve();
  const a=source.getBoundingClientRect(),b=target.getBoundingClientRect();
  if(!a.width||!b.width)return Promise.resolve();
  const ghost=source.cloneNode(true) as HTMLElement;
  ghost.setAttribute('aria-hidden','true');ghost.removeAttribute('role');ghost.removeAttribute('aria-label');
  ghost.querySelectorAll('[id],button').forEach(n=>{n.removeAttribute('id');n.setAttribute('tabindex','-1');});
  ghost.classList.add('fly-ghost');
  Object.assign(ghost.style,{position:'fixed',left:a.left+'px',top:a.top+'px',width:a.width+'px',height:a.height+'px',
    margin:'0',maxWidth:'none',zIndex:'90',pointerEvents:'none',transformOrigin:'50% 50%',overflow:'visible'});
  (source.closest('#root')??document.body).append(ghost);
  const dx=b.left+b.width/2-(a.left+a.width/2),dy=b.top+b.height/2-(a.top+a.height/2);
  const s=Math.max(.05,b.width*.8/a.width);
  const flight=ghost.animate([
    {transform:'translate(0,0) scale(1)',opacity:1,filter:'drop-shadow(0 0 0 #0000)'},
    {offset:.22,transform:'translate(0,-10px) scale(.94)',opacity:1,filter:'drop-shadow(0 16px 18px #3a304a33)'},
    {offset:.7,transform:`translate(${dx*.82}px,${dy*.62-34}px) scale(${Math.max(s*2.4,.16)})`,opacity:.9},
    {transform:`translate(${dx}px,${dy}px) scale(${s})`,opacity:0,filter:'drop-shadow(0 2px 3px #3a304a26)'},
  ],{duration,easing:'cubic-bezier(.5,.05,.2,1)'});
  return flight.finished.then(()=>ghost.remove(),()=>ghost.remove());
}
