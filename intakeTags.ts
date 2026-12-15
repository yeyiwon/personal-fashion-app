import type {Garment,GarmentDraft} from './domain'
import {categoryFromText} from './localVision'
import {swatches} from './fashionColors'

const clean=(text:string)=>text.normalize('NFKC').toLowerCase().replace(/[_-]+/g,' ').trim().replace(/\s+/g,' ')
const fabrics=new Map(Object.entries({
  면:'면',코튼:'코튼',cotton:'코튼',울:'울',wool:'울',린넨:'린넨',리넨:'리넨',linen:'리넨',
  캐시미어:'캐시미어',cashmere:'캐시미어',데님:'데님',denim:'데님',나일론:'나일론',nylon:'나일론',
  실크:'실크',silk:'실크',폴리에스터:'폴리에스터',polyester:'폴리에스터',가죽:'가죽',leather:'가죽'
}))
function unique<T>(values:T[]){
  return values.length&&values.every(v=>v===values[0])?values[0]:undefined
}
function attributes(name:string){
  const words=name.split(' ')
  const materials=words.flatMap(w=>fabrics.get(w)??[])
  const material=/느낌|스타일|터치|라이크|인조|비건|페이크|혼방|%|faux|vegan|blend|like/.test(name)?undefined:unique(materials)
  const seasons=['봄','여름','가을','겨울'].filter(s=>words.some(w=>w===s||w===s+'용'||w===s+'옷'))
  const season=words.includes('사계절')?'사계절':seasons.join(' · ')||undefined
  const colors=swatches.filter(s=>(' '+name+' ').includes(' '+s.name+' '))
  const color=unique(colors.filter(c=>!colors.some(other=>other!==c&&other.name.endsWith(' '+c.name))).map(c=>c.hex))
  return {material,season,color}
}

type Fields={category:boolean;color:boolean;material:boolean;season:boolean}
export function intakeTags(raw:GarmentDraft,owned:readonly Garment[],fixed:Fields){
  const name=clean(raw.name)
  const text=attributes(name)
  // Derive corrections from current records only. No extra history survives deletion.
  const comparable=name.replace(/\s/g,'').length>=4&&!/^(?:img|dsc|pxl|image|photo|옷장|촬영|사진|스캔|새로운 옷|첨부한 상품 사진)(?:\s*\d.*)?$/.test(name)
  const matches=comparable?owned.filter(g=>(!g.ownership||g.ownership==='owned')&&clean(g.name)===name&&
    (!raw.brand||!g.brand||clean(raw.brand)===clean(g.brand))):[]
  const last=name.split(' ').at(-1)??''
  const category=fixed.category?raw.category:unique(matches.map(g=>g.category))??categoryFromText(last)??categoryFromText(name)
  const peers=matches.filter(g=>g.category===(category??raw.category))
  const draft={...raw,category:category??raw.category}
  const hints:string[]=[]
  if(!fixed.category&&category)hints.push(category)
  if(!fixed.material&&!raw.material){
    const material=unique(peers.map(g=>g.material))??text.material
    if(material){draft.material=material;hints.push(material)}
  }
  if(!fixed.season&&!raw.season){
    const season=unique(peers.map(g=>g.season))??text.season
    if(season){draft.season=season;hints.push(season)}
  }
  if(!fixed.color&&(!raw.product||raw.product.match==='unidentified')){
    const corrected=unique(peers.map(g=>g.colorLocked?g.color:undefined))
    const near=corrected&&raw.color&&[1,3,5].every(i=>Math.abs(parseInt(corrected.slice(i,i+2),16)-parseInt(raw.color!.slice(i,i+2),16))<=24)
    const color=raw.color?(near?corrected:undefined):corrected??text.color
    if(color){
      draft.color=color
      if(raw.palette?.length)draft.palette=[{...raw.palette[0],hex:color},...raw.palette.slice(1)]
      hints.push(swatches.find(s=>s.hex===color)?.name??'대표색')
    }
  }
  return {draft,category,hints}
}
