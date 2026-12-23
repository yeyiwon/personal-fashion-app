import type {Category} from '../domain'
import model from './outlineModel.json'
import {predictKinds} from './kindModel'
import {fabricPattern,outline,type Bounds} from './garmentFeatures'

type Shape=NonNullable<ReturnType<typeof outline>>
export function predictShape(shape:Shape,examples=model){
  const scores=examples.map(row=>{
    const distance=24*Math.abs(Math.log(row.ratio/shape.ratio))+
      row.cells.reduce((s,n,i)=>s+Math.abs(n-shape.cells[i]),0)/64
    return {category:row.category as Category,distance}
  }).sort((a,b)=>a.distance-b.distance)
  const best=scores[0]
  if(!best||best.distance>14)return
  const rival=scores.find(s=>s.category!==best.category)
  if(rival&&rival.distance-best.distance<4)return
  return best.category
}

export function photoTraits(data:Uint8ClampedArray,w:number,box:Bounds){
  const shape=outline(data,w,box)
  if(!shape)return {}
  const category=predictShape(shape)
  const pattern=fabricPattern(data,w,box)
  return {kinds:predictKinds(data,w,box),category,pattern,design:designFromShape(shape,category)}
}

export function designFromShape(shape:Shape,category?:Category){
  if(category!=='하의'&&category!=='원피스')return
  const span=(r:number)=>shape.cells.slice(8*r,8*r+8).reduce((s,x)=>s+x,0)
  if(span(6)>span(3)*1.25&&span(6)>550&&span(5)>span(3))return 'A라인'
  const widths=[2,3,4,5,6].map(span)
  if(category==='하의'&&shape.ratio<.7&&Math.min(...widths)>550&&
     Math.max(...widths)/Math.min(...widths)<1.15)return '일자형'
}
