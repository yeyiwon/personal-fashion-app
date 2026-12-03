import {useId} from 'react';

export function BodyGuide({guides=true}:{guides?:boolean}){
  const id=useId().replaceAll(':',''),shade='url(#'+id+')';
  return <svg className="body-guide" viewBox="0 0 132 252" aria-hidden="true">
    <defs><linearGradient id={id} x1="0" x2="1" y1=".2" y2=".35" gradientUnits="objectBoundingBox">
      <stop stopColor="#beb3a8"/><stop offset=".24" stopColor="#ede7df"/><stop offset=".51" stopColor="#fffdf8"/><stop offset=".8" stopColor="#e2d9cf"/><stop offset="1" stopColor="#b6a99d"/>
    </linearGradient></defs>
    {guides&&<path d="M8 26H121 M8 64H121 M8 104H121 M8 132H121 M8 180H121 M8 232H121" stroke="#cec5bb" strokeDasharray="4 5" strokeWidth=".8"/>}
    <ellipse cx="66" cy="238" rx="23" ry="2" fill="#988d83" opacity=".16"/>
    <g fill={shade} stroke="#9d9085" strokeWidth=".8" strokeLinejoin="round">
      <path d="M59 39 L59 47 Q57 51 45 54 Q38 56 36 69 L33 95 L26 121 L23 135 Q22 140 25 140 L29 131 Q28 138 31 136 L35 124 L41 100 L46 79 Q46 91 50 101 Q52 107 48 118 Q43 132 47 154 L53 185 L54 212 L55 226 Q54 231 51 234 Q50 238 60 236 Q63 235 63 230 L65 206 L64 185 L66 151 L68 185 L67 207 L69 231 Q69 237 76 237 Q83 237 81 234 L77 227 L78 211 L79 185 L85 153 Q89 132 84 118 Q80 108 82 101 Q87 87 86 79 L91 99 L98 124 L102 135 Q105 139 103 130 L107 139 Q110 141 109 135 L105 119 L99 94 L96 69 Q95 57 88 55 Q76 52 73 47 L73 39Z"/>
      <path d="M54 25 Q53 11 65 10 Q78 9 78 24 L76 34 Q74 42 66 44 Q59 43 55 34Z"/>
    </g>
    <path d="M50 63 Q56 58 63 61 M69 61 Q77 58 83 63 M52 108 Q65 113 79 108" fill="none" stroke="#a99b91" opacity=".4" strokeWidth=".8"/>
  </svg>;
}
