import type {photoTraits} from './inference/photoTraits';
import {trialWorkspace} from './agent/preview';
import {intakeTags} from './intakeTags';
import {useStudio,useScopedState} from './studio';
import type {GarmentPaletteColor} from './domain';
import {onModelProgress} from './subjectMask';
import {analyzeShopping} from './shoppingIntelligence';
import {destinations,type Ownership} from './productEvidence';
import {PhotoPicker} from './ui/PhotoPicker';
import { Select } from "./ui/choices";
import { Button, TextField, Disclosure, interactionSpring } from "./ui/controls";
import { useEffect, useMemo, useRef, useState } from 'react';
import {motion,useReducedMotion} from 'motion/react';
import {PhotoLift,type CutoutFrame} from './ui/PhotoLift';
import {
  CATEGORIES,
  categoryLabel,
  CONDITIONS,
  WardrobeError,
  type Garment,
  type GarmentDraft,
  type Category,
  type Condition,
} from './domain';
import { type PreparedImage, localImageProcessor } from './images';
import { separatePhoto, separatePhotoOnce } from './photoTools';
import { fashionColor, swatches } from './fashionColors';
import { suggestCategory } from './stylistActions';
import { addGarment, updateGarment, listGarments, garmentWithPhoto, getImage, addGarmentWithoutPhoto } from './storage';
import { Sheet, Icon, usePhoto, message, GarmentPhoto } from './presentation';

