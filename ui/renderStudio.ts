import {daylight} from './daylight';
import * as T from 'three';
import {clothSurface} from './clothSurface';

export function renderStudio(canvas:HTMLCanvasElement,root:HTMLElement){
  const gl=canvas.getContext('webgl2',{antialias:true,alpha:true,powerPreference:'low-power'});
  if(!gl)return;
  const renderer=new T.WebGLRenderer({canvas,context:gl,antialias:true});
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  renderer.setPixelRatio(Math.min(2,Math.max(1.5,devicePixelRatio)));
  const scene=new T.Scene();

  const camera=new T.OrthographicCamera(-.5,.5,.5,-.5,.01,10);
  camera.position.z=2;
  const sky=new T.HemisphereLight(0xf6f9ff,0xe2dddb,1.52);
  const sun=new T.DirectionalLight(0xfff8f2,1.81);
  sun.position.set(-.98,1.85,3.6);sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-.95,right:.95,top:.95,bottom:-.95,near:.2,far:8});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(1024,1024);sun.shadow.bias=-.00045;sun.shadow.normalBias=.002;sun.shadow.radius=3;
  const rim=new T.DirectionalLight(0xc3d8ff,.84);
  rim.position.set(2,1,-1);
  scene.add(sky,sun,rim);
  const shadows=new T.Mesh(new T.PlaneGeometry(1,1),new T.ShadowMaterial({opacity:.43}));
  shadows.position.z=-.001;shadows.receiveShadow=true;scene.add(shadows);

  const layers=new Map<HTMLElement,ReturnType<typeof clothSurface>&{source:string;}>();
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  let frame=0,previous=0,stopped=false,w=0,h=0,px=0,py=0;
  function kick(){if(!stopped&&!frame)frame=requestAnimationFrame(draw)}
  function draw(now:number){
    frame=0;
    if(!root.isConnected||document.hidden||!canvas.clientWidth||!canvas.clientHeight)return;
    const dt=Math.min(1/30,(now-previous)/1000);previous=now;
    const box=canvas.getBoundingClientRect();
    if(w!==box.width||h!==box.height){
      w=box.width;h=box.height;renderer.setSize(w,h,false);
      shadows.scale.x=w/h;
      camera.left=-w/h/2;camera.right=w/h/2;camera.updateProjectionMatrix();
    }
    const hour=Number(canvas.dataset.hour??12);

    const {sun:level,side,heat}=daylight(hour);
    sun.position.set(2.4*side,1.55,3.8-heat);
    sun.intensity=1.05+level*.62;
    sky.intensity=2.02-level*.44;
    sun.color.set(0xeef2ff).lerp(new T.Color(0xfffdf9),level).lerp(new T.Color(0xffdfbc),heat);
    shadows.material.opacity=.24+level*.12;
    let moving=false;
    const live=new Set<HTMLElement>();
    const buttons=Array.from(root.querySelectorAll<HTMLElement>('.g[data-worn="1"]'));
    const stack:ReturnType<typeof clothSurface>[]=[];
    const order=(b:HTMLElement)=>Number(b.style.zIndex);
    for(const button of buttons.sort((a,b)=>order(a)-order(b))){
      const image=button.querySelector('img');
      if(!image?.complete||!image.naturalWidth)continue;
      const r=image.getBoundingClientRect();if(!r.width||!r.height)continue;
      const category=button.dataset.garmentCategory??'';
      let part=layers.get(button);
      if(part&&part.source!==image.currentSrc){
        scene.remove(part.mesh);part.dispose();layers.delete(button);part=undefined;
      }
      if(!part){
        try{part={...clothSurface(image,category,button.dataset.material||button.getAttribute("aria-label")||""),source:image.currentSrc}}catch{continue}
        scene.add(part.mesh);layers.set(button,part);
      }
      live.add(button);
      const held=button.dataset.held==='1';
      const x=(r.left-box.left+r.width/2-w/2)/h,y=(box.top+h/2-r.top-r.height/2)/h;
      // Reuse the engine's exact pose and scale, not the inflated rotated bounding box.
      const m=new DOMMatrixReadOnly(button.style.transform);
      const scale=Math.hypot(m.a,m.b);
      const width=image.offsetWidth*scale/h,height=image.offsetHeight*scale/h;
      if(width*h<6||height*h<6){live.delete(button);continue}
      part.mesh.rotation.z=-Math.atan2(m.b,m.a);
      part.mesh.position.set(x,y,0);
      part.mesh.scale.set(width,height,Math.min(width,height));
      if(part.step(Math.max(dt,1/240),x,y,held&&!reduce.matches,stack))moving=true;
      stack.push(part);
    }
    for(const [el,part] of layers)if(!live.has(el)){
      scene.remove(part.mesh);part.dispose();layers.delete(el);delete el.dataset.surface;
    }
    try{renderer.render(scene,camera)}catch(error){console.warn(error);fallback();return}
    if(!canvas.hasAttribute("data-ready"))canvas.dataset.ready='';
    for(const el of live)if(!el.dataset.surface)el.dataset.surface='true';
    if(moving)kick();
  }
  function fallback(){
    stopped=true;delete canvas.dataset.ready;
    for(const el of layers.keys())delete el.dataset.surface;
  }
  const press=(e:PointerEvent)=>{
    px=e.clientX;py=e.clientY;
    const el=(e.target as Element).closest<HTMLElement>('.g');
    if(!el)return;
    const rect=el.getBoundingClientRect();layers.get(el)?.grip((px-rect.left)/rect.width,(py-rect.top)/rect.height);kick();
  };
  const changes=new MutationObserver(records=>{
    if(records.some(r=>r.type==='childList'||r.attributeName==='data-hour'||(r.target as Element).closest('.g')))kick();
  });
  changes.observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:['style','data-hour','data-worn','data-held','data-inspected','src']});
  const size=new ResizeObserver(kick);size.observe(canvas);
  root.addEventListener('load',kick,true);root.addEventListener('pointerdown',press,true);
  document.addEventListener('visibilitychange',kick);
  canvas.addEventListener('webglcontextlost',fallback);
  kick();
  return ()=>{
    fallback();cancelAnimationFrame(frame);changes.disconnect();size.disconnect();
    root.removeEventListener('load',kick,true);root.removeEventListener('pointerdown',press,true);
    document.removeEventListener('visibilitychange',kick);canvas.removeEventListener('webglcontextlost',fallback);
    layers.forEach(p=>p.dispose());
    shadows.geometry.dispose();shadows.material.dispose();sun.shadow.dispose();renderer.dispose();
  };
}
