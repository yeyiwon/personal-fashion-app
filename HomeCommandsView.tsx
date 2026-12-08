import { Button } from "./ui/controls";
import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import { commands, fissionPose } from './homeCommands';
import { useHomeDesign } from './design/runtime';
import { Icon, haptic } from './presentation';
import { haptic as tactile } from './ui/haptics';
type Props = {
  actions?: ReadonlyArray<readonly [string, string, string]>;
  open: boolean;
  setOpen: (open: boolean) => void;
  choose: (id: string) => void;
  box: RefObject<HTMLDivElement | null>;
  panel: RefObject<HTMLDivElement | null>;
};
export default function HomeCommandsView({
  open,
  setOpen,
  choose,
  box,
  panel,
  actions = commands,
}: Props) {
  const d = useHomeDesign(),
    pull = d.homeControls === 'pull';
  const [aim, setAim] = useState<string | null>(null);
  const pointer = useRef<{
    id: number;
    x: number;
    y: number;
    drag: boolean;
  } | null>(null);
  const suppressClick = useRef(false),
    touch = useRef<number | null>(null);
  useEffect(() => {
    pointer.current = null;
    setAim(null);
  }, [pull]);
  useEffect(() => {
    if (!open) setAim(null);
  }, [open]);
  function targetAt(x: number, y: number) {
    let id: string | null = null,
      best = 38;
    const key = box.current?.querySelector('button')?.getBoundingClientRect();
    if (!key) return null;
    const poses = fissionPose(
      1,
      d,
      box.current?.closest<HTMLElement>('.space')?.clientWidth ?? 390,
    );
    poses.slice(0, actions.length).forEach((p, i) => {
      const distance = Math.hypot(
        x - key.x - key.width / 2 - p.x,
        y - key.y - key.height / 2 - p.y,
      );
      if (distance < best) {
        best = distance;
        id = actions[i][0];
      }
    });
    return id;
  }
  function start(e: ReactPointerEvent<HTMLButtonElement>) {
    suppressClick.current = false;
    if (!pull || !e.isPrimary || e.button !== 0) return;
    pointer.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      drag: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e: ReactPointerEvent<HTMLButtonElement>) {
    const p = pointer.current;
    if (!p || e.pointerId !== p.id) return;
    if (!p.drag && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 8) return;
    if (!p.drag) {
      p.drag = true;
      setOpen(true);
      tactile('lightImpact'); // drag start
    }
    setAim(targetAt(e.clientX, e.clientY));
  }
  function end(e: ReactPointerEvent<HTMLButtonElement>) {
    const p = pointer.current;
    if (!p || e.pointerId !== p.id) return;
    pointer.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId))
      e.currentTarget.releasePointerCapture(e.pointerId);
    if (!p.drag) return;
    suppressClick.current = true;
    const id =
      e.type === 'pointercancel' ? null : targetAt(e.clientX, e.clientY);
    setAim(null);
    if (id) {
      choose(id);
      haptic('selection');
    } else setOpen(false);
  }
  return (
    <div
      className={'space-menu' + (open ? ' open' : '')}
      data-hud
      ref={box}
      data-labels={d.commandLabels ?? 'context'}
    >
      <Button variant="custom"
        className="menu-key"
        aria-label={open ? '메뉴 닫기' : '메뉴 열기'}
        aria-expanded={open}
        aria-controls="space-menu-list"
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onClick={() => {
          if (suppressClick.current) {
            suppressClick.current = false;
            return;
          }
          setOpen(!open); // opening a menu is not a haptic moment
        }}
      >
        <Icon name={open ? 'close' : 'menu'} size={20} />
      </Button>
      <div
        className="menu-panel command-panel"
        ref={panel}
        inert={!open}
        aria-hidden={!open}
        id="space-menu-list"
      >
        <nav aria-label="스타일링 메뉴" className="command-field">
          {actions.map(([id, label, icon]) => (
            <a
              key={id}
              href={'#/' + id}
              aria-label={label}
              data-command={id}
              data-aim={aim === id || undefined}
              onPointerDown={(e) => {
                if (e.pointerType === 'touch') {
                  touch.current = e.timeStamp;
                  setAim(id);
                }
              }}
              onPointerCancel={() => {
                touch.current = null;
                setAim(null);
              }}
              onContextMenu={(e) => e.preventDefault()}
              onClick={(e) => {
                if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
                e.preventDefault();
                const down = touch.current;
                touch.current = null;
                if (e.detail > 0 && down !== null && e.timeStamp - down > 400) {
                  setAim(id);
                  return;
                }
                choose(id);
              }}
            >
              <Icon name={icon} size={20} />
              <span aria-hidden="true">{label}</span>
            </a>
          ))}
        </nav>
      </div>
    </div>
  );
}
