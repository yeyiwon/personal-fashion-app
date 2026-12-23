import {CLOUD_CONSENT,useCloudModel} from './agent/useModelRouter';
import {deviceStylistAvailable} from './stylistActions';
import {resetRanker} from './learning/apply';
import PersonalRanking from './ui/PersonalRanking';
import {PaletteRibbon,WearRhythm} from './ui/StyleSignals';
import RollingNumber from './ui/RollingNumber';
import {ProactiveSettings} from './agent/ProactiveSettings';
import {SavedPriceRules} from './ShopConditions';
import {styleSources,evidenceColors,recurringFormula} from './styleEvidence';
import {localDate} from './lookEngine';
import type {WearEntry} from './styleJournal';
import FlowLinks from './agent/FlowLinks';
import FitProfile,{type FitProfileData} from './FitProfile';
import {ProfilePortrait} from './ui/BelloSymbol';
import './ui/identity.css';
import {BottomSheet} from './ui/choices';
import {PiBellSimple,PiCamera,PiCaretDown,PiDatabase,PiFingerprint,PiPlugsConnected} from 'react-icons/pi';
import { Button, Switch, TextField } from "./ui/controls";
import { readQualityChoice, setQualityChoice, qualityState, type QualityChoice } from "./ui/adaptiveQuality";
import { learningBackend, learningEnabled, setLearningEnabled, flushLearning } from "./learning/recorder";
import { readDataset, importDataset } from "./learning/store";
import { hapticBackend, hapticsEnabled, setHapticsEnabled, type HapticBackend } from "./ui/haptics";
import { ProfileHeader, SegmentedControl } from './ui/controls';
import { testWardrobe, wardrobePrefix } from './studio';
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTasteModel } from './useStyleMemory';
import { styleProfile } from './styleProfile';
import { useJourneys } from './journeys';
import { useStudio, useScopedState, type PageProps } from './studio';
import { exportData, clearData } from './storage';
import { importWardrobe } from './backup';
import { collectPersonal, restorePersonal } from './personalBackup';
import { Icon, GarmentPhoto } from './presentation';
import './settings.css';
import { smallPhoto } from './photoTools';
import { IMAGE_ACCEPT, prepareImage } from './images';

type PreferencesData={color?:string;style?:string;colors?:string[]};
const styles = ['미니멀', '캐주얼', '클래식'];
const occasions = ['일상', '출근', '데이트', '여행'];

