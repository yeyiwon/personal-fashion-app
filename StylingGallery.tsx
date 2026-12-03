import { Select } from "./ui/choices";
import { IconButton, Button } from "./ui/controls";
import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { GarmentPhoto, Icon, Sheet } from './presentation';
import { occasions, type Conditions } from './lookEngine';
import type { StudioGarment } from './studio';
import './styling-gallery.css';

const slots: Record<string, string> = {
  상의: 'top',
  하의: 'bottom',
  아우터: 'outer',
  원피스: 'dress',
  신발: 'shoes',
  가방: 'bag',
  기타: 'extra',
};

function changeLook(update: () => void) {
  if (
    !document.startViewTransition ||
    matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    update();
    return;
  }
  document.startViewTransition(() => flushSync(update));
}

interface Props {
  conditions: Conditions;
  changeOccasion: (occasion: Conditions['occasion']) => void;
  weather: () => void;
  result: boolean;
  items: StudioGarment[];
  wardrobe: StudioGarment[];
  pinned: string[];
  fix: (id: string) => void;
  swap: (id: string) => void;
  select: (id: string) => void;
  selected?: StudioGarment;
  variation: number;
  total: number;
  custom: boolean;
  choose: (index: number) => void;
  shuffle: () => void;
  openResult: () => void;
  resultActions: ReactNode;
  empty: ReactNode;
}

