import { Slider, Button } from "./ui/controls";
import { useRef, useState, type PointerEvent } from 'react';
import { GarmentPhoto, Icon } from './presentation';
import { useScopedState, useStudio } from './studio';
import type { Category } from './domain';

type Placement = { id: string; x: number; y: number; width: number };
const startingPoint: Record<Category, [number, number, number]> = {
  상의: [50, 36, 33],
  아우터: [50, 36, 39],
  하의: [50, 62, 32],
  원피스: [50, 53, 38],
  신발: [50, 88, 23],
  가방: [67, 50, 20],
  기타: [62, 47, 13],
};
const limit = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n));

export function FittingMirror({
  photo,
  label,
  source,
  onPick,
  register,
}: {
  photo: string;
  label: string;
  source: string;
  onPick: (id: string) => void;
  register: () => void;
}) {
  const { garments } = useStudio();
  const [saved, setSaved] = useScopedState<Placement | null>(
    'fitting-layer-' + source,
    null,
  );
  const [moving, setMoving] = useState<Placement | null>(null);
  const [original, setOriginal] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    pointer: number;
    x: number;
    y: number;
    start: Placement;
  } | null>(null);
  const placement = moving ?? saved;
  const piece = garments.find((g) => g.id === placement?.id);
  function choose(id: string, category: Category) {
    const [x, y, width] = startingPoint[category];
    setOriginal(false);
    setSaved({ id, x, y, width });
    onPick(id);
  }
  function position(e: PointerEvent) {
    const rect = frame.current?.getBoundingClientRect(),
      grip = drag.current;
    if (!rect || !grip || e.pointerId !== grip.pointer) return null;
    return {
      ...grip.start,
      x: limit(
        grip.start.x + ((e.clientX - grip.x) * 100) / rect.width,
        0,
        100,
      ),
      y: limit(
        grip.start.y + ((e.clientY - grip.y) * 100) / rect.height,
        0,
        100,
      ),
    };
  }
  return (
    <section className="fit-mirror" aria-label="사진 피팅">
      <div className="mirror-stage">
        <div className="mirror-frame" ref={frame}>
          <img
            className="mirror-person"
            src={photo}
            alt={label}
            draggable={false}
          />
          {piece && placement && !original && (
            <Button variant="custom"
              className="mirror-piece"
              aria-label={piece.name + ' 위치 조절'}
              title="끌거나 방향키로 이동"
              style={{
                left: placement.x + '%',
                top: placement.y + '%',
                width: placement.width + '%',
              }}
              onPointerDown={(e) => {
                if (!e.isPrimary || e.button !== 0) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                drag.current = {
                  pointer: e.pointerId,
                  x: e.clientX,
                  y: e.clientY,
                  start: placement,
                };
              }}
              onPointerMove={(e) => {
                const next = position(e);
                if (next) setMoving(next);
              }}
              onPointerUp={(e) => {
                const next = position(e);
                if (next) {
                  setSaved(next);
                  setMoving(null);
                  drag.current = null;
                }
              }}
              onLostPointerCapture={() => {
                drag.current = null;
                setMoving(null);
              }}
              onKeyDown={(e) => {
                const delta: Record<string, [number, number]> = {
                  ArrowLeft: [-1, 0],
                  ArrowRight: [1, 0],
                  ArrowUp: [0, -1],
                  ArrowDown: [0, 1],
                };
                const d = delta[e.key];
                if (!d) return;
                e.preventDefault();
                setSaved({
                  ...placement,
                  x: limit(placement.x + d[0], 0, 100),
                  y: limit(placement.y + d[1], 0, 100),
                });
              }}
            >
              <GarmentPhoto item={piece} cutout />
            </Button>
          )}
        </div>
        <span className="mirror-source">{label}</span>
        {piece && (
          <Button variant="custom"
            className="mirror-compare"
            aria-pressed={original}
            onClick={() => setOriginal(!original)}
          >
            {original ? '겹쳐 보기' : '원본 보기'}
          </Button>
        )}
      </div>
      {piece && placement && (
        <div className="mirror-adjust">
          <label>
            옷 크기
            <Slider
              aria-label="겹친 옷 크기"

              min="8"
              max="78"
              value={placement.width}
              disabled={original}
              onChange={(e) =>
                setSaved({ ...placement, width: Number(e.target.value) })
              }
            />
          </label>
          <Button
            onClick={() => {
              setSaved(null);
              setOriginal(false);
            }}
          >
            옷 빼기
          </Button>
        </div>
      )}
      <div className="mirror-wardrobe">
        <div className="mirror-caption">
          <h2>옷 대보기</h2>
          <span>{piece?.name ?? '아래에서 한 벌을 고르세요'}</span>
        </div>
        {garments.length ? (
          <div className="mirror-rail at-picker" aria-label="겹쳐 볼 옷">
            {garments.map((g) => (
              <Button variant="custom"
                key={g.id}
                aria-pressed={piece?.id === g.id}
                disabled={g.photoUnavailable}
                onClick={() => choose(g.id, g.category)}
              >
                <div>
                  <GarmentPhoto item={g} cutout />
                  {piece?.id === g.id && (
                    <i>
                      <Icon name="check" size={12} />
                    </i>
                  )}
                </div>
                <small>{g.name}</small>
              </Button>
            ))}
          </div>
        ) : (
          <Button variant="custom" className="mirror-register" onClick={register}>
            첫 옷 등록
          </Button>
        )}
      </div>
    </section>
  );
}