function Heading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="settings-heading">
      <h1>{title}</h1>
      {children && <p>{children}</p>}
    </header>
  );
}
function Choices({
  title,
  options,
  selected,
  choose,
}: {
  title: string;
  options: string[];
  selected: string;
  choose: (s: string) => void;
}) {
  return (
    <fieldset className="settings-choices">
      <legend>{title}</legend>
      <SegmentedControl label={title} value={selected} options={options.map(s=>({value:s,label:s}))} change={choose} wrap/>
    </fieldset>
  );
}
function Preferences() {
  const [preference,setPreference]=useScopedState<PreferencesData>('look.preferences',{});
  const [condition, setCondition] = useScopedState('look.conditions', {
    occasion: '일상',
    weather: '선선함',
  });
  const {garments}=useStudio();
  return (
    <section className="settings-view preference-view">
      <Heading title="내 취향">
        다음 코디를 추천할 때 먼저 살펴볼 취향을 골라주세요.
      </Heading>
      <fieldset className="settings-choices style-choices">
        <legend>옷을 고르는 스타일</legend>
        <SegmentedControl label="선호 스타일" value={preference.style??''} change={style=>setPreference({...preference,style})} options={styles.map(style=>({value:style,label:style}))}/>
        {preference.style&&<small>{garments.filter(g=>g.style?.includes(preference.style??'')).slice(0,2).map(g=>g.name).join(' · ') || ({미니멀:'간결한 실루엣',캐주얼:'편안한 일상복',클래식:'단정한 기본형'}[preference.style])}</small>}
      </fieldset>
      <Choices
        title="자주 입는 상황"
        options={occasions}
        selected={condition.occasion}
        choose={(occasion) => setCondition({ ...condition, occasion })}
      />
      <p className="settings-hint">선택한 값은 현재 옷장에 바로 저장돼요.</p>
    </section>
  );
}
function Reveal({ id, open, children }: { id: string; open: boolean; children: ReactNode }) {
  return <div id={id} className="my-reveal" data-open={open} inert={!open} aria-hidden={!open}>
    <div className="my-reveal-clip">{children}</div>
  </div>;
}
function SettingSection({ title, icon, preview, children, onOpen }: {
  title: string; icon: ReactNode; preview?: ReactNode; children: ReactNode; onOpen?: () => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return <section className={preview ? 'my-memory' : 'my-setting'}>
    <button type="button" className="my-section-toggle" aria-expanded={open} aria-controls={id} onClick={() => {
      if (!open) onOpen?.();
      setOpen(!open);
    }}>
      <span className="my-section-title">{icon}{title}</span>
      <PiCaretDown className="my-caret" aria-hidden="true"/>
      {preview && <span className="my-memory-preview">{preview}</span>}
    </button>
    <Reveal id={id} open={open}><div className="my-setting-content">{children}</div></Reveal>
  </section>;
}
// MY · real wardrobe ledger. Counts come straight from storage; worn rankings appear only once there are
// worn records, and a garment counts as "resting" only if it has never been recorded in the last 90 days
// while the person has been recording (so an empty diary never labels the whole closet as unused).
function WardrobeLedger({garments,outfits,entries,open,analyse}:{garments:{id:string;name:string;ownership?:string;category:string}[];outfits:{id:string}[];entries:WearEntry[];open:(id:string)=>void;analyse:()=>void}){
  const owned=garments.filter(g=>(g.ownership??'owned')==='owned');
  const since=new Date(Date.now()-90*864e5).toISOString().slice(0,10);
  const recent=entries.filter(e=>e.date>=since);
  const counts=new Map<string,number>();
  for(const e of recent)for(const id of new Set(e.garmentIds))counts.set(id,(counts.get(id)??0)+1);
  const often=owned.filter(g=>counts.has(g.id)).sort((a,b)=>counts.get(b.id)!-counts.get(a.id)!).slice(0,4);
  const resting=recent.length>=3?owned.filter(g=>!counts.has(g.id)).slice(0,4):[];
  const Piece=({g,note}:{g:typeof owned[number];note:string})=><button type="button" className="ledger-piece" onClick={()=>open(g.id)} aria-label={g.name+' '+note}>
    <GarmentPhotoById id={g.id}/><span>{g.name}</span><small>{note}</small></button>;
  return <section className="wardrobe-ledger" aria-label="내 옷장 기록">
    <dl className="ledger-counts">
      <div><dt>보유 옷</dt><dd><RollingNumber value={owned.length}/><small>벌</small></dd></div>
      <div><dt>저장 코디</dt><dd><RollingNumber value={outfits.length}/><small>개</small></dd></div>
      <div><dt>착장 기록</dt><dd><RollingNumber value={entries.length}/><small>건</small></dd></div>
    </dl>
    {often.length>0?<>
      <h3>최근 90일 자주 입은 옷</h3>
      <div className="ledger-row">{often.map(g=><Piece key={g.id} g={g} note={counts.get(g.id)+'번'}/>)}</div>
      {resting.length>0&&<><h3>90일 동안 기록이 없는 옷</h3><div className="ledger-row">{resting.map(g=><Piece key={g.id} g={g} note="기록 없음"/>)}</div></>}
      <button type="button" className="my-inline-action" onClick={analyse}>옷장 분석 보기</button>
    </>:<p className="ledger-empty">착장을 기록하면 자주 입는 옷과 쉬고 있는 옷을 여기에 모아 보여드려요.</p>}
  </section>;
}
function GarmentPhotoById({id}:{id:string}){
  const {garments}=useStudio();const g=garments.find(x=>x.id===id);
  return g?<span className="ledger-photo"><GarmentPhoto item={g} cutout/></span>:null;
}

function Account({go}:Pick<PageProps,'go'>){
  const {mode,setMode,notify,garments,outfits,setActiveGarmentId}=useStudio();
  const [entries]=useScopedState<WearEntry[]>('look.wear',[]);
  const [preference]=useScopedState<PreferencesData>('look.preferences',{});
  const worn=styleSources(garments,entries,[],{},localDate()).worn;
  const colors=evidenceColors(worn);
  const observations=worn.filter(row=>row.colors.length);
  const leaders=colors.filter(color=>color.count===colors[0]?.count);
  const colorSummary=observations.length<2
    ? '착장 기록이 쌓이면 자주 입는 색을 알려드려요.'
    : leaders.length>3 ? '착장마다 여러 색을 고르게 입었어요.'
    : '착장 기록 '+observations.length+'건 중 '+leaders[0].count+'건에 '+leaders.map(c=>c.name).join('·')+(leaders.length===1?' 색상이 등장했어요.':' 색상이 각각 등장했어요.');
  const [learnEdits]=useScopedState('agent.learnEdits',false);
  const [personalize]=useScopedState('agent.personalize',true);
  const formula=learnEdits&&personalize?recurringFormula(worn):undefined;
  const [edits]=useScopedState<Record<string,number>>('agent.manual',{});
  const chosen=learnEdits?garments.filter(g=>(edits[g.id]??0)>=2).sort((a,b)=>edits[b.id]-edits[a.id])[0]:undefined;
  const styleFrequency=new Map<string,number>();
  for(const entry of worn){
    const styles=new Set(entry.items.map(item=>item.style?.trim()).filter(Boolean));
    for(const style of styles)if(style)styleFrequency.set(style,(styleFrequency.get(style)??0)+1);
  }
  const repeatedStyles=[...styleFrequency].filter(([,count])=>count>=2)
    .sort((a,b)=>b[1]-a[1]).slice(0,2);
  const {model:taste}=useTasteModel(personalize);
  const [profileNotes]=useScopedState<string[]>('agent.notes',[]);
  const [profileMuted]=useScopedState<string[]>('agent.omittedMemories',[]);
  const {rows:journeys}=useJourneys();
  const profile=useMemo(()=>styleProfile({garments,wear:entries,notes:profileNotes,muted:profileMuted,taste:personalize?taste:undefined,trips:journeys,today:localDate()}),
    [garments,entries,profileNotes,profileMuted,taste,personalize,journeys]);
  const [name,setName]=useScopedState('display-name','');
  const [deviceModel,setDeviceModel]=useState<boolean|null>(null);
  const [portrait,setPortrait]=useScopedState('profile.portrait','');

  const [fit,setFit]=useScopedState<FitProfileData>('body.fitProfile',{});
  const [editing,setEditing]=useState(false),[draft,setDraft]=useState(''),[picture,setPicture]=useState(''),[loading,setLoading]=useState(false);
  const [notes]=useScopedState<string[]>('agent.notes',[]);
  const [muted]=useScopedState<string[]>('agent.omittedMemories',[]);
  const [rememberedLooks]=useScopedState<string[][]>('agent.favorites',[]);
  const recentNotes=notes.filter(note=>!muted.includes(note)).slice(-2).reverse();
  const activeLooks=rememberedLooks.filter(ids=>!muted.includes('look:'+ids.join('/'))&&ids.some(id=>garments.some(g=>g.id===id)));
  const displayName=name.trim()||'크림 니트';
  const [area,setArea]=useState<'taste'|'fit'|null>(null),[bodyOpen,setBodyOpen]=useState(false);
  const file=useRef<HTMLInputElement>(null),version=useRef(0);
  function edit(){setDraft(displayName);setPicture(portrait);setEditing(true);}
  function close(){version.current++;setLoading(false);setEditing(false);}
  const bodyTrigger = useRef<HTMLButtonElement>(null);
  function chooseArea(next:'taste'|'fit'){setArea(current=>current===next?null:next);}
  async function changePhoto(photo?:File){
    if(!photo)return;
    const request=++version.current;setLoading(true);
    try{const image=await prepareImage(photo);const next=await smallPhoto(image.original, true);if(version.current===request)setPicture(next);}
    catch{if(version.current===request)notify('사진을 읽지 못했어요. 다른 사진을 선택해 주세요.');}
    finally{if(version.current===request)setLoading(false);}
  }
  return <section className="personal-profile my-account">
    <div className="identity-intro"><ProfileHeader name={displayName} photo={portrait} edit={edit}/></div>
    <WardrobeLedger garments={garments} outfits={outfits} entries={entries} open={id=>{setActiveGarmentId(id);go('garment');}} analyse={()=>go('wardrobe-analysis')}/>
    <SettingSection title="bello가 기억하는 나" icon={<Icon name="message" size={20}/>} preview={<>
          {recentNotes.map(note=><span key={note}>{note}</span>)}
          {!!activeLooks.length&&<span>기억한 코디 {activeLooks.length}개</span>}
          {!recentNotes.length&&!activeLooks.length&&<span>{chosen?'직접 고른 옷 · '+chosen.name:'아직 추천에 반영할 기억이 없어요.'}</span>}
    </>}>
      <PersonalRanking/>
      <FlowLinks page="memory" go={go}/>
    </SettingSection>
    <section className="my-insights" aria-label="취향과 체형">
      <div className="my-twins" data-open={area??undefined}>
        <button type="button" aria-expanded={area==='taste'} aria-controls="my-taste-panel" onClick={()=>chooseArea('taste')}><Icon name="palette" size={20}/><strong>취향 분석</strong><PiCaretDown className="my-caret" aria-hidden="true"/></button>
        <button type="button" aria-expanded={area==='fit'} aria-controls="my-fit-panel" onClick={()=>chooseArea('fit')}><Icon name="fit" size={20}/><strong>체형과 핏</strong><PiCaretDown className="my-caret" aria-hidden="true"/></button>
      </div>
      <Reveal id="my-taste-panel" open={area==='taste'}><section className="my-panel">
        {preference.style&&<p>선호 스타일은 {preference.style}로 설정했어요.</p>}
        {formula&&<p>{formula.days}일의 착장에서 {formula.label}을 함께 사용했어요.</p>}
        {area==='taste'&&<><PaletteRibbon colors={colors}/><WearRhythm dates={entries.map(e=>e.date)}/></>}
        <p>{colorSummary}</p>
        {repeatedStyles.map(([style,count])=><p key={style}>{style} 스타일의 옷을 착장 {count}건에서 입었어요.</p>)}
        {chosen&&<p>코디를 바꿀 때 {chosen.name}을 {edits[chosen.id]}번 골랐어요.</p>}
        {profile.early?<p className="my-profile-note">착장 기록이 {entries.length}건이라 상황별 경향은 아직 판단하지 않아요.</p>:<>
          {Object.entries(profile.byOccasion).filter(([,l])=>l!.enough).map(([o,l])=><p key={o}>{l!.text}</p>)}
          {profile.recent&&<p>{profile.recent.text}</p>}
          {profile.utilization&&<p>{profile.utilization.text}</p>}
        </>}
        {profile.inferred.slice(0,2).map(l=><p key={l.text}>{l.text} <small>추정</small></p>)}
        <button type="button" className="my-inline-action" onClick={()=>go('preferences')}>내 취향 설정</button>
      </section></Reveal>
      <Reveal id="my-fit-panel" open={area==='fit'}><section className="my-panel">
        <h3>선호하는 핏</h3><SegmentedControl label="선호 핏" value={fit.fit??''} options={['슬림','레귤러','오버핏'].map(value=>({value,label:value}))} change={v=>setFit({...fit,fit:v})}/>
        <div className="my-body-editor">
          <button type="button" ref={bodyTrigger} className="my-inline-action" aria-controls="my-body-fields" aria-expanded={bodyOpen} onClick={()=>setBodyOpen(open=>!open)}>
            <Icon name="edit" size={16}/>신체 치수 편집<PiCaretDown className="my-caret" aria-hidden="true"/>
          </button>
          <Reveal id="my-body-fields" open={bodyOpen}><FitProfile key={mode} inline onClose={()=>{
            setBodyOpen(false);
            bodyTrigger.current?.focus({preventScroll:true});
          }}/></Reveal>
        </div>
      </section></Reveal>
    </section>
    <section className="my-settings-list" aria-label="설정">
      <SettingSection title="연결 서비스 및 권한" icon={<PiPlugsConnected aria-hidden="true"/>} onOpen={()=>void deviceStylistAvailable().then(setDeviceModel)}>
        <p role="status">기기 언어 모델 · {deviceModel===null?'확인 중':deviceModel?'사용 가능':'이 브라우저에서 사용 불가'}</p>
        <CloudModelStatus/>
        <p>옷 사진의 배경은 이 기기에서 분리해요. 현재 위치 날씨를 선택하면 브라우저의 위치 권한을 사용해요.</p>
        <p>Google 로그인 · 미연결<br/>Calendar 일정 읽기 · 미연결<br/>Gmail 구매 메일 읽기 · 미연결</p>
        <HapticSetting/>
        <QualitySetting/>
      </SettingSection>
      <SettingSection title="알림 관리" icon={<PiBellSimple aria-hidden="true"/>}>
        <ProactiveSettings/><SavedPriceRules/>
      </SettingSection>
      <SettingSection title="데이터 관리" icon={<PiDatabase aria-hidden="true"/>}><DataSettings inline/></SettingSection>
      <SettingSection title="계정과 개인정보" icon={<PiFingerprint aria-hidden="true"/>}><Privacy inline/></SettingSection>
    </section>
    {testWardrobe&&<button className="my-switch-mode" type="button" onClick={()=>setMode(mode==='sample'?'personal':'sample')}>테스트 옷장 전환</button>}
    {editing&&<BottomSheet editing title="프로필 편집" onClose={close}><form className="profile-form my-profile-form" onSubmit={e=>{e.preventDefault();if(loading)return;setName(draft.trim()===displayName?name:draft.trim());setPortrait(picture);close();notify('프로필을 저장했어요.');}}>
      <button className="portrait-preview" type="button" onClick={()=>file.current?.click()} aria-label="프로필 사진 변경"><ProfilePortrait photo={picture}/><span className="portrait-camera"><PiCamera/></span></button>
      <input hidden ref={file} type="file" accept={IMAGE_ACCEPT} onChange={e=>{void changePhoto(e.target.files?.[0]);e.target.value='';}}/>
      <label>닉네임<TextField maxLength={24} autoComplete="nickname" value={draft} onChange={e=>setDraft(e.target.value)}/></label>

      <div className="my-form-actions"><Button type="button" onClick={close}>취소</Button><Button variant="primary" type="submit" busy={loading}>{loading?'사진 준비 중':'변경사항 저장'}</Button></div>
    </form></BottomSheet>}
  </section>;
}
function CloudModelStatus() {
  const ready=useCloudModel(),[on]=useScopedState(CLOUD_CONSENT,false);
  return <p role="status">클라우드 AI · {ready===null?'확인 중':!ready?'연결 안 됨':on?'켜짐':'꺼짐 · BELLO AI 기억에서 켤 수 있어요'}</p>;
}
function Privacy({ inline = false }: { inline?: boolean }) {
  return (
    <section className="settings-view">
      {!inline && <Heading title="계정과 개인정보" />}
      <dl className="settings-privacy">
        <dt>이 기기의 보관함</dt>
        <dd>
          등록한 사진 원본, 미리보기와 코디는 브라우저의 IndexedDB에 저장돼요.
          신체 치수, 모델 참고 사진, 취향과 활동은 이 기기의 현재 옷장에
          보관해요. 사이트 데이터를 지우면 함께 삭제돼요.
        </dd>
        <dt>사진 처리</dt>
        <dd>
          사진의 대표색과 미리보기는 기기에서 계산해요. 의류 인식·AI 모델
          생성·가상 피팅 제공처로 사진을 보내는 단계는 연동 전이에요.
        </dd>
        <dt>클라우드 AI 답변</dt>
        <dd>
          BELLO AI 기억에서 직접 켠 경우에만 요청과 최근 대화, 화면의 코디, 답에
          필요한 옷·착장·여행·취향 기록을 외부 AI로 보내요. 사진은 보내지 않아요.
        </dd>
        <dt>날씨와 쇼핑</dt>
        <dd>
          홈의 현재 날씨는 선택한 도시 또는 반올림한 위치로 Open-Meteo에서 받아요.
          여행지 예보는 선택한 지역의 좌표와 시간대로 Open-Meteo에 요청해요. 제휴
          상품 검색에는 직접 입력한 검색어가 사용돼요.
        </dd>
        <dt>계정 연결</dt>
        <dd>
          현재는 기기 프로필을 사용해요. 이메일 로그인, 기기 간 동기화와 구매
          계정 연동은 개발 예정이에요.
        </dd>
      </dl>
    </section>
  );
}
function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download =
    name + '-' + new Date().toISOString().slice(0, 10) + '.json';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function scopeKeys(mode: string) {
  const prefix = wardrobePrefix + mode + '.';
  return Object.keys(localStorage).filter((key) => key.startsWith(prefix));
}
function DataSettings({ inline = false }: { inline?: boolean }) {
  const {
    mode,
    setMode,
    refresh,
    setSelectedIds,
    setEditLookId,
    setActiveGarmentId,
  } = useStudio();
  const [confirm, setConfirm] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    setConfirm(false);
    setTyped('');
    setStatus('');
    setError('');
  }, [mode]);
  async function run(operation: () => Promise<string>) {
    setError('');
    setStatus('');
    setBusy(true);
    try {
      setStatus(await operation());
    } catch (e) {
      setError(e instanceof Error ? e.message : '기기 저장소를 확인해 주세요.');
    } finally {
      setBusy(false);
    }
  }
  async function erase() {
    if (typed !== '삭제') return '';
    const keys = scopeKeys(mode);
    if (mode === 'personal') await clearData();
    for (const key of keys) localStorage.removeItem(key);
    setSelectedIds([]);
    setEditLookId(null);
    setActiveGarmentId(null);
    window.dispatchEvent(new Event('studio-scope-change'));
    await refresh();
    setTyped('');
    setConfirm(false);
    return mode === 'personal'
      ? '이 기기의 개인 옷장을 비웠어요.'
      : '샘플에서 변경한 내용을 초기화했어요.';
  }
  return (
    <section className="settings-view">
      {inline ? <p className="settings-hint">{mode === 'personal' ? '개인 옷장' : '샘플 옷장'}</p> : <Heading title="데이터 관리">
        {mode === 'personal' ? '개인 옷장' : '샘플 옷장'}의 저장 내용을
        관리해요.
      </Heading>}
      <div className="settings-data-block">
        <h2>옷장 백업</h2>
        <BackupState mode={mode}/>
        <p>
          등록한 옷, 코디, 원본 사진과 취향·기억·착장 기록을 JSON으로 보관해요. 신체 치수는 포함하지 않아요. 원본 사진에는 촬영
          위치 등 메타데이터가 포함될 수 있어요.
        </p>
        {mode === 'personal' ? (
          <>
            <Button variant="primary"
              disabled={busy}
              className="action"
              onClick={() =>
                void run(async () => {
                  download(await exportData(collectPersonal(wardrobePrefix, mode)), '개인-옷장');
                  markBackup(mode);
                  return '옷장 백업 파일을 만들었어요.';
                })
              }
            >
              사진과 코디 내보내기
            </Button>
            <Button variant="secondary"
              disabled={busy}
              className="quiet"
              onClick={() => fileInput.current?.click()}
            >
              옷장 백업 가져오기
            </Button>
            <input
              ref={fileInput}
              hidden
              aria-label="옷장 백업 파일"
              type="file"
              accept=".json,application/json"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file)
                  void run(async () => {
                    const result = await importWardrobe(file);
                    let personal;
                    try {
                      personal = restorePersonal(result.personal, wardrobePrefix, mode);
                    } catch {
                      window.dispatchEvent(new Event('studio-scope-change'));
                      await refresh();
                      throw Error('옷과 코디는 가져왔지만 착용 기록과 취향은 일부 누락될 수 있어요. 저장 공간과 백업 파일을 확인하고 다시 가져오세요.');
                    }
                    if (personal.length) window.dispatchEvent(new Event('studio-scope-change'));
                    await refresh();
                    return (
                      '의류 ' +
                      result.addedGarments +
                      '벌과 코디 ' +
                      result.addedOutfits +
                      '개를 추가했어요.' + (personal.length ? ' 취향과 기억도 합쳤어요.' : '')
                    );
                  });
              }}
            />
            <p className="settings-hint">
              기존 의류와 중복 사진은 유지하고 새 항목만 추가해요. 가져오기 최대
              192MB.
            </p>
          </>
        ) : (
          <Button variant="secondary"
            className="quiet"
            disabled={busy}
            onClick={() => setMode('personal')}
          >
            개인 옷장의 백업 열기
          </Button>
        )}
      </div>
      <LearningData mode={mode}/>
      <div className="settings-data-block">
        <h2>활동 기록 내보내기</h2>
        <p>
          현재 옷장의 취향, 모델 설정, 참고 사진과 기기에 저장한 활동을 읽을 수
          있는 JSON 파일로 내려받아요.
        </p>
        <Button variant="secondary"
          className="quiet"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              const records: Record<string, unknown> = Object.create(null);
              const prefix = wardrobePrefix + mode + '.';
              for (const key of scopeKeys(mode)) {
                const value = localStorage.getItem(key);
                if (value !== null)
                  records[key.slice(prefix.length)] = JSON.parse(value);
              }
              download(
                new Blob(
                  [
                    JSON.stringify(
                      {
                        format: 'wardrobe-activity',
                        version: 1,
                        mode,
                        exportedAt: new Date().toISOString(),
                        records,
                      },
                      null,
                      2,
                    ),
                  ],
                  { type: 'application/json' },
                ),
                '옷장-활동-기록',
              );
              return '활동 기록 파일을 만들었어요.';
            })
          }
        >
          활동 기록 내려받기
        </Button>
      </div>
      <div className="settings-data-block">
        <h2>
          {mode === 'personal' ? '이 기기의 개인 데이터 삭제' : '샘플 초기화'}
        </h2>
        {!confirm ? (
          <Button variant="custom"
            className="settings-danger"
            disabled={busy}
            onClick={() => {
              setConfirm(true);
              setStatus('');
              setError('');
            }}
          >
            {mode === 'personal' ? '삭제 범위 확인' : '초기화 범위 확인'}
          </Button>
        ) : (
          <div className="settings-confirm">
            <p>
              {mode === 'personal'
                ? '개인 옷장의 모든 사진·코디·활동과 모델 설정이 이 기기에서 영구 삭제돼요.'
                : '샘플 옷장의 코디 변경, 개인 설정과 체험 기록을 지우고 시작 상태로 돌아가요.'}
            </p>
            <label>
              계속하려면 ‘삭제’를 입력하세요.
              <TextField
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                autoComplete="off"
              />
            </label>
            <div>
              <Button variant="secondary"
                className="quiet"
                disabled={busy}
                onClick={() => {
                  setTyped('');
                  setConfirm(false);
                }}
              >
                취소
              </Button>
              <Button variant="custom"
                className="settings-danger"
                disabled={typed !== '삭제' || busy}
                onClick={() => void run(erase)}
              >
                확인하고 삭제
              </Button>
            </div>
          </div>
        )}
      </div>
      <p aria-live="polite" className="settings-feedback">
        {busy ? '처리 중…' : status}
      </p>
      {error && (
        <p role="alert" className="settings-error">
          {error}
        </p>
      )}
    </section>
  );
}
export default function Settings({ page, go }: PageProps) {
  if (page === 'preferences') return <Preferences />;
  if (page === 'privacy') return <Privacy />;
  if (page === 'data') return <DataSettings />;
  return <Account go={go} />;
}

