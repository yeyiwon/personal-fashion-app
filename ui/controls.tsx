import {Spinner} from './Spinner';
import {Switch as HeadlessSwitch} from '@headlessui/react';
import { forwardRef, type ComponentPropsWithoutRef, type ReactNode } from 'react';
import { motion, type HTMLMotionProps } from 'motion/react';
import { PiCaretDown, PiCaretRight, PiPencilSimple, PiUser } from 'react-icons/pi';

import {softTransition} from './livingMaterial';
export const interactionSpring = softTransition;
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
    whileTap={{scale:.97}} transition={interactionSpring}>{content}</motion.button>;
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
    <span className="ui-portrait">{photo?<img src={photo} alt=""/>:<PiUser aria-hidden="true" className="default-avatar"/>}</span>
    <span className="profile-text"><strong>{name||'내 프로필'}</strong>{children}</span><PiPencilSimple aria-hidden="true"/>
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
