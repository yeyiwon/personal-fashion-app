// Personal intelligence inputs for a conversation turn, plus the memory commands every surface shares
// ("…기억해 줘", "…기억 지워 줘", stated tastes). Sensitive text is refused before anything is stored.
import { useScopedState, useStudio } from '../studio';
import { learnFeedback } from '../learning/feedback';
import { localDate } from '../lookEngine';
import { useJourneys } from '../journeys';
import { declaredTastes } from './declaredTaste';
import { sensitiveKind, sensitiveReply, type NoteMeta } from '../memoryRecords';
import { logTaste, type TasteEvent } from '../tasteModel';
import type { Feedback } from '../outfitHarmony';
import type { WearEntry } from '../styleJournal';
import type { BuildInput } from './llm/contextBuilder';

export type MemoryCommand = { handled: true; answer: string } | { handled: false };

export function usePersonalContext() {
  const [personalize] = useScopedState('agent.personalize', true);
  const [learnEdits] = useScopedState('agent.learnEdits', false);
  const [notes, setNotes] = useScopedState<string[]>('agent.notes', []);
  const [muted, setMuted] = useScopedState<string[]>('agent.omittedMemories', []);
  const [meta, setMeta] = useScopedState<Record<string, NoteMeta>>('agent.memoryMeta', {});
  const [favorites] = useScopedState<string[][]>('agent.favorites', []);
  const [manual] = useScopedState<Record<string, number>>('agent.manual', {});
  const [wear] = useScopedState<WearEntry[]>('look.wear', []);
  const [feedback] = useScopedState<Feedback[]>('look.feedback', []);
  const [logged, setLogged] = useScopedState<TasteEvent[]>('taste.events', []);
  const [suppressed] = useScopedState<string[]>('taste.suppressed', []);
  const [fit] = useScopedState<{ fit?: string }>('body.fitProfile', {});
  const { rows: trips } = useJourneys();
  const today = localDate();

  const personal: BuildInput['personal'] | undefined = personalize ? {
    notes, muted, meta, favorites, manual, learnEdits, wear, feedback, logged, suppressed, fit: fit.fit, today,
    trips: trips.map(t => ({ id: t.id, destination: t.destination, start: t.start, end: t.end })),
  } : undefined;

  function remember(list: string[], source: NoteMeta['source']) {
    const stamp = new Date().toISOString();
    setNotes(prev => [...new Set([...prev, ...list])]);
    setMeta(prev => ({ ...prev, ...Object.fromEntries(list.map(n => [n, prev[n] ?? { createdAt: stamp, confirmedAt: stamp, source }])) }));
  }

  /** Handles explicit memory requests; returns handled:false for everything else. */
  function memoryCommand(question: string): MemoryCommand {
    const q = question.trim();
    if (/기억/.test(q) && /지워|삭제|잊어/.test(q)) {
      const target = notes.filter(n => q.includes(n));
      if (target.length !== 1) return { handled: true, answer: '지울 내용을 그대로 적어 주세요. MY의 BELLO AI 기억에서도 고를 수 있어요.' };
      setMuted(prev => [...new Set([...prev, target[0]!])]);
      setNotes(prev => prev.filter(n => n !== target[0]));
      setMeta(prev => { const next = { ...prev }; delete next[target[0]!]; return next; });
      return { handled: true, answer: '요청한 기억을 지웠어요. 다음 추천부터 쓰지 않아요.' };
    }
    const explicit = q.match(/^(.+?)\s*(?:라고|이라고)?\s*기억해\s*(?:줘|주세요)?[.!]?$/);
    if (explicit) {
      const note = explicit[1]!.trim();
      const kind = sensitiveKind(note);
      if (kind) return { handled: true, answer: sensitiveReply(kind) };
      remember([note], 'user-said');
      return { handled: true, answer: `“${note}”를 기억했어요. MY에서 고치거나 지울 수 있어요.` };
    }
    if (!personalize) return { handled: false };
    const declared = declaredTastes(q).filter(d => !sensitiveKind(d));
    if (declared.length) {
      remember(declared, 'conversation');
      if (declared.join(' ') === q.replace(/[.!。！]$/, '')) return { handled: true, answer: '알려준 취향을 기억했어요. 다음 코디부터 반영해요.' };
    }
    return { handled: false };
  }

  const { mode } = useStudio();
  const log = (event: Omit<TasteEvent, 'at'>) => { if (personalize) setLogged(list => logTaste(list, { ...event, at: today })); learnFeedback(mode, event); };
  return { personalize, personal, memoryCommand, log };
}
