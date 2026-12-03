import {useId} from 'react';

// The light is a broad architectural opening. All reflections belong to the
// walls and floor; garments are rendered in an independent foreground layer.
export const atmosphericPreset={scene:'Aqua Architecture',light:.8,depth:.75,reflection:.95,waterCaustics:false,waterRipple:false} as const;
export default function AtmosphericSpace(){
  const id=useId().replace(/:/g,''),paint=(name:string)=>'url(#'+id+name+')';
  const {light,depth,reflection}=atmosphericPreset;
  return <svg className="atmospheric-space" data-scene={atmosphericPreset.scene} aria-hidden="true" focusable="false" viewBox="0 0 440 490" preserveAspectRatio="none">
    <defs>
      <linearGradient id={id+'shell'} x1="0" y1=".7" x2="1" y2=".1" gradientUnits="objectBoundingBox"><stop stopColor="#bed6d5"/><stop offset=".32" stopColor="#edf4f1"/><stop offset=".72" stopColor="#fbfcf8"/><stop offset="1" stopColor="#d2e4e2"/></linearGradient>
      <linearGradient id={id+'vault'} x1="0" x2="1" y1=".22" y2=".85" gradientUnits="objectBoundingBox"><stop stopColor="#b1ced0"/><stop offset=".57" stopColor="#e0ece9"/><stop offset=".85" stopColor="#fcfdf8"/><stop offset="1" stopColor="#c1d9d7"/></linearGradient>
      <linearGradient id={id+'floor'} x2=".22" y2="1" gradientUnits="objectBoundingBox"><stop stopColor="#d2e0dc"/><stop offset=".38" stopColor="#e9efea"/><stop offset="1" stopColor="#fafaf4"/></linearGradient>
      <linearGradient id={id+'glass'}><stop stopColor="#fff" stopOpacity=".14"/><stop offset=".65" stopColor="#fff" stopOpacity=".58"/><stop offset=".88" stopColor="#9ebcbd" stopOpacity=".34"/><stop offset="1" stopColor="#fff" stopOpacity={light}/></linearGradient>
      <linearGradient id={id+'seam'}><stop stopColor="#fff" stopOpacity="0"/><stop offset=".7" stopColor="#fff"/><stop offset="1" stopColor="#fff" stopOpacity=".15"/></linearGradient>
    </defs>
    <rect width="440" height="490" fill={paint('shell')}/>
    <path d="M0 0H440V27C344 15 265 22 198 48C109 83 66 151 58 230L50 354L0 402Z" fill={paint('vault')} opacity={depth}/>
    <path d="M0 7L0 297C11 260 14 202 34 151C62 76 124 25 205 0H85Z" fill={paint('glass')} opacity={reflection}/>
    <path transform={'translate(0 '+Math.round(20*(1-depth))+')'} d="M0 394C45 371 75 351 128 343C207 332 326 341 440 307V490H0Z" fill={paint('floor')}/>
    <path d="M392 0H440V308L399 320C422 270 417 202 418 130C418 78 411 31 392 0Z" fill={paint('glass')} opacity={reflection}/>
    <path d="M3 384C63 355 79 346 151 338M54 235C63 125 113 67 203 37C269 15 343 15 422 24" fill="none" stroke={paint('seam')} strokeWidth="1.8" opacity={light}/>
    <path d="M360 330L395 322L440 365V388Z" fill={paint('seam')} opacity={.16*reflection}/>
  </svg>;
}
