// Bridges BELLO's existing taste events (tasteModel.logTaste) into the learning log, so explicit feedback
// is recorded once, where it already happens. Only explicit signals are mapped here; implicit ones
// (pins, swaps, saves) are recorded by the screens with their session.
import type { TasteEvent } from '../tasteModel';
import { currentSession, recordInGroup } from './recorder';
import { lookKey } from '../outfitHarmony';

export function learnFeedback(mode: string, event: Omit<TasteEvent, 'at'>) {
  const type = event.kind === 'rejected' || event.kind === 'liked' || event.kind === 'disliked' ? event.kind : null;
  if (!type || !event.ids.length) return;
  // Attach to whichever screen group had the most recent recommendation.
  const home = currentSession('home'), canvas = currentSession('canvas');
  const group = !home ? 'canvas' : !canvas ? 'home' : home.at >= canvas.at ? 'home' : 'canvas';
  recordInGroup(mode, group, type, { ids: [...event.ids], candidateId: type === 'rejected' ? lookKey([...event.ids]) : undefined });
}
