import {useScanIndex} from './useScanIndex';
import {scanFrame,closestScan} from './scanMatch';
import {createMeter,frameWidth,frameHeight,quality,visibleCrop} from './scanMeter';
import { IconButton, Button } from "./ui/controls";
import { useEffect, useRef, useState } from 'react';
import { IMAGE_ACCEPT } from './images';
import { Icon, message, usePhoto } from './presentation';
import { PiCameraRotate } from 'react-icons/pi';

type Facing='environment'|'user';
function visible(source:HTMLVideoElement){
  return visibleCrop(source.videoWidth,source.videoHeight,source.clientWidth,source.clientHeight);
}
function ShotView({file}:{file:File}){
  const url=usePhoto(file);
  return url?<img className="wc-shot-view" src={url} alt="촬영한 사진"/>:null;
}
function Shot({ file, selected, open }: { file: File; selected:boolean; open: () => void }) {
  const url = usePhoto(file);
  return (
    <IconButton
      type="button"
      aria-label={file.name + ' 크게 보기'}
      aria-pressed={selected}
      onClick={open}
    >
      {url && <img alt="" src={url} />}
    </IconButton>
  );
}

export default function Capture({
  onReview,onScan,initialShot,
}: {
  initialShot?:File|null;
  onScan:(file:File)=>void;
  onReview: (files: File[]) => void;
}) {
  const [shots, setShots] = useState<File[]>(initialShot?[initialShot]:[]);
  const [active, setActive] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [facing,setFacing]=useState<Facing>('environment');
  const [canSwitch,setCanSwitch]=useState(false);
  const [viewing,setViewing]=useState<File|null>(null);
  // What the low-resolution sample says about the last manual shot. Advice only: the photo is kept.
  const [advice,setAdvice]=useState<{file:File;text:string}|null>(null);
  const native = useRef<HTMLInputElement>(null);
  const recording = useRef<MediaStream | null>(null);
  const live = useRef(true);
  const lock = useRef(false);
  const video = useRef<HTMLVideoElement>(null);
  const album = useRef<HTMLInputElement>(null);
  const sequence = useRef(0);
  const [meter]=useState(createMeter);
  const [automatic,setAutomatic]=useState(false);
  const [hint,setHint]=useState('');
  const refs=useScanIndex(automatic);
  const currentRefs=useRef(refs);
  useEffect(()=>{currentRefs.current=refs},[refs]);
  const full=shots.length>=24;
  useEffect(()=>{
    if(!automatic||!active||busy||full||viewing)return;
    const preview=document.createElement('canvas');
    preview.width=frameWidth;
    preview.height=frameHeight;
    const ctx=preview.getContext('2d',{willReadFrequently:true});
    function pause(){
      meter.reset();
      if(document.hidden)setAutomatic(false);
    }
    let lastTime=-1,tick=0,notice='';
    const small=document.createElement('canvas');
    const brush=small.getContext('2d',{willReadFrequently:true});

    const timer=window.setInterval(()=>{
      const source=video.current;
      if(document.hidden||lock.current||!source||source.readyState<2||source.paused||lastTime===source.currentTime)return;
      lastTime=source.currentTime;
      try{
        if(!ctx)throw new Error();
        const crop=visible(source);
        ctx.drawImage(source,crop.x,crop.y,crop.w,crop.h,0,0,frameWidth,frameHeight);
        const pixels=ctx.getImageData(0,0,frameWidth,frameHeight).data;
        const sample=meter.read(pixels,performance.now());
        if(brush&&tick++%3===0&&source.videoWidth&&source.videoHeight){
          const scale=192/Math.max(crop.w,crop.h);
          const w=small.width=Math.max(1,Math.round(crop.w*scale));
          const h=small.height=Math.max(1,Math.round(crop.h*scale));
          brush.drawImage(source,crop.x,crop.y,crop.w,crop.h,0,0,w,h);
          const parts=scanFrame(brush.getImageData(0,0,w,h).data,w,h).filter(Boolean);
          const names=parts.map(part=>closestScan(part,currentRefs.current??[])).filter(Boolean);
          notice=names.length>1?'내 옷과 비슷한 후보 '+names.length+'벌':names.length?'비슷한 옷 · '+names[0]:parts.length>1?parts.length+'개 영역 감지':'';
        }
        setHint([sample.hint.startsWith('비슷한 컷')&&notice?'다음 옷으로':sample.hint,notice].filter(Boolean).join(' · '));
        if(sample.ready)void capture(pixels);
      }catch{
        setAutomatic(false);
        setError('자동 촬영을 사용할 수 없어요. 셔터를 눌러 주세요.');
      }
    },120);
    document.addEventListener('visibilitychange',pause);
    return ()=>{
      clearInterval(timer);
      meter.reset();
      document.removeEventListener('visibilitychange',pause);
    };
  },[automatic,active,busy,full,meter,viewing]);

  function stop() {
    recording.current?.getTracks().forEach((track) => track.stop());
    recording.current = null;
  }
  useEffect(() => {
    live.current = true;
    void enable();
    // Phones pause or end the camera in the background; resume it, or reopen it when the track is gone.
    const resume=()=>{
      if(document.hidden||!recording.current)return;
      if(recording.current.getVideoTracks().some(t=>t.readyState==='live'))void video.current?.play().catch(()=>{});
      else lost();
    };
    document.addEventListener('visibilitychange',resume);
    return () => {
      document.removeEventListener('visibilitychange',resume);
      live.current = false;
      stop();
    };
  }, []);
  function lost(){
    if(!live.current)return;
    stop();
    setAutomatic(false);
    setActive(false);
    setError('카메라 연결이 끊겼어요. 이미 찍은 사진은 남아 있으니, 다시 연결하거나 앨범에서 골라 주세요.');
  }
  useEffect(() => {
    const player = video.current;
    if (active && player && recording.current) {
      player.srcObject = recording.current;
      void player.play().catch(() => {});
    }
  }, [active,facing]);
  async function enable(side:Facing=facing) {
    if (requesting) return;
    setRequesting(true);
    setError('');
    try {
      if (!navigator.mediaDevices?.getUserMedia)
        throw new Error(
          '이 브라우저에서 카메라를 열 수 없어요. 앨범에서 사진을 골라 주세요.',
        );
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: side },
          width: { ideal: 1600 },
          height: { ideal: 2000 },
        },
        audio: false,
      });
      if (!live.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      stop();
      recording.current = stream;
      stream.getVideoTracks()[0]?.addEventListener('ended',()=>{if(recording.current===stream)lost()});
      if(video.current)video.current.srcObject=stream;
      setFacing(side);
      setActive(true);
      // Device labels and counts are only reliable once permission is granted.
      const devices=await navigator.mediaDevices.enumerateDevices().catch(()=>[]);
      if(live.current)setCanSwitch(devices.filter(d=>d.kind==='videoinput').length>1);
    } catch (err) {
      if (live.current && !recording.current) setActive(false);
      if (live.current)
        setError(
          err instanceof DOMException && err.name === 'NotAllowedError'
            ? '카메라 접근이 꺼져 있어요. 브라우저의 사이트 설정에서 카메라를 허용하거나, 아래에서 앨범을 선택해 주세요.'
            : '카메라를 사용할 수 없어요. 카메라 연결을 확인하거나 앨범에서 사진을 골라 주세요.',
        );
    } finally {
      if (live.current) setRequesting(false);
    }
  }
  function switchCamera(){
    setAutomatic(false);
    // iOS allows one open camera at a time, so release the current one first.
    stop();
    void enable(facing==='environment'?'user':'environment');
  }
  function remove(file:File){
    meter.forget(file);
    setShots(current=>current.filter(f=>f!==file));
    setViewing(null);
    setAdvice(current=>current?.file===file?null:current);
  }
  async function capture(sample?:Uint8ClampedArray) {
    const source = video.current;
    if (lock.current || !source?.videoWidth || shots.length >= 24) return;
    lock.current = true;
    if(!sample)setAutomatic(false);
    setError('');
    setBusy(true);
    try {
      const crop = visible(source);
      const frame = document.createElement('canvas');
      const factor = Math.min(
        1,
        1800 / Math.max(crop.w, crop.h),
      );
      frame.width = Math.round(crop.w * factor);
      frame.height = Math.round(crop.h * factor);
      const ctx = frame.getContext('2d');
      if (!ctx) throw new Error('촬영 화면을 읽지 못했어요.');
      ctx.drawImage(source, crop.x, crop.y, crop.w, crop.h, 0, 0, frame.width, frame.height);
      let note='';
      if(!sample){
        const small=document.createElement('canvas');
        small.width=frameWidth;small.height=frameHeight;
        const brush=small.getContext('2d');
        brush?.drawImage(frame,0,0,frameWidth,frameHeight);
        if(brush)note=quality(brush.getImageData(0,0,frameWidth,frameHeight).data);
      }
      const blob = await new Promise<Blob>((resolve, reject) =>
        frame.toBlob(
          (b) =>
            b ? resolve(b) : reject(new Error('사진을 저장하지 못했어요.')),
          'image/jpeg',
          0.9,
        ),
      );
      const file = new File(
        [blob],
        '촬영 의류 ' + ++sequence.current + '.jpg',
        { type: 'image/jpeg' },
      );
      if (live.current) {
        if(sample)meter.remember(file,sample);
        setAdvice(note?{file,text:note}:null);
        if(shots.length>=23)setAutomatic(false);
        setShots(current=>current.length<24?[...current,file]:current);
      }
    } catch (err) {
      if (live.current) {setAutomatic(false);setError(message(err));}
    } finally {
      lock.current = false;
      if (live.current) setBusy(false);
    }
  }
  const append = (files: FileList | null) => {
    if (!files?.length) return;
    const room = 24 - shots.length;
    const chosen = Array.from(files);
    if (chosen.length > room)
      setError(
        '한번에 24장까지 확인할 수 있어요. 남은 사진은 다음에 추가해 주세요.',
      );
    setShots((current) => [...current, ...chosen.slice(0, room)]);
  };
  return (
    <div className="wc wc-capture">
      <div className="wc-viewfinder">
        {active ? (
          <video
            ref={video}
            autoPlay
            muted
            playsInline
            aria-label="카메라 미리보기"
          />
        ) : (
          <div className="wc-finder-start">
            <Icon name="camera" size={34} />
            {requesting?<span role="status">카메라 연결 중</span>:<>
              <Button variant="secondary" onClick={()=>void enable()}>다시 연결</Button>
              {matchMedia('(pointer:coarse)').matches&&<Button variant="secondary" onClick={()=>native.current?.click()}>기본 카메라 앱으로 촬영</Button>}
            </>}
          </div>
        )}
        <div className="wc-reticle" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </div>
        {viewing&&<div className="wc-shot-review" role="group" aria-label="촬영한 사진 확인">
          <ShotView file={viewing}/>
          <div><Button variant="secondary" onClick={()=>remove(viewing)}>삭제하고 다시 찍기</Button>
            <Button variant="secondary" onClick={()=>setViewing(null)}>계속 촬영</Button></div>
        </div>}
        {active&&canSwitch&&!viewing&&<button type="button" className="wc-switch" aria-label={facing==='environment'?'전면 카메라로 바꾸기':'후면 카메라로 바꾸기'} disabled={requesting||busy} onClick={switchCamera}><PiCameraRotate/></button>}
        {active&&!full&&!viewing&&<button type="button" className="wc-auto-shot" aria-label="자동 촬영" aria-pressed={automatic}
          onClick={()=>{setHint('옷이 겹치지 않게 보여주세요');setAutomatic(!automatic)}}>
          {automatic?'자동 촬영 중지':'자동 촬영'}
        </button>}
        {automatic&&!full&&!viewing&&<span className="wc-auto-hint" role="status">{hint}</span>}
        {shots.length>0&&active&&!viewing&&<i key={shots.length} className="wc-blink" aria-hidden="true"/>}
        {!viewing&&<span className="wc-counter">{shots.length} / 24</span>}
      </div>
      {error && (
        <p role="alert" className="wc-alert">
          {error}
        </p>
      )}
      {advice&&!viewing&&<p role="status" className="wc-shot-advice"><span>방금 사진을 확인해 보세요 · {advice.text}</span>
        <Button onClick={()=>setViewing(advice.file)}>사진 보기</Button></p>}
      <div className="wc-shutterbar">
        <Button variant="custom"
          className="wc-tool"
          onClick={() => {setAutomatic(false);album.current?.click()}}
          disabled={busy || full}
        >
          <Icon name="photo" />
          앨범
        </Button>
        <Button variant="custom"
          className="wc-shutter"
          disabled={!active || requesting || busy || !!viewing || shots.length >= 24}
          aria-label="사진 촬영"
          onClick={()=>void capture()}
        >
          <i />
        </Button>
        <Button variant="custom"
          className="wc-tool"
          disabled={!shots.length||busy}
          onClick={() => onReview(shots)}
        >
          <Icon name="check" />
          확인
        </Button>
      </div>
      <input hidden ref={native} type="file" aria-label="기본 카메라 앱으로 촬영" accept="image/*" capture="environment"
        onChange={e=>{append(e.target.files);e.target.value='';}}/>
      <input
        hidden
        ref={album}
        type="file"
        aria-label="촬영 대신 앨범 사진 선택"
        multiple
        accept={IMAGE_ACCEPT}
        onChange={(e) => {
          append(e.target.files);
          e.target.value = '';
        }}
      />
      {shots.length > 0 && (
        <>
          {shots.length===1&&<Button disabled={busy} onClick={()=>onScan(shots[0])}>여러 벌 찾기</Button>}
          <div className="wc-film">
            {shots.map((file, i) => (
              <Shot
                key={file.name + file.lastModified + i}
                file={file}
                selected={viewing===file}
                open={()=>{setAutomatic(false);setViewing(viewing===file?null:file);}}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
