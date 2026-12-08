import { prepareMatte, finishMatte, type PrepareIn, type FinishIn } from './pixelJobs';
type Job = { id: number; kind: 'prepare'; input: PrepareIn } | { id: number; kind: 'finish'; input: FinishIn };
self.onmessage = (event: MessageEvent<Job>) => {
  const { id, kind, input } = event.data;
  try {
    const out = kind === 'prepare' ? prepareMatte(input) : finishMatte(input);
    const buffers: Transferable[] = [];
    for (const v of Object.values(out)) if (v instanceof Uint8ClampedArray) buffers.push(v.buffer);
    (self as unknown as Worker).postMessage({ id, out }, buffers);
  } catch (error) {
    (self as unknown as Worker).postMessage({ id, error: String(error) });
  }
};
