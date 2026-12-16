import {ProfilePortrait} from './BelloSymbol';
import {Spinner} from './Spinner';
import {Switch as HeadlessSwitch} from '@headlessui/react';
import { forwardRef, type ComponentPropsWithoutRef, type ReactNode } from 'react';
import { motion, type HTMLMotionProps } from 'motion/react';
import { PiCaretDown, PiCaretRight, PiPencilSimple } from 'react-icons/pi';

import {softTransition} from './livingMaterial';
import {tactileMode} from './haptics';
export const interactionSpring = softTransition;
// Press (Motion Subtraction 2026-12): labelled buttons dip by 1.5% over a short tween; icon buttons do not
// shrink at all — their pressed background (CSS :active) is the feedback. No spring for a 90 ms state change.
const pressTween={duration:.09,ease:[.2,0,0,1]} as const;
function pressFor(variant:string){
  if(tactileMode()==='a')return {scale:.97};
  if(variant==='primary'||variant==='secondary')return {scale:.985};
  return undefined;
}
type ButtonProps = ComponentPropsWithoutRef<'button'> & {
  variant?: 'primary' | 'secondary' | 'quiet' | 'custom';
  busy?: boolean;
};
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'quiet', busy, disabled, children, ...props }, ref,
) {
  // A primary button that can be busy morphs in place: the ink shape closes into a circle around the
  // spinner and opens back to the label. The box keeps its size, so nothing around it moves.
  const morph=busy!==undefined&&variant==='primary';
  const content=morph?<><span className="morph-label">{children}</span>{busy&&<Spinner/>}</>:<>{busy && <Spinner/>}{children}</>;
  const state={'data-ui':'button','data-variant':variant,'data-morph':morph||undefined,'aria-busy':busy||props['aria-busy'],disabled:disabled||busy};
  // The wardrobe engine owns the transforms of draggable garments.
  if(variant==='custom')return <button {...props} {...state} ref={ref}>{content}</button>;
  return <motion.button {...props as HTMLMotionProps<'button'>} {...state} ref={ref}
    whileTap={pressFor(variant)} transition={pressTween}>{content}</motion.button>;
});
export const IconButton = forwardRef<HTMLButtonElement, ButtonProps>(function IconButton(
  { variant = 'quiet', type='button', ...props }, ref,
) {
  return <Button {...props} type={type} ref={ref} variant={variant} data-icon-button=""/>;
});
export const TextField = forwardRef<HTMLInputElement, ComponentPropsWithoutRef<'input'>>(function TextField(props,ref) {
  return <input {...props} ref={ref} data-ui="field"/>;
});
export function Slider(props: Omit<ComponentPropsWithoutRef<'input'>,'type'>) {
  return <input {...props} type="range" data-ui="slider"/>;
}
export function Switch({checked,change,label}:{checked:boolean;change:(value:boolean)=>void;label:string}){
  return <HeadlessSwitch checked={checked} onChange={change} aria-label={label} className="ui-switch"><span/></HeadlessSwitch>;
}
export function Toggle(props: ComponentPropsWithoutRef<'input'>) {
  return <input {...props} type="checkbox" data-ui="toggle"/>;
}
export const Disclosure = forwardRef<HTMLDetailsElement, {
  title:ReactNode; children:ReactNode; className?:string; defaultOpen?:boolean;
}>(function Disclosure({title,children,className='',defaultOpen=false}, ref) {
  return <details ref={ref} className={className} data-ui="disclosure" open={defaultOpen || undefined}>
    <summary>{title}<PiCaretDown aria-hidden="true"/></summary>{children}
  </details>;
});
export function ColorSwatch({color,label,selected,onClick}:{
  color:string;label:string;selected:boolean;onClick:()=>void;
}) {
  return <Button type="button" data-ui-swatch="" aria-pressed={selected} aria-label={label} onClick={onClick}>
    <i style={{backgroundColor:color}} aria-hidden="true"/><span>{label}</span>
  </Button>;
}
export function EmptyState({title,children}: {title:string;children?:ReactNode}) {
  return <div className="ui-empty"><p>{title}</p>{children}</div>;
}
export function ProfileHeader({name,photo,edit,children}: {name:string;photo:string;edit:()=>void;children?:ReactNode}) {
  return <Button className="ui-profile profile-hit" aria-label="프로필 편집" onClick={edit}>
    <span className="ui-portrait"><ProfilePortrait photo={photo}/></span>
    <span className="profile-text"><strong>{name.trim()||'크림 니트'}</strong>{children}</span><PiPencilSimple aria-hidden="true"/>
  </Button>;
}
export function ListRow({label,note,icon,open}:{label:string;note?:string;icon?:ReactNode;open:()=>void}){
  return <Button className="settings-link list-row" onClick={open}>{icon}<span>{label}{note&&<small>{note}</small>}</span><PiCaretRight aria-hidden="true"/></Button>;
}
export function PageHeader({children, className=''}:{children:ReactNode;className?:string}) {
  return <header className={className} data-ui="header">{children}</header>;
}
export function Toast({message}:{message:string}) {
  return <div className={'toast'+(message?' visible':'')} role="status" aria-atomic="true">{message}</div>;
}
export {MorphingSegmentedControl as SegmentedControl} from './MorphingSegmentedControl';
export type {Segment} from './MorphingSegmentedControl';