const hapticNote:Record<HapticBackend,string>={
  native:'iPhone의 기본 진동으로 알려요.',
  capacitor:'앱의 기본 진동으로 알려요.',
  bridge:'앱의 기본 진동으로 알려요.',
  vibrate:'브라우저 진동으로 알려요.',
  iosSwitch:'Safari가 허용하는 범위에서만 짧게 진동해요. 기기에 따라 느껴지지 않을 수 있어요.',
  none:'이 브라우저는 진동을 지원하지 않아 화면 반응으로만 알려요.',
};
function HapticSetting(){
  const [on,setOn]=useState(hapticsEnabled);
  const backend=hapticBackend();
  return <div className="memory-setting"><span><strong>진동 피드백</strong><small>{hapticNote[backend]}</small></span>
    <Switch checked={on} change={value=>{setHapticsEnabled(value);setOn(value);}} label="진동 피드백"/></div>;
}

const qualityOptions:{value:QualityChoice;label:string}[]=[{value:'auto',label:'자동'},{value:'precision',label:'정밀'},{value:'balanced',label:'균형'},{value:'efficiency',label:'효율'}];
function QualitySetting(){
  const [choice,setChoice]=useState<QualityChoice>(readQualityChoice);
  return <div className="memory-setting quality-setting"><span><strong>화면 효과</strong><small>{choice==='auto'?'기기 상태에 맞춰 유리 효과의 세기를 조절해요. 지금 '+({precision:'정밀',balanced:'균형',efficiency:'효율'}[qualityState.tier])+'.':'유리 효과의 세기를 고정했어요. 움직임 줄이기·투명도 줄이기 설정은 따로 적용돼요.'}</small></span>
    <SegmentedControl label="화면 효과" value={choice} change={v=>{const next=v as QualityChoice;setQualityChoice(next);setChoice(next);}} options={qualityOptions}/></div>;
}

