import type {CSSProperties} from 'react';
import {useScopedState,useStudio} from '../studio';

export function AppAtmosphere() {
  const {selectedIds,stylingGarments}=useStudio();
  const [palette]=useScopedState('look.color','');
  const tone=palette||stylingGarments.find(item=>selectedIds.includes(item.id))?.color;
  return <div className="app-atmosphere" aria-hidden="true"
    style={{'--context-tone':tone||'#94cbcb'} as CSSProperties}/>;
}
