// BELLO approved v27 geometry. No dependencies.
export const settings = Object.freeze({spacing:1, mouthheight:9, lift:5, spread:52, duration:0.8});
// Source choreography holds for 320 ms, recomposes, then performs the 1280 ms gesture.
const hold = 320;
const recomposeEnd = hold + 1000 * settings.duration;
export const duration = recomposeEnd + 1280;
export const gestureStart = recomposeEnd + 100;
const clamp=x=>Math.max(0,Math.min(1,x)),mix=(a,b,t)=>a+(b-a)*t,ease=x=>x*x*x*(x*(x*6-15)+10),rad=x=>x*Math.PI/180;
const phase=(t,a,b)=>ease(clamp((t-a)/(b-a)));
function pose(ms) {
 const elapsed = Math.max(0, Math.min(duration, ms));
 const t = elapsed <= hold ? .14 * elapsed / hold
   : elapsed <= recomposeEnd ? .14 + .58 * (elapsed - hold) / (recomposeEnd - hold)
   : .72 + (elapsed - recomposeEnd) / 1000;
 const {spacing:g,mouthheight,lift,spread}=settings;
 const s=phase(t,.14,.72),sep=Math.sin(Math.PI*s)*spread/100,touch=phase(t,.82,1.04),up=phase(t,1.04,1.24),down=phase(t,1.24,1.48),grin=phase(t,1.49,1.85),gy=103-lift*(up-down),lx=131,rx=189;
 const startX=160-(142+4*g)/2,bx=startX+17,ex=startX+56+g,l1=startX+85+2*g,l2=startX+101+3*g,ox=startX+130+4*g;
 const word=[[bx,126],[ox,126],[startX,116,90,54],[l1,116,90,54],[l2,116,90,54],[ex,126,0,34]],target=[[lx,gy],[rx,gy],[102,gy-5,25,15],[218,gy-5,-25,15],[0,0,53,22],[160,gy,0,14]],offsets=[[-17,-8],[18,7],[-15,-27],[14,-23],[22,30],[0,29]];
 const v=word.map((p,i)=>p.map((n,j)=>mix(n,target[i][j],s)+(j<2?offsets[i][j]*sep:0)));
 const ellipse=(x,y,r,w)=>({cx:x,cy:y,rx:r,ry:r,"stroke-width":w});
 const seg=(x,y,X,Y,w)=>({d:`M${x} ${y}L${X} ${Y}`,"stroke-width":w});
 const line=([x,y,a,l],w)=>{const dx=Math.cos(rad(a))*l/2,dy=Math.sin(rad(a))*l/2;return seg(x-dx,y-dy,x+dx,y+dy,w)};
 const gap=5*(1-touch),hx=rx+19+gap*.7,hy=gy+12.32+gap*.72,angle=mix(62,53,touch),len=22;
 const hand=seg(mix(l2,hx,s)+22*sep,mix(89,hy,s)+30*sep,mix(l2,hx+Math.cos(rad(angle))*len,s)+22*sep,mix(143,hy+Math.sin(rad(angle))*len,s)+30*sep,mix(8,6.208,s));
 const sweep=mix(315,42+36.48*grin,s),mid=mix(202.5,90+15*grin,s),r=mix(17,25,s),cx=mix(ex,160+2*grin,s),cy=mix(126,132-mouthheight-2*grin,s)+19*sep,a=rad(mid-sweep/2),b=rad(mid+sweep/2);
 const mouth={d:`M${cx+r*Math.cos(a)} ${cy+r*Math.sin(a)}A${r} ${r} 0 ${sweep>180?1:0} 1 ${cx+r*Math.cos(b)} ${cy+r*Math.sin(b)}`,"stroke-width":mix(8,6.432,s)};
 const q=clamp((t-1.28)/.22),opacity=q>0&&q<1?Math.sin(q*Math.PI)*.95:0;
 const strokes=[ellipse(...v[0],mix(17,22,s),8),ellipse(...v[1],mix(17,22,s),8),
   line(v[2],mix(8,6.768,s)),line(v[3],mix(8,6.768,s)),hand,line(v[5],mix(8,7.104,s)),mouth];
 return {strokes,gy,rotation:`rotate(${-5*grin} 160 125)`,reflectionX:mix(135,275,q),opacity};
}

// Both the archived SVGs and the live player use this exact geometry.
export function frame(ms,id='bello',ink='#242628'){
 const {strokes,gy,rotation,reflectionX,opacity}=pose(ms);
 const marks=strokes.map((attrs,i)=>`<${i<2?'ellipse':'path'} ${Object.entries(attrs).map(([key,value])=>`${key}="${value}"`).join(' ')}/>`).join('');
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 235" role="img" aria-label="BELLO"><defs><linearGradient id="${id}-opal"><stop offset="0" stop-color="#9ebccf" stop-opacity="0"/><stop offset=".24" stop-color="#a7d4df" stop-opacity=".8"/><stop offset=".48" stop-color="#fff"/><stop offset=".63" stop-color="#e1cce9"/><stop offset=".81" stop-color="#c2e2d8" stop-opacity=".65"/><stop offset="1" stop-color="#a8c6d8" stop-opacity="0"/></linearGradient><clipPath id="${id}-mask"><ellipse cx="131" cy="${gy}" rx="18" ry="18"/><ellipse cx="189" cy="${gy}" rx="18" ry="18"/></clipPath></defs><g stroke="${ink}" fill="none" stroke-linecap="round" stroke-linejoin="round" transform="${rotation}">${marks}<g clip-path="url(#${id}-mask)" stroke="none"><rect x="${reflectionX}" y="45" height="120" width="32" fill="url(#${id}-opal)" transform="skewX(-23)" opacity="${opacity}"/></g></g></svg>`;
}

// Bind once so the same seven SVG elements travel from the wordmark to the symbol.
export function bindPlayer(svg) {
 const group=svg.querySelector('svg > g');
 const strokes=Array.from(group.children).slice(0,7);
 const masks=svg.querySelectorAll('clipPath ellipse');
 const glint=group.querySelector('rect');
 return ms=>{
   const p=pose(ms);
   p.strokes.forEach((attrs,i)=>{
     for(const [name,value] of Object.entries(attrs)) strokes[i].setAttribute(name,String(value));
   });
   group.setAttribute('transform',p.rotation);
   masks.forEach(lens=>lens.setAttribute('cy',String(p.gy)));
   glint.setAttribute('x',String(p.reflectionX));
   glint.setAttribute('opacity',String(p.opacity));
 };
}