// ML 02: the on-device learning log. Plain words for the person; numbers only, no charts.
function LearningData({mode}:{mode:string}){
  const [on,setOn]=useState(()=>learningEnabled(mode));
  const [counts,setCounts]=useState<{sessions:number;events:number}|null>(null);
  const [confirm,setConfirm]=useState(false);
  const [status,setStatus]=useState('');
  const file=useRef<HTMLInputElement>(null);
  const backend=learningBackend(mode);
  const refreshCounts=()=>void readDataset(backend,mode).then(d=>setCounts({sessions:d.sessions.length,events:d.events.length})).catch(()=>setCounts(null));
  useEffect(()=>{setOn(learningEnabled(mode));refreshCounts();/* eslint-disable-next-line react-hooks/exhaustive-deps */},[mode]);
  return <div className="settings-data-block learning-data">
    <h2>취향 학습 기록</h2>
    <p>추천한 코디와 그중 실제로 본 코디, 고르거나 고친 내용을 이 기기에만 기록해 다음 추천을 개선하는 데 써요. 사진·신체 치수·대화 내용은 기록하지 않고 외부로 보내지 않아요.</p>
    <div className="memory-setting"><span><strong>기록하기</strong><small>{counts?'추천 '+counts.sessions+'회 · 행동 '+counts.events+'개':'기록 없음'}</small></span>
      <Switch checked={on} change={v=>{setLearningEnabled(mode,v);setOn(v);}} label="취향 학습 기록"/></div>
    <Button variant="secondary" className="quiet" onClick={()=>void flushLearning().then(()=>readDataset(backend,mode)).then(d=>{download(new Blob([JSON.stringify(d)],{type:'application/json'}),'bello-학습기록');setStatus('학습 기록 파일을 만들었어요.');})}>학습 기록 내보내기</Button>
    <Button variant="secondary" className="quiet" onClick={()=>file.current?.click()}>학습 기록 가져오기</Button>
    <input ref={file} hidden type="file" accept=".json,application/json" aria-label="학습 기록 파일" onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(!f)return;
      void f.text().then(t=>importDataset(backend,JSON.parse(t))).then(r=>{setStatus('추천 '+r.sessions+'회와 행동 '+r.events+'개를 합쳤어요.');refreshCounts();}).catch(err=>setStatus(err instanceof Error?err.message:'가져오지 못했어요.'));}}/>
    {!confirm?<Button variant="secondary" className="quiet" onClick={()=>setConfirm(true)}>학습 기록 초기화</Button>
      :<div className="learning-reset"><p>추천 학습 기록과 개인 순위 모델을 지우고 기본 순서로 돌아가요. 옷장·코디·착장 기록은 그대로예요.</p>
        <Button variant="secondary" onClick={()=>setConfirm(false)}>취소</Button>
        <Button variant="primary" onClick={()=>void resetRanker(mode).then(()=>{setConfirm(false);setStatus('추천 학습 기록과 모델을 초기화했어요.');refreshCounts();}).catch(()=>setStatus('초기화를 완료하지 못했어요. 다시 시도해 주세요.'))}>초기화</Button></div>}
    {status&&<p role="status" className="settings-hint">{status}</p>}
  </div>;
}

// Where the wardrobe actually lives right now, and when a backup file was last made on this device.
// Cloud sync is not connected yet (docs/infra/architecture.md), so this says so instead of implying a sync.
const backupKey=(mode:string)=>wardrobePrefix+mode+'.backup.last';
function markBackup(mode:string){try{localStorage.setItem(backupKey(mode),new Date().toISOString());}catch{/* storage off */}}
function BackupState({mode}:{mode:string}){
  let last:string|null=null;try{last=localStorage.getItem(backupKey(mode));}catch{/* storage off */}
  const days=last?Math.floor((Date.now()-Date.parse(last))/864e5):null;
  const online=typeof navigator==='undefined'||navigator.onLine;
  return <p className="backup-state" role="status">
    <span>이 기기에만 저장돼요 · 클라우드 동기화 꺼짐{online?'':' · 오프라인'}</span>
    <span>{last?`마지막 백업 파일 ${days===0?'오늘':days+'일 전'}`:'아직 백업 파일을 만들지 않았어요'}</span>
  </p>;
}
