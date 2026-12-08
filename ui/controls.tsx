import {ProfilePortrait} from './BelloSymbol';
import {Spinner} from './Spinner';
import {Switch as HeadlessSwitch} from '@headlessui/react';
import { forwardRef, type ComponentPropsWithoutRef, type ReactNode } from 'react';
import { motion, type HTMLMotionProps } from 'motion/react';
import { PiCaretDown, PiCaretRight, PiPencilSimple } from 'react-icons/pi';

import {softTransition} from './livingMaterial';
import {tactileMode} from './haptics';
export const interactionSpring = softTransition;
// STEP 08 Optical Press: each role presses differently (research start values: scale .98–.99, depth .5–1.5px,
// press 60–90ms, release 120–200ms). ?tactile=a restores the previous single .97 scale for comparison.
const pressSpring={type:'spring',stiffness:560,damping:38,mass:.8} as const;
function pressFor(variant:string){
  if(tactileMode()==='a')return {scale:.97};
  if(variant==='primary')return {scale:.988,y:1};       // Ink: settles down and in
  if(variant==='secondary')return {scale:.985};
  return {scale:.97};                                    // quiet icon buttons keep the approved press
}
type ButtonProps = ComponentPropsWithoutRef<'button'> & {
  variant?: 'primary' | 'secondary' | 'quiet' | 'custom';
  busy?: boolean;
};
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'quiet', busy, disabled, children, ...props }, ref,
) {
  const content=<>{busy && <Spinner/>}{children}</>;
  const state={'data-ui':'button','data-variant':variant,'aria-busy':busy||props['aria-busy'],disabled:disabled||busy};
  // The wardrobe engine owns the transforms of draggable garments.
  if(variant==='custom')return <button {...props} {...state} ref={ref}>{content}</button>;
  return <motion.button {...props as HTMLMotionProps<'button'>} {...state} ref={ref}
    whileTap={pressFor(variant)} transition={pressSpring}>{content}</motion.button>;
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
