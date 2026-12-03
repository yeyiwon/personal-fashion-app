import {useEffect,useRef} from 'react';

export function AppAtmosphere() {
  const field = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const sync = () => field.current?.toggleAttribute('data-paused', document.hidden);
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);
  return <div ref={field} className="app-atmosphere" aria-hidden="true" />;
}
