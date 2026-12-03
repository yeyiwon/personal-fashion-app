import {PaintField} from './PaintField';
import {PiCaretRight} from 'react-icons/pi';
import {Button} from './controls';
import type {Garment} from '../domain';
import {fashionColor} from '../fashionColors';

export function LookPalette({items,open}:{items:Garment[];open:()=>void}) {
  const tones = items.flatMap(g=>/^#[a-f\d]{6}$/i.test(g.color)?[{...fashionColor(g.color,g),color:g.color}]:[]);
  const colors=tones.filter((tone,i)=>tones.findIndex(t=>t.name===tone.name)===i).slice(0,5);
  if(!colors.length)return null;
  return <Button variant="custom" type="button" className="look-palette" aria-label="오늘의 컬러 팔레트 열기" onClick={open}>
    <span className="palette-caption">오늘의 컬러 팔레트 <PiCaretRight/></span>
    <span className="look-palette-body"><span className="paint-samples"><PaintField colors={colors.map(t=>t.color)} preset="home"/></span>
    <span className="look-tone-names"><span aria-hidden="true">{colors.map(t=><i key={t.name} style={{background:t.color}}/>)}</span>
    {colors.map(t=>t.name).join(' · ')}</span></span>
  </Button>;
}
