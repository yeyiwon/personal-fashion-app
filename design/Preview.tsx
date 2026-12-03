import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  channel,
  type PreviewConfig,
  type FrameLook,
  type Track,
} from './bridge';
import type { Section } from './tokens';
export type Surface = 'home' | 'closet' | 'wear' | 'palette' | 'menu-study';
export type Note = {
  id: string;
  x: number;
  y: number;
  text: string;
  surface: Surface;
};
export type Player = {
  navigate: (s: Surface) => void;
  cue: (track: Track | 'release', value: number) => void;
};
const devices = {
  '375': [375, 812],
  '390': [390, 844],
  '430': [430, 932],
} as const;
export type Device = keyof typeof devices;

type Props = PreviewConfig & {
  surface: Surface;
  device: Device;
  label: string;
  notes: Note[];
  look: FrameLook | null;
  onWorn: (look: FrameLook) => void;
  onOptics: (available: boolean) => void;
  onRoute: (route: string) => void;
  onPick: (s: Section) => void;
  onNote: (x: number, y: number) => void;
  onEdit: (n: Note) => void;
};
export const Preview = forwardRef<Player, Props>(function Preview(p, ref) {
  const frame = useRef<HTMLIFrameElement>(null),
    area = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.66),
    [ready, setReady] = useState(false);
  const latest = useRef(p);
  latest.current = p;
  const [w, h] = devices[p.device];
  function send(data: object) {
    frame.current?.contentWindow?.postMessage({ channel, ...data }, '*');
  }
  function sync() {
    const v = latest.current;
    send({
      type: 'config',
      design: v.design,
      section: v.section,
      tool: v.tool,
    });
    if (v.look) send({ type: 'look', look: v.look });
  }
  useImperativeHandle(
    ref,
    () => ({
      navigate(surface) {
        send({ type: 'navigate', surface });
      },
      cue(track, value) {
        send({ type: 'cue', track, value });
      },
    }),
    [],
  );
  useLayoutEffect(() => {
    const el = area.current!;
    const measure = () =>
      setScale(
        Math.min(
          1,
          Math.max(
            0.16,
            Math.min((el.clientWidth - 12) / w, (el.clientHeight - 12) / h),
          ),
        ),
      );
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, [w, h]);
  useEffect(() => {
    function receive(e: MessageEvent) {
      if (
        e.source !== frame.current?.contentWindow ||
        e.data?.channel !== channel
      )
        return;
      if (e.data.type === 'ready') {
        setReady(true);
        sync();
      }
      if (e.data.type === 'optics') latest.current.onOptics(e.data.available);
      if (e.data.type === 'worn') latest.current.onWorn(e.data.look);
      if (e.data.type === 'route') latest.current.onRoute(e.data.route);
      if (e.data.type === 'pick') latest.current.onPick(e.data.section);
      if (e.data.type === 'note') latest.current.onNote(e.data.x, e.data.y);
    }
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, []);
  useEffect(() => {
    sync();
  }, [p.design, p.tool, p.section, p.surface, p.look, ready]);
  const url = new URL(location.href);
  url.searchParams.set('studio-frame', '1');
  url.hash = '/' + p.surface;
  const inline = (window as Window & { belloFrameTemplate?: string })
    .belloFrameTemplate;
  return (
    <div ref={area} className="ds-viewport">
      <div
        className="ds-device"
        style={{ width: w * scale, height: h * scale }}
      >
        <div
          style={{ width: w, height: h, transform: 'scale(' + scale + ')' }}
          className="ds-device-inner"
        >
          <iframe
            ref={frame}
            title={p.label + ' 실제 BELLO 화면'}
            name={'bello-studio-frame-' + p.surface}
            src={inline ? undefined : url.href}
            srcDoc={inline?.replace(
              '<!--BELLO_START-->',
              '<script>window.belloStart="' + p.surface + '"<' + '/script>',
            )}
            onLoad={() => sync()}
          />
          {p.notes
            .filter((n) => n.surface === p.surface)
            .map((n, i) => (
              <button
                key={n.id}
                className="ds-pin"
                aria-label={'메모 ' + (i + 1) + ' ' + n.text}
                title={n.text}
                style={{ left: n.x * 100 + '%', top: n.y * 100 + '%' }}
                onClick={() => p.onEdit(n)}
              >
                {i + 1}
              </button>
            ))}
        </div>
      </div>
    </div>
  );
});
