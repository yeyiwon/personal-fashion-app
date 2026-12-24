import {useSwipeDismiss} from './useSwipeDismiss';
import {DISMISS} from './motionTokens';
import {useSheetMorph} from './sheetMorph';
import {sheetResizeTransition,surfaceSpring} from './livingMaterial';
import {MorphingSegmentedControl} from './MorphingSegmentedControl';
import {createContext,useContext,Children,isValidElement,useRef,useState,useEffect,useLayoutEffect,type ReactNode,type ReactElement,type CSSProperties} from 'react';
import {Listbox,ListboxButton,ListboxOptions,ListboxOption,Combobox as HeadlessCombo,ComboboxInput,ComboboxButton,ComboboxOptions,ComboboxOption,Menu,MenuButton,MenuItems,MenuItem,Popover as HPopover,PopoverButton,PopoverPanel,TabGroup,TabPanels,TabPanel,Dialog as HDialog,DialogPanel,DialogTitle,DialogBackdrop } from '@headlessui/react';
import {PiCaretLeft,PiCaretDown,PiCheck,PiX} from 'react-icons/pi';
import {motion, useReducedMotion,useDragControls} from 'motion/react';
import {IconButton} from './controls';

type OptionProps={value?:string|number;disabled?:boolean;children?:ReactNode};
function textOf(node:ReactNode):string {
  return Children.toArray(node).map(part=>isValidElement<OptionProps>(part)?textOf(part.props.children):String(part)).join('');
}
type Choice={value:string;label:string;disabled?:boolean;preview?:ReactNode};
type SelectProps={leading?:ReactNode;value:string;onValueChange:(value:string)=>void;children:ReactNode;disabled?:boolean;required?:boolean;'aria-label'?:string;name?:string;id?:string;className?:string};
const InSheet=createContext(false);
const anchor={to:'bottom start',gap:5,padding:10} as const;
export function Select({value,onValueChange,leading,children,required,disabled,name,id,className,'aria-label':label}:SelectProps) {
  const options=Children.toArray(children).filter((c):c is ReactElement<OptionProps>=>isValidElement(c)&&c.type==='option').map(c=>({
    label:textOf(c.props.children).trim(),value:String(c.props.value??textOf(c.props.children).trim()),disabled:c.props.disabled,
  }));
  const selected=options.find(o=>o.value===value);
  const [searching,setSearching]=useState(false),[query,setQuery]=useState('');
  const insideSheet=useContext(InSheet);
  if(options.length>10&&insideSheet)return <Combobox inline options={options} value={value} change={onValueChange} label={label||'항목 선택'} name={name} disabled={disabled} id={id}/>;
  if(options.length>10)return <div className="elastic-select">
    {name&&<input type="hidden" name={name} value={value}/>}
    <button id={id} type="button" className={'ui-select '+(className||'')} aria-label={label} aria-haspopup="dialog" aria-expanded={searching} disabled={disabled} onClick={()=>{setQuery('');setSearching(true);}}>{leading}<span>{selected?.label||'선택'}</span><PiCaretDown/></button>
    {searching&&<BottomSheet title={label||'항목 선택'} onClose={()=>setSearching(false)}><input className="select-query" aria-label="선택지 검색" placeholder="선택지 검색" value={query} onChange={e=>setQuery(e.target.value)}/><div className="select-results">{options.filter(o=>o.label.toLowerCase().includes(query.trim().toLowerCase())).map(o=><button type="button" key={o.value} aria-pressed={value===o.value} disabled={o.disabled} onClick={()=>{onValueChange(o.value);setSearching(false);}}>{o.label}{value===o.value&&<PiCheck/>}</button>)}</div></BottomSheet>}
  </div>;
  return <Listbox as="div" className="elastic-select" value={value} onChange={onValueChange} disabled={disabled} name={name}>
    <ListboxButton id={id} className={'ui-select '+(className||'')} aria-label={label} aria-invalid={required&&!value||undefined}>
      {leading}<span>{selected?.label||'선택'}</span><PiCaretDown aria-hidden="true"/>
    </ListboxButton>
    <ListboxOptions modal={false} transition className="elastic-select-options" aria-label={label}>
      {options.map(o=><ListboxOption key={o.value} value={o.value} disabled={o.disabled} className="ui-option">
        {o.label}{o.value===value && <PiCheck aria-hidden="true"/>}
      </ListboxOption>)}
    </ListboxOptions>
  </Listbox>;
}
export function Combobox({options,value,change,label,inline=false,name,disabled,id}:{options:Choice[];value:string;change:(v:string)=>void;label:string;inline?:boolean;name?:string;disabled?:boolean;id?:string}) {
  const [query,setQuery]=useState('');
  const filtered=options.filter(o=>o.label.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  return <HeadlessCombo name={name} disabled={disabled} value={value} onClose={()=>setQuery('')} onChange={(v:string|null)=>{if(v)change(v);}} immediate>
    <div className="ui-combo"><ComboboxInput id={id} aria-label={label} placeholder={label} autoComplete="off"
      displayValue={(v:string)=>options.find(o=>o.value===v)?.label||''} onChange={e=>setQuery(e.target.value)}/>
      <ComboboxButton aria-label={label+' 목록'}><PiCaretDown/></ComboboxButton></div>
    <ComboboxOptions modal={false} transition anchor={inline?undefined:anchor} className={inline?"elastic-select-options":"ui-options"} aria-label={label}>
      {filtered.map(o=><ComboboxOption key={o.value} value={o.value} disabled={o.disabled} className="ui-option">
        {o.preview && <span className="ui-thumb">{o.preview}</span>}<span>{o.label}</span>{value===o.value && <PiCheck/>}
      </ComboboxOption>)}
      {!filtered.length && <div className="ui-no-match">일치하는 의류가 없어요.</div>}
    </ComboboxOptions>
  </HeadlessCombo>;
}
/** The panel grows out of the control that opened it, whichever side the anchor placed it on. */
export function originFrom(trigger:HTMLElement|null){
  return (panel:HTMLElement|null)=>{
    if(!panel||!trigger)return;
    const place=()=>{const b=trigger.getBoundingClientRect(),r=panel.getBoundingClientRect();if(!r.width)return;
      panel.style.transformOrigin=`${Math.round(b.left+b.width/2-r.left)}px ${Math.round(b.top+b.height/2-r.top)}px`;};
    // The anchor positions the panel over the next frames; follow it until it settles.
    let n=0;const follow=()=>{place();if(++n<8)requestAnimationFrame(follow);};follow();
  };
}
export function DropdownMenu({label,trigger,items}:{label:string;trigger:ReactNode;items:{label:string;action:()=>void}[]}) {
  const button=useRef<HTMLButtonElement>(null);
  return <Menu><MenuButton as={IconButton} ref={button} aria-label={label}>{trigger}</MenuButton>
    <MenuItems ref={originFrom(button.current)} modal={false} transition anchor="bottom end" className="ui-options" data-origin="">{items.map((o,i)=><MenuItem key={o.label}>
      <button type="button" className="ui-option" style={{'--i':Math.min(i,8)} as CSSProperties} onClick={o.action}>{o.label}</button></MenuItem>)}</MenuItems></Menu>;
}
export function Popover({label,trigger,children,triggerClass='ui-select',panelClass=''}:{
  label:string;trigger:ReactNode;children:ReactNode|((close:()=>void)=>ReactNode);triggerClass?:string;panelClass?:string;
}) {
  return <HPopover><PopoverButton className={triggerClass} aria-label={label}>{trigger}</PopoverButton>
    <PopoverPanel transition anchor={anchor} className={'ui-options ui-popover '+panelClass}>
      {({close})=><>{typeof children==='function'?children(close):children}</>}
    </PopoverPanel></HPopover>;
}
export function Tabs({heading,description,label,items,value,change,children}:{heading:string;description?:string;label:string;items:{value:string;label:string;icon?:ReactNode}[];value:string;change:(id:string)=>void;children:(id:string)=>ReactNode}) {
  const reduced=useReducedMotion();
  const visited=useRef(new Set<string>());visited.current.add(value);
  const index=Math.max(0,items.findIndex(v=>v.value===value));
  return <TabGroup selectedIndex={index} onChange={i=>change(items[i].value)}>
    <div className="ui-record-heading"><div><h1>{heading}</h1>{description && <p>{description}</p>}</div><MorphingSegmentedControl tabs label={label} value={value} change={change} options={items.map(o=>({value:o.value,label:<>{o.icon}{o.label}</>}))}/></div>
    <TabPanels>{items.map(o=><TabPanel unmount={false} key={o.value}>{visited.current.has(o.value)?<motion.div key={o.value} initial={reduced?false:{opacity:.72,y:3}} animate={{opacity:1,y:0}} transition={{duration:.15}}>{children(o.value)}</motion.div>:null}</TabPanel>)}</TabPanels>
  </TabGroup>;
}
export function Dialog({title,children,onClose,sheet=false}:{title:string;children:ReactNode;onClose:()=>void;sheet?:boolean}) {
  if(sheet)return <BottomSheet title={title} onClose={onClose}>{children}</BottomSheet>;
  return <HDialog open onClose={onClose} className="ui-dialog">
    <DialogBackdrop className="ui-backdrop"/><div className="ui-dialog-layout" data-sheet={sheet}>
      <DialogPanel className="sheet ui-dialog-panel"><header><DialogTitle>{title}</DialogTitle>
        <IconButton aria-label="닫기" onClick={onClose}><PiX/></IconButton></header>{children}</DialogPanel></div>
  </HDialog>;
}
type SheetProps={registration?:boolean;onBack?:()=>void;title:string;children:ReactNode;onClose:()=>void;draggable?:boolean;dismissible?:boolean;editing?:boolean;adaptive?:boolean};
const SheetExpansion=createContext<(contentHeight:number|null)=>void>(()=>{});
export function useSheetExpansion(){return useContext(SheetExpansion);}
export function BottomSheet(props:SheetProps){return <DragSheet {...props}/>;}
const MotionPanel=motion.create(DialogPanel);
function DragSheet({title,children,onClose,onBack,registration,dismissible=true,adaptive=false}:SheetProps){
  const controls=useDragControls(), reduced=useReducedMotion();
  const dragged=useRef(false);
  const [manual,setManual]=useState(false),[requested,setRequested]=useState<number|null>(null);
  const [naturalHeight,setNaturalHeight]=useState<number|null>(null);
  const {node:panel,ref:panelRef,dismiss:collapse}=useSheetMorph(reduced,onClose,adaptive||naturalHeight!==null);
  useLayoutEffect(()=>{
    if(!panel || adaptive)return;
    const flow=panel.querySelector<HTMLElement>('.sheet-flow');
    const content=panel.querySelector<HTMLElement>('.intake-content');
    if(!flow||!content)return;
    const measure=()=>{
      const padding=getComputedStyle(content);
      const chrome=Array.from(panel.children).filter(el=>el!==content).reduce((sum,el)=>{const box=getComputedStyle(el);return sum+(el as HTMLElement).offsetHeight+(parseFloat(box.marginTop)||0)+(parseFloat(box.marginBottom)||0);},0);
      setNaturalHeight(Math.ceil(chrome+flow.offsetHeight+parseFloat(padding.paddingTop)+parseFloat(padding.paddingBottom)+2));
    };
    measure();const observer=new ResizeObserver(measure);
    observer.observe(flow);for(const el of panel.children)if(el!==content)observer.observe(el);
    return ()=>observer.disconnect();
  },[panel,adaptive]);
  const visibleViewport=()=>({left:window.visualViewport?.offsetLeft??0,width:window.visualViewport?.width??document.documentElement.clientWidth,height:window.visualViewport?.height??window.innerHeight,top:window.visualViewport?.offsetTop??0});
  const [viewport,setViewport]=useState(visibleViewport);
  useEffect(()=>{
    const vv=window.visualViewport;
    const resize=()=>setViewport(visibleViewport());
    window.addEventListener('resize',resize);vv?.addEventListener('resize',resize);vv?.addEventListener('scroll',resize);
    return ()=>{window.removeEventListener('resize',resize);vv?.removeEventListener('resize',resize);vv?.removeEventListener('scroll',resize);};
  },[]);
  // The keyboard shortened the sheet: bring the field being typed in back into view once it has settled.
  useEffect(()=>{
    const field=document.activeElement;
    if(!panel?.contains(field)||!field?.matches('input,textarea'))return;
    const timer=window.setTimeout(()=>field.scrollIntoView({block:'center'}),260);
    return ()=>window.clearTimeout(timer);
  },[panel,viewport.height]);
  const full=manual||requested!==null;
  const maxHeight=Math.max(100,viewport.height-24);
  const compactHeight=Math.min(maxHeight,Math.max(395,Math.min(465,viewport.height*.58)));
  const headerHeight=(panel?.querySelector('header')?.offsetHeight??40)+(panel?.querySelector('button')?.offsetHeight??33)+1;
  const expandedHeight=requested===null?compactHeight:Math.min(maxHeight, Math.max(compactHeight+44,headerHeight+requested));
  const targetHeight=manual?maxHeight:adaptive?expandedHeight:naturalHeight===null?'auto':Math.min(maxHeight,naturalHeight);
  const dismiss=()=>{if(dismissible)collapse();};
  useSwipeDismiss(panel,dismissible,dismiss);
  function toggleHeight(){if(full){setRequested(null);setManual(false);}else setManual(true);}
  return <HDialog open onClose={dismiss} className="ui-dialog intake-dialog">
    <DialogBackdrop className="ui-backdrop"/><div className="ui-dialog-layout" data-sheet="true" onClick={e=>{if(e.target===e.currentTarget)dismiss();}} style={{width:viewport.width,left:viewport.left,right:"auto",height:viewport.height,top:viewport.top,bottom:'auto'}}>
    <MotionPanel ref={panelRef} className="sheet ui-dialog-panel intake-panel" data-expanded={full || undefined} data-adaptive={adaptive||undefined}
      drag="y" dragListener={false} dragControls={controls} dragConstraints={{top:0,bottom:0}} dragElastic={{top:.04,bottom:.55}} dragMomentum={false}
      onDragStart={()=>{dragged.current=true;}}
      onDragEnd={(_,info)=>{
        if(info.offset.y>DISMISS.distance || (info.velocity.y>DISMISS.velocity*1000&&info.offset.y>DISMISS.minFlick)){
          dismiss();
        }else if(info.offset.y< -28)setManual(true);
      }}
      style={{height:targetHeight,transition:reduced?'none':sheetResizeTransition}}
      initial={false} animate={{y:0}} transition={reduced?{duration:0}:{...surfaceSpring,duration:.45}}>
      <button type="button" className="intake-handle" aria-label={full?'시트 축소':'시트 확장'} aria-expanded={full} onPointerDown={e=>{dragged.current=false;controls.start(e);}} onClick={e=>{if(!dragged.current||e.detail===0)toggleHeight();dragged.current=false;}}><span/></button>
      <header className={registration?'registration-header':undefined}>{registration&&onBack&&<IconButton aria-label="이전 단계" disabled={!dismissible} onClick={onBack}><PiCaretLeft/></IconButton>}<DialogTitle>{title}</DialogTitle><button type="button" className="sheet-access-close" aria-label={registration?'등록 닫기':'닫기'} disabled={!dismissible} onClick={dismiss}>닫기</button></header>
      <InSheet.Provider value={true}><SheetExpansion.Provider value={setRequested}><div className="intake-content">{adaptive?children:<div className="sheet-flow">{children}</div>}</div></SheetExpansion.Provider></InSheet.Provider>
    </MotionPanel></div></HDialog>;
}
