// Living optical material: a surface answers only while it is touched.
// One delegated listener writes the contact point as CSS variables (no animation loop, no React state).
// CSS turns that point into a specular highlight, a slight compression and a light pool under the surface.

const SURFACES='.adaptive-dock,.agent-composer,.garment-tools,.pocket-surface,.context-entry,[data-optic]';

export type OpticsMode='a'|'b'|'c';

/** Dev comparison only: ?optics=a (before) · b (CSS optical) · c (b + SVG backdrop refraction, Chromium). */
export function opticsMode():OpticsMode{
  try{
    const asked=new URLSearchParams(location.search).get('optics');
    if(asked==='a'||asked==='b'||asked==='c'){sessionStorage.setItem('bello.optics',asked);return asked;}
    const kept=sessionStorage.getItem('bello.optics');
    if(kept==='a'||kept==='b'||kept==='c')return kept;
  }catch{/* storage unavailable */}
  return 'b';
}

export function installLivingOptics(){
  if(typeof document==='undefined')return ()=>{};
  const root=document.documentElement;
  root.dataset.optics=opticsMode();
  let active:HTMLElement|null=null;
  const release=()=>{if(active){delete active.dataset.touch;active=null;}};
  function press(event:PointerEvent){
    if(!event.isPrimary)return;
    const surface=event.target instanceof Element?event.target.closest<HTMLElement>(SURFACES):null;
    if(!surface)return;
    const box=surface.getBoundingClientRect();
    if(!box.width||!box.height)return;
    release();
    surface.style.setProperty('--optic-x',((event.clientX-box.left)/box.width*100).toFixed(1)+'%');
    surface.style.setProperty('--optic-y',((event.clientY-box.top)/box.height*100).toFixed(1)+'%');
    surface.dataset.touch='';
    active=surface;
  }
  document.addEventListener('pointerdown',press,{passive:true,capture:true});
  document.addEventListener('pointerup',release,{passive:true,capture:true});
  document.addEventListener('pointercancel',release,{passive:true,capture:true});
  window.addEventListener('blur',release);
  return ()=>{
    document.removeEventListener('pointerdown',press,{capture:true});
    document.removeEventListener('pointerup',release,{capture:true});
    document.removeEventListener('pointercancel',release,{capture:true});
    window.removeEventListener('blur',release);
  };
}