export default function StylingGallery({
  conditions,
  changeOccasion,
  weather,
  result,
  items,
  wardrobe,
  pinned,
  fix,
  swap,
  select,
  selected,
  variation,
  total,
  custom,
  choose,
  shuffle,
  openResult,
  resultActions,
  empty,
}: Props) {
  const [sheet, setSheet] = useState<'garment' | 'outfit' | null>(null);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const skipClick = useRef(false);
  const current = variation < total ? variation : 0;
  function turn(direction: number) {
    if (!result && total > 1)
      changeLook(() => choose((current + direction + total) % total));
  }
  function inspect(id: string) {
    select(id);
    setSheet('garment');
  }
  const accent = (items.find((g) => g.category === '가방') ?? items[0])?.color;
  const alternatives =
    selected &&
    wardrobe.filter(
      (g) => g.id !== selected.id && g.category === selected.category,
    );
  return (
    <section
      className="styling-gallery"
      style={{ '--cloth-tone': accent } as CSSProperties}
    >
      <header className="styling-heading">
        <h1>{result ? '코디 결과' : 'AI 코디'}</h1>
        {!result && (
          <IconButton
            onClick={weather}
            aria-label={conditions.weather + ' · 날씨와 일정 설정'}
          >
            <Icon name="weather" size={18} />
            {conditions.weather}
            <Icon name="down" size={13} />
          </IconButton>
        )}
      </header>
      {!result && (
        <div className="styling-occasions" role="group" aria-label="입을 상황">
          {occasions.map((value) => (
            <Button variant="custom"
              key={value}
              aria-pressed={value === conditions.occasion}
              onClick={() => changeLook(() => changeOccasion(value))}
            >
              {value}
            </Button>
          ))}
        </div>
      )}
      {items.length ? (
        <>
          <div className="styling-stage">
            <div className="styling-folio">
              <span aria-live="polite" aria-atomic="true">
                {result ? (
                  conditions.occasion + ' 코디'
                ) : custom ? (
                  '편집한 코디'
                ) : (
                  <>
                    <span className="recommendation-steps" aria-hidden="true">
                      {Array.from({ length: total }, (_, i) => <i key={i} data-current={i === current || undefined} />)}
                    </span>
                    <span className="visually-hidden">
                      추천 {total}개 중 {current + 1}번째
                    </span>
                  </>
                )}
              </span>
              {!result && total > 1 && (
                <div className="folio-arrows">
                  <IconButton onClick={() => turn(-1)} aria-label="이전 추천">
                    <Icon name="back" size={18} />
                  </IconButton>
                  <IconButton onClick={() => turn(1)} aria-label="다음 추천">
                    <Icon name="right" size={18} />
                  </IconButton>
                </div>
              )}
            </div>
            <div
              className="styling-flatlay"
              role="group"
              aria-label="코디 구성 의류"
              data-solo={items.length === 1 || undefined}
              data-outer={
                items.some((g) => g.category === '아우터') || undefined
              }
              onPointerDown={(e) => {
                if (!e.isPrimary || e.button !== 0) return;
                origin.current = { x: e.clientX, y: e.clientY };
                skipClick.current = false;
              }}
              onPointerCancel={() => {
                origin.current = null;
              }}
              onPointerUp={(e) => {
                const point = origin.current;
                origin.current = null;
                if (!point || result || total < 2) return;
                const dx = e.clientX - point.x;
                if (
                  Math.abs(dx) > 42 &&
                  Math.abs(dx) > Math.abs(e.clientY - point.y) * 1.5
                ) {
                  skipClick.current = true;
                  turn(dx < 0 ? 1 : -1);
                }
              }}
              onClickCapture={(e) => {
                if (skipClick.current && e.detail > 0) {
                  e.preventDefault();
                  e.stopPropagation();
                  skipClick.current = false;
                }
              }}
            >
              {items.map((g) => (
                <Button variant="custom"
                  className={'styling-piece piece-' + slots[g.category]}
                  key={g.id}
                  aria-label={g.name + ' 선택'}
                  onClick={() => inspect(g.id)}
                  style={{ viewTransitionName: 'styling-' + slots[g.category] }}
                >
                  <GarmentPhoto item={g} cutout />
                  {pinned.includes(g.id) && (
                    <span className="piece-pin" aria-label="고정됨">
                      <Icon name="pin" size={13} />
                    </span>
                  )}
                </Button>
              ))}
            </div>
            <div className="styling-caption">
              <span className="styling-palette" aria-label="구성 의류 색상">
                {items.map((g) => (
                  <i
                    key={g.id}
                    title={g.name}
                    style={{ backgroundColor: g.color }}
                  />
                ))}
              </span>
              {!result && (
                <Button onClick={() => changeLook(shuffle)}>
                  <Icon name="shuffle" size={16} />
                  랜덤 조합
                </Button>
              )}
            </div>
          </div>
          <div className="styling-toolbar">
            <Button variant="custom"
              className="styling-items"
              onClick={() => setSheet('outfit')}
            >
              구성 의류 <b>{items.length}</b>
              <Icon name="down" size={13} />
            </Button>
            {!result && (
              <Button variant="primary" className="styling-primary" onClick={openResult}>
                코디 결과 보기 <Icon name="arrow" size={17} />
              </Button>
            )}
          </div>
          {result && (
            <div className="styling-result-actions">{resultActions}</div>
          )}
        </>
      ) : (
        empty
      )}
      {sheet && (
        <Sheet
          title={sheet === 'outfit' ? '구성 의류' : (selected?.name ?? '의류')}
          onClose={() => setSheet(null)}
        >
          <div className="styling-sheet">
            {sheet === 'outfit' ? (
              <>
                {items.map((g) => (
                  <Button variant="custom"
                    key={g.id}
                    className="styling-row"
                    onClick={() => inspect(g.id)}
                  >
                    <GarmentPhoto item={g} cutout />
                    <span>
                      <small>{g.category}</small>
                      {g.name}
                    </span>
                    <Icon
                      name={pinned.includes(g.id) ? 'pin' : 'right'}
                      size={16}
                    />
                  </Button>
                ))}
                {!result && (
                  <label className="lk-label">
                    꼭 입을 옷
                    <Select aria-label="꼭 입을 옷"
                      value=""
                      onValueChange={choice => {
                        const id = choice;
                        if (!id) return;
                        if (!pinned.includes(id)) fix(id);
                        inspect(id);
                      }}
                    >
                      <option value="">옷장에서 골라 고정</option>
                      {wardrobe.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </Select>
                  </label>
                )}
                <p>이 기기에서 날씨·상황·취향을 반영해 추천해요.</p>
              </>
            ) : (
              selected && (
                <>
                  <div className="styling-selected">
                    <GarmentPhoto item={selected} cutout />
                    <div>
                      <p>
                        {[selected.category, selected.material]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                      <Button variant="custom"
                        className="styling-fix"
                        aria-pressed={pinned.includes(selected.id)}
                        onClick={() => fix(selected.id)}
                      >
                        <Icon name="pin" size={15} />
                        {pinned.includes(selected.id)
                          ? '고정 해제'
                          : '이 옷 고정'}
                      </Button>
                    </div>
                  </div>
                  {!pinned.includes(selected.id) && !!alternatives?.length && (
                    <>
                      <h3>바꿔 입기</h3>
                      {alternatives.map((g) => (
                        <Button variant="custom"
                          className="styling-row"
                          key={g.id}
                          onClick={() => {
                            swap(g.id);
                            setSheet(null);
                          }}
                        >
                          <GarmentPhoto item={g} cutout />
                          <span>{g.name}</span>
                          <Icon name="right" size={15} />
                        </Button>
                      ))}
                    </>
                  )}
                  <Button variant="custom"
                    className="styling-all"
                    onClick={() => setSheet('outfit')}
                  >
                    구성 의류 모두 보기 <Icon name="right" size={14} />
                  </Button>
                </>
              )
            )}
          </div>
        </Sheet>
      )}
    </section>
  );
}