export function GarmentForm({
  files, initial, originalCapture, destination,productFlow=false,onChooseImage,
  embedded=false, autoAnalyze=true, manual=false,onSaving,
  edit,
  onClose,
  onSaved,
}: {
  files: File[]; productFlow?:boolean; destination?:Ownership; initial?:Partial<GarmentDraft>; originalCapture?:File; onChooseImage?:()=>void;
  embedded?:boolean; autoAnalyze?:boolean; manual?:boolean; onSaving?:(value:boolean)=>void;
  edit?: Garment;
  onClose: () => void;
  onSaved: (item: Garment) => void;
}) {
  const [pos, setPos] = useState(0);
  const [replacement,setReplacement]=useState<{source:File;file:File}>();
  const queuedFile=files[pos];
  const file=replacement && replacement.source===queuedFile?replacement.file:queuedFile;
  const [prepared, setPrepared] = useState<PreparedImage | null>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const [duplicate, setDuplicate] = useState<Garment>();
  // Owned pieces that look alike (category + measured color + name traits). A hint, never a block:
  // likeness is not identity (shoppingIntelligence.ts says "duplicate" only on product-page or SKU evidence).
  const [lookalikes,setLookalikes]=useState<Garment[]>([]);
  const [raw, setDraft] = useState<GarmentDraft>(() =>
      edit ? { ...edit } : { name: '', ownership:destination, ...initial, category: initial?.category??'기타' },
    ),
    lock = useRef(false);
  const [analysis, setAnalysis] = useState('');
  const touchedCategory = useRef(false);
  const [confirmedCategory, confirmCategory] = useState(!!edit);

  const reduced=useReducedMotion();
  const masking = useRef<AbortController | null>(null);
  const [separating, setSeparating] = useState(false);
  // Real bytes of the first model download; inference itself has no measurable progress.
  const [download,setDownload]=useState<{loaded:number;total:number}|null>(null);
  useEffect(()=>onModelProgress(p=>setDownload(p)),[]);
  const preCutoutColor = useRef<string|undefined>(undefined);
  const [cutout, setCutout] = useState<{ preview: Blob; frame:CutoutFrame; color: string; needsReview:boolean; fallback?:boolean; traits:ReturnType<typeof photoTraits>; palette?:GarmentPaletteColor[]; light?:{kind:'dark'|'warm';measured:string} } | null>(
    null,
  );
  const [useCutout, setUseCutout] = useState(false);
  const url = usePhoto(
    (useCutout ? cutout?.preview : prepared?.preview) ?? null,
  );
  const touchedColor=useRef(false);
  const {garments,mode}=useStudio();
  const [personalize]=useScopedState('agent.personalize',true);
  // Camera and album file names say nothing about the garment; name it by color and kind until the person types one.
  const [touchedName,setTouchedName]=useState(!!edit);
  const fileNamed=!touchedName&&!initial?.name&&/^(?:촬영 의류|옷장|사진|스캔|img|dsc|pxl|image|photo|screenshot|[\d_\-. ]+$|[0-9a-f-]{20,}$|[^\s가-힣]+$)/i.test(raw.name);
  const touchedTags=useRef({material:false,season:false});
  const {draft,category:tagCategory,hints}=useMemo(()=>{
    if(edit||!autoAnalyze)return {draft:raw,category:undefined,hints:[]};
    const named=fileNamed&&confirmedCategory&&raw.color?{...raw,name:fashionColor(raw.color).name+' '+categoryLabel(raw.category)}:raw;
    return intakeTags(named,personalize&&(mode==='personal'||trialWorkspace)?garments:[],{category:touchedCategory.current,color:touchedColor.current,...touchedTags.current});
  },[raw,garments,mode,personalize,edit,autoAnalyze,fileNamed,confirmedCategory]);
  const hasCategory=confirmedCategory||!!tagCategory;
  const traits=autoAnalyze&&!edit?cutout?.traits:undefined;
  // A guess from the photo is offered first, never chosen for the person.
  const [aiCategory,setAiCategory]=useState<Category|null>(null);
  const guesses:Category[]=!cutout?[]:aiCategory?[aiCategory]:traits?.kinds??[];
  // A photo on its own: kind first, everything else is optional and stays folded.
  const photoFirst=productFlow&&!edit&&!manual&&draft.product?.match==='unidentified';
  const photoStyle=raw.style===undefined?[traits?.pattern,traits?.category===draft.category&&hasCategory?traits?.design:undefined].filter(Boolean).join(' · '):'';
  function acceptTraits(){
    setDraft(d=>({...d,style:photoStyle}));
  }
  function chooseCategory(category:Category){
    touchedCategory.current=true;confirmCategory(true);
    setDraft({...raw,category});
  }
  const [approved,setApproved]=useState(false);
  const [maskFailed,setMaskFailed]=useState(false);
  const [other,setOther]=useState(false);
  async function removeBackground(source=prepared, other=false) {
    if (!source || masking.current) return;
    const request = new AbortController();
    masking.current = request;

    setSeparating(true);setOther(other);setMaskFailed(false);setApproved(false);setCutout(null);setUseCutout(false);
    try {
      const bag = /가방|핸드백|bag|tote|purse/i.test(file?.name??edit?.name??"") || draft.category==="가방";
      // Same File as the capture step → reuse that run or its result (photoTools.separatePhotoOnce).
      const result = file ? await separatePhotoOnce(file, source.original, request.signal, bag, {key:'garment-form'}, other) : await separatePhoto(source.original, request.signal, bag, {key:'garment-form'}, other);
      if (request.signal.aborted) return;
      setCutout(result);
      setUseCutout(true);
      const inferred=result.category??(autoAnalyze?await suggestCategory(source.preview,request.signal).catch(()=>null):null);
      if(request.signal.aborted)return;
      setAiCategory(inferred==='기타'?null:inferred??null);
      setDraft(d=>{preCutoutColor.current=d.color;return {...d,color:touchedColor.current || d.product?.match==='reference'?d.color:result.color,
        ...(result.palette?.length&&d.product?.match!=='reference'?{palette:result.palette}:{})};});
      setAnalysis((result.fallback?'이 기기에서 분리 모델을 쓸 수 없어 단순한 방식으로 배경을 지웠어요. 경계와 색이 틀릴 수 있으니 확인하고, 이상하면 원본만 보관해 주세요. ':'')+'사진에서 대표색을 읽었어요.'+((result.palette?.length??0)>1?' 여러 색이 보여 보조색도 함께 저장해요.':'')+' 저장 전에 확인해 주세요.');
    } catch (err) {
      if (!request.signal.aborted){setMaskFailed(true);setAnalysis(message(err)+' 원본만 보관하면 코디에는 사진이 표시되지 않아요.');}
    } finally {
      if (masking.current === request) {
        masking.current = null;
        setSeparating(false);
      }
    }
  }
  useEffect(()=>{
    if(edit||!draft.color||!draft.category){setLookalikes([]);return;}
    let live=true;
    const timer=setTimeout(()=>{void listGarments().then(items=>{
      if(!live)return;
      const now=new Date().toISOString();
      const probe={...draft,id:'draft',condition:draft.condition??'착용 중',price:draft.price??null,color:draft.color!,createdAt:now,updatedAt:now} as Garment;
      const owned=items.filter(g=>(g.ownership??'owned')==='owned');
      const ids=analyzeShopping(probe,owned).matches.filter(m=>m.kind==='duplicate'||m.kind==='similar').slice(0,2).map(m=>m.id);
      setLookalikes(owned.filter(g=>ids.includes(g.id)));
    }).catch(()=>setLookalikes([]));},300);
    return ()=>{live=false;clearTimeout(timer);};
  },[edit,draft]);
  useEffect(() => {
    let live = true;
    touchedTags.current={material:false,season:false};setTouchedName(!!edit);
    touchedCategory.current = !!edit||!!initial?.category;touchedColor.current=!!edit||!!initial?.color;

    confirmCategory(!!edit||!!initial?.category);
    masking.current?.abort();
    masking.current = null;
    setCutout(null);setAiCategory(null);setMaskFailed(false);
    setUseCutout(false);
    setSeparating(false);
    setAnalysis('');
    setError('');
    setPrepared(null);
    setDuplicate(undefined);
    if(edit){
      if(!edit.photoUnavailable)void getImage(edit.id,'original').then(photo=>photo?localImageProcessor.prepare(photo):null).then(image=>{if(live)setPrepared(image);}).catch(()=>{});
      return ()=>{live=false;masking.current?.abort();};
    }
    if (!file) return;
    setDraft({
      ownership:destination, ...initial,
      name: initial?.name ?? file.name.replace(/\.[^.]+$/, '').slice(0, 80),
      category: initial?.category || '기타',
      condition: '착용 중',
    });
    localImageProcessor
      .prepare(file)
      .then((data) => {
        if (live) {
          setPrepared(data);


        }
      })
      .catch((e) => {
        if (live) setError(message(e));
      });
    return () => {
      live = false;
      masking.current?.abort();
    };
  }, [file, edit, initial, destination]);
  useEffect(()=>{
    if(edit || !prepared || manual)return;
    setAnalysis('사진에서 의류와 배경을 구분하고 있어요.');
    void removeBackground(prepared);
    return ()=>{if(masking.current){masking.current.abort();masking.current=null;setSeparating(false);setAnalysis('');}};
  },[prepared,edit,manual]);
  // Say so as soon as the photo is read, not after the form is filled in.
  useEffect(()=>{
    if(edit||manual||!prepared)return;
    let live=true;
    void garmentWithPhoto(prepared.hash).then(old=>{if(live&&old)setDuplicate(old);}).catch(()=>{});
    return ()=>{live=false;};
  },[prepared,edit,manual]);
  const needsReferenceColor=draft.product?.match==='reference' && !draft.color;
  const needsApproval=!!cutout?.needsReview&&!approved;
  const next = () => {
    if (pos + 1 < files.length) setPos((i) => i + 1);
    else onClose();
  };
  /** The same photo is already here, out of the wardrobe: bring that piece back with its history. */
  async function restore(old: Garment) {
    setBusy(true);
    try { onSaved(await updateGarment(old.id, {...old, ownership:'owned'})); next(); }
    catch (e) { setError(message(e)); }
    finally { setBusy(false); }
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (lock.current || separating || needsReferenceColor || needsApproval || !hasCategory || (!edit && (manual ? !draft.color : (!prepared || (!cutout && (!maskFailed || !draft.color)))))) return;
    const action=(e.nativeEvent as SubmitEvent).submitter?.getAttribute('value');
    const record=productFlow&&action&&Object.hasOwn(destinations,action)?{...draft,ownership:action as Ownership}:draft;
    lock.current = true;
    setBusy(true);onSaving?.(true);
    setError('');
    try {
      const item = edit
        ? await updateGarment(edit.id, draft, cutout?.preview)
        : manual ? await addGarmentWithoutPhoto(record) : await addGarment(
            record,
            {...prepared!, ...(cutout ? {preview:cutout.preview,color:cutout.color,maskStatus:'ready' as const}:{maskStatus:'pending' as const}), ...(originalCapture?{capture:(await localImageProcessor.prepare(originalCapture)).original}:{})},
          );
      onSaved(item);
      if (edit) onClose();
      else next();
    } catch (e) {
      setError(message(e));
      if (
        e instanceof WardrobeError &&
        e.code === 'DUPLICATE' &&
        e.existingId
      ) {
        const existing = await listGarments().catch(() => []);
        setDuplicate(existing.find((g) => g.id === e.existingId));
      }
    } finally {
      lock.current = false;
      setBusy(false);onSaving?.(false);
    }
  }
  const fields=<>
        <label>
          의류 이름
          <TextField
            required
            maxLength={80}
            value={draft.name}
            onChange={(e) => {setTouchedName(true);setDraft({ ...raw, name: e.target.value });}}
          />
        </label>
        <div className="fields">
          <label>
            분류
            <Select
              aria-label="분류"
              required value={hasCategory ? draft.category : ''}
              onValueChange={choice => chooseCategory(choice as Category)}
            >
              <option value="" disabled>종류 선택</option>
              {CATEGORIES.map((x) => (
                <option key={x} value={x}>{categoryLabel(x)}</option>
              ))}
            </Select>
          </label>
          <label>
            대표색
            <Select aria-label="대표색" className="intake-color" leading={<i aria-hidden="true" style={{background:draft.color??'#888888'}}/>}
              value={draft.color?fashionColor(draft.color,{name:draft.name??'',material:draft.material}).name:''}
              onValueChange={choice => {touchedColor.current=true;setDraft({
                  ...raw, colorLocked: true,
                  color: swatches.find((s) => s.name === choice)!.hex,
                  // The person's choice replaces the measured primary; measured secondary colors stay.
                  ...(draft.palette?.length?{palette:[{...draft.palette[0]!,hex:swatches.find((s) => s.name === choice)!.hex},...draft.palette.slice(1)]}:{}),
                });}}
            >
              <option value="" disabled>대표색 선택</option>
              {swatches.map((s) => (
                <option key={s.name}>{s.name}</option>
              ))}
            </Select>
          </label>
        </div>
        {(draft.palette?.length??0)>1&&<div className="intake-palette" role="group" aria-label="사진에서 읽은 다른 색">
          <small>함께 보이는 색</small>
          {draft.palette!.slice(1).map((c,i)=><span key={c.hex+i} className="intake-palette-chip">
            <i aria-hidden="true" style={{background:c.hex}}/>{fashionColor(c.hex).name} {Math.round(c.ratio*100)}%
            <button type="button" aria-label={`${fashionColor(c.hex).name} 빼기`} onClick={()=>setDraft(d=>({...d,palette:d.palette!.filter((_,j)=>j!==i+1)}))}>×</button>
          </span>)}
        </div>}
        {!productFlow&&!edit&&destination!=='candidate'&&<label>저장 위치<Select aria-label="저장 위치" value={draft.ownership??'owned'} onValueChange={v=>setDraft(d=>({...d,ownership:v as Ownership}))}>{Object.entries(destinations).map(([v,label])=><option key={v} value={v}>{label}</option>)}</Select></label>}
        <label>소재 <TextField maxLength={80} placeholder="미확인 · 선택 입력" value={draft.material??''} onChange={e=>{touchedTags.current.material=true;setDraft({...raw,material:e.target.value})}}/></label>
        <Disclosure title="상세 정보" className="garment-attributes">
          {(!draft.ownership || draft.ownership==='owned')&&<label>
            상태
            <Select
              aria-label="상태"
              value={draft.condition ?? '착용 중'}
              onValueChange={choice => setDraft({ ...raw, condition: choice as Condition })}
            >
              {CONDITIONS.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </Select>
          </label>}

          <label>
            구매 가격 (선택)
            <TextField
              type="number"
              min="0"
              step="1"
              max="9999999999"
              inputMode="numeric"
              placeholder="원"
              value={draft.price ?? ''}
              onChange={(e) =>
                setDraft({
                  ...raw,
                  price: e.target.value === '' ? null : Number(e.target.value),
                })
              }
            />
          </label>


          {draft.purchase&&(['purchasedAt','shop','url'] as const).map(key=><label key={key}>{({purchasedAt:'구매일',shop:'판매처',url:'상품 링크'})[key]}
            <TextField type={key==='purchasedAt'?'date':key==='url'?'url':'text'} value={draft.purchase![key]} onChange={e=>{const value=e.target.value;setDraft(d=>({...d,purchase:{...d.purchase!,[key]:value}}));}}/></label>)}
          {(
            [
              ['brand', '브랜드'],
              ['season', '계절'],
              ['style', '스타일'],
            ] as const
          ).map(([key, label]) => (
            <label key={key}>
              {label}
              <TextField
                value={draft[key] ?? ''}
                maxLength={80}
                onChange={(e) => {if(key==='season')touchedTags.current.season=true;setDraft({ ...raw, [key]: e.target.value })}}
              />
            </label>
          ))}
        </Disclosure>
  </>;
  const blocked=duplicate?duplicate.ownership==='archived'?'다시 넣으면 예전 정보와 기록이 그대로 이어져요.':'같은 사진으로 등록한 옷이 이미 있어요.':separating?'':needsApproval?'옷만 남았는지 확인하면 저장할 수 있어요.':!hasCategory?'종류를 골라 주세요.'
    :needsReferenceColor||((manual||maskFailed)&&!draft.color)?'대표색을 골라 주세요.':!draft.name.trim()?'이름을 적어 주세요.':'';
  const cannotSave=separating || !!duplicate || needsReferenceColor || needsApproval || !hasCategory || !draft.name.trim() || (!edit && (manual ? !draft.color : (!prepared || (!cutout && (!maskFailed || !draft.color)))));
  const content = <>
      {!edit && files.length > 1 && (
        <p className="small">
          사진 {pos + 1} / {files.length} · 한 벌씩 확인해 주세요.
        </p>
      )}
      <form className="intake-form" onSubmit={submit}>
        {!manual && !edit && prepared ? <PhotoLift photo={prepared.preview} cutout={cutout?.preview??null} frame={cutout?.frame} lifted={useCutout} working={separating}/> : !manual && <div className="formPreview">
          {edit && !cutout ? (
            <GarmentPhoto item={edit} />
          ) : url ? (
            <img src={url} alt="등록할 의류" />
          ) : (
            <span>
              {error ? '사진을 확인해 주세요' : '사진을 준비하고 있어요'}
            </span>
          )}
        </div>}
        {prepared && (
          <div className="cutout-actions">
            {cutout ? (
              <Button variant="secondary"
                type="button"
                className="plain"
                onClick={() => {
                  setUseCutout(!useCutout);

                }}
              >
                {useCutout ? '원본과 비교' : '분리 결과 보기'}
              </Button>
            ) : null}
              <Button variant="secondary"
                type="button"
                className="plain"
                busy={separating}
                onClick={() => {void removeBackground(prepared, !!cutout&&!other);}}
              >
                {separating ? (download&&download.loaded<download.total?`분리 모델 받는 중 ${Math.round(download.loaded/download.total*100)}%`:'배경 분리 중…') : edit&&!cutout?'사진·이름으로 다시 분석':cutout?(other?'처음 분리로 돌아가기':'다르게 분리하기'):'배경 분리'}
              </Button>
          </div>
        )}
        {needsReferenceColor && <p className="wc-form-note">내 옷의 실제 대표색을 골라 주세요.</p>}
        {cutout?.needsReview && <div className="mask-row"><label className="mask-confirm"><input type="checkbox" checked={approved} onChange={e=>setApproved(e.target.checked)}/>사람이나 주변 물체 없이 옷만 남았어요</label>
          <Button type="button" onClick={()=>{setCutout(null);setUseCutout(false);setMaskFailed(true);if(!touchedColor.current)setDraft(d=>{const {palette:_drop,...rest}=d;return {...rest,color:preCutoutColor.current??d.color};});
setAnalysis(touchedColor.current?'원본만 보관해요. 코디에 사용할 사진은 나중에 다시 선택할 수 있어요.':'원본만 보관해요. 분리 결과에서 읽은 색은 지웠으니 대표색을 직접 골라 주세요.');}}>원본만 보관하기</Button></div>}
        {!duplicate&&!edit&&lookalikes.length>0&&<p className="wc-form-note" role="status">비슷한 옷이 이미 있어요: {lookalikes.map(g=>g.name).join(', ')}. 같은 옷이면 새로 등록하지 않아도 돼요.</p>}
        {duplicate && (
          <div className="wc-duplicate">
            <GarmentPhoto item={duplicate} />
            <div>
              <strong>{duplicate.ownership==='archived'?'옷장에서 뺀 옷의 사진':'이미 옷장에 있는 사진'}</strong>
              <p>
                {duplicate.name} · {categoryLabel(duplicate.category)}
              </p>
              {duplicate.ownership==='archived'&&<Button type="button" disabled={busy} onClick={()=>void restore(duplicate)}>옷장에 다시 넣기</Button>}
            </div>
          </div>
        )}
        {analysis && (!productFlow||maskFailed||cutout?.fallback) && (
          <p className="wc-form-note" role="status">
            {analysis}
          </p>
        )}
        {photoFirst&&<div className="intake-kinds" role="group" aria-label="의류 종류">
          {[...guesses,...CATEGORIES.filter(c=>!guesses.includes(c))].map(c=><motion.span key={c} layout="position" transition={reduced?{duration:0}:interactionSpring}><Button type="button" variant={hasCategory&&draft.category===c?'primary':'secondary'}
            aria-pressed={hasCategory&&draft.category===c} disabled={busy} onClick={()=>chooseCategory(c)}>{categoryLabel(c)}{guesses.includes(c)&&<small>추천</small>}</Button></motion.span>)}
        </div>}
        {cutout?.light&&<fieldset className="light-choice"><legend>{cutout.light.kind==='dark'?'사진이 어두워서 옷 색을 밝게 추정했어요.':'조명이 노래서 옷 색을 보정해 추정했어요.'} 실제와 가까운 쪽을 골라 주세요.</legend>
          {([['추정한 색',cutout.color],['사진 그대로',cutout.light.measured]] as const).map(([label,hex])=><button key={label} type="button" aria-pressed={draft.color===hex} onClick={()=>setDraft(d=>({...d,color:hex,
            ...(d.palette?.length?{palette:[{...d.palette[0]!,hex},...d.palette.slice(1)]}:{})}))}><i aria-hidden="true" style={{background:hex}}/><span>{fashionColor(hex).name}<small>{label}</small></span></button>)}</fieldset>}
        {photoStyle&&<Button variant="secondary" type="button" disabled={busy||needsApproval} onClick={acceptTraits}>
          {photoStyle} 적용하기
        </Button>}
        {traits&&raw.style&&<p className="wc-form-note">스타일 · {raw.style}</p>}
        {!!hints.length&&<p className="wc-form-note" role="status">자동 분류 · {hints.map(categoryLabel).join(' · ')}<br/>저장 전에 확인해 주세요.</p>}
        {productFlow&&!separating&&(!photoFirst||hasCategory)&&<strong className="intake-name" key={draft.category+(draft.color??'')}>{draft.color&&<i aria-hidden="true" style={{background:draft.color}}/>}{draft.name||'상품 정보'}</strong>}
        {productFlow?<details className="product-fields" key={initial?.product?.url} open={(photoFirst?maskFailed&&!draft.color:!initial?.name||!initial.category||(manual&&!initial.color))||undefined}><summary>이름·색·소재 수정<Icon name="down" size={15}/></summary>{fields}</details>:fields}
        {(error || maskFailed || cutout?.needsReview) && !edit && !onChooseImage && queuedFile && <PhotoPicker
          label="다른 사진으로 다시 시도"
          choose={([nextFile])=>setReplacement({source:queuedFile,file:nextFile})}
        />}
        {(error || maskFailed || cutout?.needsReview) && onChooseImage && <Button type="button" onClick={onChooseImage}>대표 사진 다시 선택</Button>}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <div className="actions">
          {blocked&&!busy&&!error&&<p className="wc-form-note" role="status">{blocked}</p>}
          {!edit && (files.length > 1 || duplicate) && (
            <Button variant="secondary"
              type="button"
              className="plain"
              disabled={busy}
              onClick={next}
            >
              건너뛰기
            </Button>
          )}
          {productFlow?(['owned','candidate','temporary'] as const).map((action,i)=><Button key={action} type="submit" value={action}
            variant={i===0?'primary':'secondary'} disabled={cannotSave||busy}>{['내 옷장에 추가','위시리스트에 저장','바로 코디해 보기'][i]}</Button>):<>          <Button variant="primary"
            className="primary"
            busy={busy} disabled={cannotSave}
          >
            {!busy&&<Icon name="check" />}
            {busy ? '저장 중' : edit ? '변경 저장' : maskFailed ? '원본과 정보만 보관' : draft.ownership==='candidate'?'위시리스트로 저장':draft.ownership==='temporary'?'임시 코디 의류 저장':'옷장에 추가하기'}
          </Button></>}

        </div>
      </form>
    </>;
  return embedded ? content : <Sheet editing dismissible={!busy} title={edit?"의류 정보 수정":"옷 추가하기"} onClose={onClose}>{content}</Sheet>;
}
