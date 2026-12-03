import type { CSSProperties } from 'react';

export const directions = [
  {id:'A',name:'Living Pearl',ko:'빛과 물성'},
  {id:'B',name:'Atmospheric Studio',ko:'확산과 깊이'},
  {id:'C',name:'Editorial Spatial',ko:'화보와 여백'},
] as const;
export type Direction = typeof directions[number]['id'];
export const controls = [
  ['ambient','빛의 강도',38], ['diffusion','색상 확산',52], ['depth','공간 깊이',100],
  ['speed','움직임 속도',37], ['layers','레이어 간격',52], ['shadow','그림자',40],
  ['boundary','표면 경계',15], ['reflection','반사',26], ['refraction','굴절',30], ['elastic','터치 탄성',34],
] as const;
export type Knob = typeof controls[number][0];
export const materials = ['Ocean','Pearl','Matte'] as const;
export type Material = typeof materials[number];
export interface Tuning {values:Record<Knob,number>;material:Material;renderer:'CSS'|'Canvas'}
export const defaults:Tuning={values:Object.fromEntries(controls.map(([key,,value])=>[key,value])) as Record<Knob,number>,material:'Ocean',renderer:'CSS'};
export function initialTuning():Tuning {
  try {
    const saved=JSON.parse(localStorage.getItem('bello.spatial.tuning.v1')??'null');
    if(!saved || !materials.includes(saved.material)) return defaults;
    const values={...defaults.values};
    for(const [key] of controls) if(Number.isFinite(saved.values?.[key]))values[key]=Math.round(Math.min(100,Math.max(0,saved.values[key])));
    return {values,material:saved.material,renderer:saved.renderer==='Canvas'?'Canvas':'CSS'};
  } catch { return defaults; }
}
export function tokens({values:v,material}:Tuning):CSSProperties {
  return {'--light':v.ambient/100,'--diffuse':v.diffusion/100,'--depth':v.depth/100,'--layers':v.layers/100,
    '--shadow':v.shadow/100,'--edge':v.boundary/100,'--reflection':v.reflection/100,'--refract':v.refraction/100,
    '--period':(65-v.speed*.52)+'s','--press':1-v.elastic*.00065,'--optics':material==='Matte'?'0px':(v.refraction*(material==='Ocean'?.16:.08))+'px',
    '--tint':material==='Ocean'?'101,164,165':material==='Pearl'?'176,162,151':'155,162,155',
    '--surface-opacity':material==='Matte'?.87:material==='Pearl'?.66:.45,
  } as CSSProperties;
}
