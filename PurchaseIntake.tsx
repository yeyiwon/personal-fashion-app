import {destinations,placements,type Ownership} from './productEvidence';
import {Spinner} from './ui/Spinner';
import {DateRangePicker} from './ui/DateRangePicker';
import { Select } from "./ui/choices";
import { Button, Disclosure, TextField } from "./ui/controls";
import { useEffect, useRef, useState, type FormEvent } from 'react';
import ReceiptImport, {
  DemoPurchaseRows,
  type ReceiptChannel,
} from './ReceiptImport';
import {swatches} from './fashionColors';
import { productLinkDetails,receiptDetails } from './purchaseReview';
import {readLabel} from './readLabel';
import { separatePhoto } from './photoTools';
import { readReceiptMessage } from './receiptMessage';
import { portableSha256 } from './images';
import { CATEGORIES,categoryLabel, type Category,type Garment } from './domain';
import { IMAGE_ACCEPT, localImageProcessor } from './images';
import { addPurchaseGarment, addGarmentWithoutPhoto, addGarment } from './storage';
import { GarmentPhoto, Icon, message, usePhoto } from './presentation';
import { useStudio, testWardrobe, type PageProps } from './studio';

import { categoryFromText } from './localVision';

export default function PurchaseIntake({ page, go, embedded=false, autoAnalyze=true, destination, receiptEntry=false, manualReceipt=false, onCapture,onComplete,onSaving,manualUrl }: PageProps & {destination?:Ownership;receiptEntry?:boolean;manualReceipt?:boolean;onCapture?:()=>void;manualUrl?:string;embedded?:boolean;autoAnalyze?:boolean;onComplete?:(garment:Garment)=>void;onSaving?:(value:boolean)=>void}) {
  const { mode, setMode, garments, refresh, setActiveGarmentId, notify } =
    useStudio();
  const [purchaseForm, open] = useState(receiptEntry);
  const [channel, setChannel] = useState<ReceiptChannel | null>(null);
  const [mail, setMail] = useState<{ text: string; file: File } | null>(null);
  const [ownership,setOwnership]=useState<Ownership>(destination??'owned');
  const [name, setName] = useState('');
  const [url,setUrl]=useState(manualUrl??'');
  const [shop,setShop]=useState(manualUrl?productLinkDetails(manualUrl)?.shop??'':'');
  const [date, setDate] = useState('');
  const [category, setCategory] = useState<Category|''>('');
  const [price, setPrice] = useState('');
  const [photo, setPhoto] = useState<File>();
  const [color,setColor]=useState('');
  const receiptInput=useRef<HTMLInputElement>(null),photoInput=useRef<HTMLInputElement>(null);
  const [receipt, setReceipt] = useState<File>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const preview = usePhoto(receipt ?? null);
  const garmentPreview = usePhoto(photo ?? null);
  const isLink = page === 'purchase-link';
  const editing = isLink || purchaseForm;
  const [reviewing,setReviewing]=useState(manualUrl!==undefined||manualReceipt),[reading,setReading]=useState(false),[analysis,setAnalysis]=useState(manualUrl?'자동 조회가 어려워요. 상품 페이지에서 확인한 정보를 입력해 주세요.':'');
  const pending=useRef<AbortController|null>(null);
  useEffect(()=>()=>{pending.current?.abort();},[page]);
  function fillEvidence(text:string) {
    const row=receiptDetails(text);
    setName(row.name);setShop(row.shop);setPrice(row.price);setCategory(autoAnalyze?categoryFromText(row.name)??'':'');
    return !!(row.name||row.shop||row.price);
  }
  async function reviewCapture(f:File) {
    pending.current?.abort();const run=new AbortController();pending.current=run;
    setReceipt(f);setReading(true);setReviewing(false);setError('');setAnalysis('');
    if(!autoAnalyze){setReading(false);setReviewing(true);return;}
    try {
      const text=await readLabel(f,AbortSignal.any([run.signal,AbortSignal.timeout(35000)]));
      if(run.signal.aborted)return;
      setAnalysis(fillEvidence(text)?'읽어 온 구매 정보를 확인해 주세요.':'자동으로 확인된 항목이 없어요. 캡처를 보며 입력해 주세요.');
    } catch {if(!run.signal.aborted){fillEvidence('');setAnalysis('문자를 읽지 못했어요. 내용을 직접 확인해 주세요.');}}
    finally {if(!run.signal.aborted){setReading(false);setReviewing(true);}}
  }
  function reviewLink() {
    const row=productLinkDetails(url);
    if(!row){setError('상품 페이지 주소를 확인해 주세요.');return;}
    setShop(row.shop);setError('');setReviewing(true);
    setAnalysis('판매처 주소를 확인했어요. 페이지에서 확인한 상품 이름을 입력해 주세요.');
  }
  const records = garments.filter(
    (g) => g.purchase || (mode === 'sample' && g.price !== null),
  );
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (lock.current) return;
    if(!photo&&!color){setError('사진이 없으면 옷의 대표색을 선택해 주세요.');return;}
    if(!category){setError('분류를 선택해 주세요.');return;}
    if (!embedded && mode !== 'personal') {
      setMode('personal');
      return;
    }
    lock.current = true;
    setBusy(true);onSaving?.(true);
    setError('');
    try {
      const evidence = mail?.file ?? receipt;
      const sourceKey = evidence
        ? portableSha256(await evidence.arrayBuffer()) +
          ':' +
          name.trim().toLocaleLowerCase()
        : undefined;
      const draft = {
        ownership,
        name,
        category,
        color:photo?undefined:color,
        price: price === '' || (isLink && ownership!=='owned') ? null : Number(price),
        ...(isLink && url.trim().startsWith('https://') ? {product:{match:'unidentified' as const,method:'link' as const,url:url.trim()}} : {}),
        purchase: isLink && ownership!=='owned' ? undefined : {
          url: url.trim(),
          shop: shop.trim(),
          purchasedAt: date,
          sourceKey,
        },
      };
      const image = photo ? await localImageProcessor.prepare(photo) : null;
      let keptOriginal = false;
      if (image && autoAnalyze) {
        try {
          const mask = await separatePhoto(image.original, AbortSignal.timeout(35000), category === '가방');
          if(mask.needsReview){image.maskStatus='pending';keptOriginal=true;}
          else {image.preview=mask.preview;image.color=mask.color;image.maskStatus='ready';}
        } catch { image.maskStatus='pending';keptOriginal = true; }
      }
      const item = image
        ? await addGarment(draft, image)
        : draft.purchase ? await addPurchaseGarment(draft) : await addGarmentWithoutPhoto(draft);
      await refresh();
      setActiveGarmentId(item.id);
      notify(isLink&&ownership!=='owned'?placements[ownership]+'로 저장했어요.':keptOriginal ? '배경을 분리하기 어려워 원본 사진과 구매 정보를 저장했어요.' : '구매 정보와 함께 내 옷장에 등록했어요.');
      if(onComplete)onComplete(item);else go('garment');
    } catch (err) {
      setError(message(err));
    } finally {
      lock.current = false;
      setBusy(false);onSaving?.(false);
    }
  }
  async function readMail(file: File) {
    try {
      const local = await readReceiptMessage(file);
      setMode('personal');
      setMail(local);fillEvidence(local.text);setReviewing(true);
      setError('');
      setChannel(null);
      open(true);
    } catch (e) {
      setChannel(null);
      setError(message(e));
    }
  }
  if (channel)
    return (
      <ReceiptImport
        key={channel}
        channel={channel}
        close={() => setChannel(null)}
        readMail={(f) => void readMail(f)}
      />
    );
  if (!editing)
    return (
      <div className="wc purchase-journal">
        <div className="wc-title">
          <div>
            <h1>구매 내역</h1>
            <p>
              {mode === 'sample'
                ? '샘플 옷장'
                : records.length + '건의 구매 기록'}
            </p>
          </div>
        </div>
        <div className="capture-choices purchase-choices">
          <Button
            onClick={() => {
              setMode('personal');
              if(onCapture)onCapture();else open(true);
            }}
          >
            <Icon name="photo" size={22} /><strong>캡처로 등록</strong><small>구매 화면이나 영수증</small>
          </Button>
          <Button
            onClick={() => {
              setMode('personal');
              go('purchase-link');
            }}
          >
            <Icon name="diagonal" size={22} /><strong>상품 링크 입력</strong><small>판매처 주소로 기록</small>
          </Button>
        </div>
        <div className="wc-list">
          {(
            [
              ['email', '이메일 주문서', '.eml 파일 가져오기'],
              ['mall', '승인 쇼핑몰', '샘플 주문 가져오기'],
            ] as const
          ).filter(([key]) => key === 'email' || testWardrobe).map(([key, title, desc]) => (
            <Button variant="custom"
              className="wc-row"
              key={key}
              onClick={() => setChannel(key)}
            >
              <Icon name="layer" />
              <span>
                <strong>{title}</strong>
                <small>{desc}</small>
              </span>
              <Icon name="right" size={16} />
            </Button>
          ))}
        </div>
        {error && (
          <p className="wc-alert" role="alert">
            {error}
          </p>
        )}
        {mode === 'sample' && <DemoPurchaseRows go={go} />}
        {records.length ? (
          <div className="wc-ledger"><h2>구매한 옷</h2>
            {records.slice().sort((a,b) => (b.purchase?.purchasedAt ?? b.createdAt).localeCompare(a.purchase?.purchasedAt ?? a.createdAt)).map((item) => (
              <Button
                key={item.id}
                onClick={() => {
                  setActiveGarmentId(item.id);
                  go('garment');
                }}
              >
                <span className="wc-ledger-img">
                  <GarmentPhoto item={item} />
                </span>
                <span>
                  <strong>{item.name}</strong>
                  <small>
                    {item.purchase?.shop || item.category}{' '}
                    {item.purchase?.purchasedAt || (mode==='sample'?'· 샘플':'')}
                  </small>
                </span>
                <b>
                  {item.price === null
                    ? '금액 미입력'
                    : item.price.toLocaleString('ko-KR') + '원'}
                </b>
              </Button>
            ))}
          </div>
        ) : mode === 'sample' ? null : (
          <div className="wc-empty">
            <Icon name="save" size={31} />
            <h2>구매 기록이 없어요</h2>
            <p>첫 구매 내역이나 상품 링크를 입력해 보세요.</p>
          </div>
        )}
      </div>
    );
  return (
    <div className="wc wc-narrow">
      {!receiptEntry&&<div className="wc-title">
        <div>
          <h1>{isLink ? '상품 링크 등록' : '구매 내역 등록'}</h1>
          <p>확인한 상품 정보를 내 옷장에 보관해요.</p>
        </div>
      </div>}
      {mode === 'sample' && !embedded ? (
        <div className="wc-empty">
          <p>구매 정보는 개인 옷장에 저장해요.</p>
          <Button variant="primary" className="wc-solid" onClick={() => setMode('personal')}>
            내 옷장에서 등록하기
          </Button>
        </div>
      ) : (
        <form className="wc-fields" onSubmit={e=>{if(!reviewing){e.preventDefault();if(isLink)reviewLink();return;}void submit(e);}}>
          {mail && (
            <Disclosure title={<> 선택한 주문 이메일 </>} defaultOpen>

              <pre className="wc-mail">{mail.text}</pre>
              <p className="wc-hint">
                확인할 상품 정보만 아래에 입력해 주세요. 이메일 본문은 저장되지
                않아요.
              </p>
            </Disclosure>
          )}
          {isLink ? (
            <label>
              상품 링크
              <TextField
                required
                type="url"
                placeholder="https://shop.example.com/item"
                maxLength={2048}
                value={url}
                onChange={(e) => {setUrl(e.target.value);setReviewing(false);}}
              />
            </label>
          ) : (
            <>
              <div role="group" aria-label="구매 내역 캡처" className="purchase-photo-field">
                {receiptEntry&&!reviewing&&<Button type="button" onClick={()=>setChannel('email')}>이메일 주문서 가져오기</Button>}
                <span>구매 내역 캡처 <small>선택 · 이 화면에서만 확인</small></span>
                <Button type="button" onClick={()=>receiptInput.current?.click()}><Icon name="photo"/>{receipt?'캡처 변경':'캡처 선택'}</Button>
                <input hidden ref={receiptInput}
                  type="file"
                  accept={IMAGE_ACCEPT}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f && f.size > 16 * 1024 * 1024) {
                      setError('16MB 이하의 캡처를 선택해 주세요.');
                      e.target.value = '';
                      setReceipt(undefined);
                    } else {
                      if(f)void reviewCapture(f);
                      setError('');
                    }
                  }}
                />
              </div>
              {preview && (
                <img
                  className="wc-receipt"
                  src={preview}
                  alt="입력할 때 참고하는 구매 내역"
                />
              )}
            </>
          )}
          {reading && <p role="status"><Spinner/> 캡처에서 구매 정보를 읽는 중…</p>}
          {isLink && !reviewing && <Button variant="primary" className="wc-solid" type="button" onClick={reviewLink}>상품 정보 확인</Button>}
          {!isLink && !reviewing && !reading && <Button className="wc-text" type="button" onClick={()=>setReviewing(true)}>직접 입력</Button>}
          {analysis && <p role="status">{analysis}</p>}
          {reviewing && <>
          {isLink&&destination!=='candidate'&&<label>저장 위치<Select aria-label="저장 위치" value={ownership} onValueChange={v=>setOwnership(v as Ownership)}>{Object.entries(destinations).map(([v,l])=><option value={v} key={v}>{l}</option>)}</Select></label>}
          <label>
            상품 이름
            <TextField
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <div className="wc-cols">
            <label>
              분류
              <Select aria-label="분류"
                value={category}
                onValueChange={choice => setCategory(choice as Category)}
              >
                <option value="" disabled>종류 선택</option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{categoryLabel(c)}</option>
                ))}
              </Select>
            </label>
            {(!isLink || ownership==='owned') && <DateRangePicker label="구매일" single start={date} end={date} change={setDate}/>}
          </div>
          <label>
            판매처 <small>선택</small>
            <TextField
              maxLength={100}
              value={shop}
              onChange={(e) => setShop(e.target.value)}
            />
          </label>
          {(!isLink || ownership==='owned')&&<label>
            구매 가격 <small>선택 · 원</small>
            <TextField
              type="number"
              inputMode="numeric"
              min="0"
              max="9999999999"
              step="1"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
          </label>}
          {!isLink && (
            <label>
              상품 링크 <small>선택</small>
              <TextField
                type="url"
                maxLength={2048}
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://"
              />
            </label>
          )}
          {!photo&&<label>대표색<Select aria-label="대표색" value={color} onValueChange={setColor} required><option value="" disabled>대표색 선택</option>{swatches.map(s=><option key={s.hex} value={s.hex}>{s.name}</option>)}</Select></label>}
          <div role="group" aria-label="의류 사진" className="purchase-photo-field">
            <span>의류 사진 <small>선택 · 옷장에 저장</small></span>
            <Button type="button" onClick={()=>photoInput.current?.click()}><Icon name="photo"/>{photo?'사진 변경':'의류 사진 선택'}</Button>
            <input hidden ref={photoInput}
              type="file"
              accept={IMAGE_ACCEPT}
              onChange={(e) => setPhoto(e.target.files?.[0])}
            />
          </div>
          {garmentPreview && <img className="wc-receipt" src={garmentPreview} alt="등록할 상품 사진" />}
          <Button variant="primary" className="wc-solid full" disabled={busy || !category || (!photo&&!color)}>
            {busy ? '저장 중' : isLink && ownership!=='owned'?placements[ownership]+'로 저장':'옷장에 추가하기'}
          </Button></>}
          {error && <p className="wc-alert" role="alert">{error}</p>}
        </form>
      )}
    </div>
  );
}
