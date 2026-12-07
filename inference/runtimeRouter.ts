// Shared runtime selection for every model in BELLO (STEP 03 language models, STEP 05 vision).
// A runtime is a profile: where it runs, whether personal data leaves the device, what it costs,
// and its priority. Availability checks are cached (60 s when available, 15 s after a failure), a
// runtime that fails mid-request is skipped until its entry expires, external runtimes need the
// person's consent, and metered runtimes are never chosen without a separate approval.
export interface RuntimeAdapter { id: string; label: string; available(signal: AbortSignal): Promise<boolean> }
export type RuntimeKind = 'device-native' | 'mac-local' | 'browser' | 'external' | 'rules';
export interface RuntimeProfile<A extends RuntimeAdapter = RuntimeAdapter> {
  kind: RuntimeKind;
  adapter: A;
  cost: 'free' | 'metered';
  /** personal data (photos, wardrobe) leaves the device */
  external: boolean;
  priority: number;
  /** a runtime that exists but must not be chosen yet (e.g. not measured on real devices) */
  disabled?: string;
}
export interface RouterOptions { externalConsent: boolean; allowMetered?: boolean; now?: () => number }
export interface RuntimeSelection<P> { profile: P; probeMs: number }

export const OK_TTL = 60_000, FAIL_TTL = 15_000;

export class RuntimeRouter<P extends RuntimeProfile> {
  protected cache = new Map<string, { ok: boolean; at: number }>();
  constructor(readonly profiles: P[], protected options: RouterOptions) {}
  protected now() { return (this.options.now ?? Date.now)(); }
  /** Profiles allowed by policy, in priority order; `accepts` narrows by what a request needs. */
  allowed(accepts: (p: P) => boolean = () => true) {
    return [...this.profiles].sort((a, b) => a.priority - b.priority).filter(p =>
      p.kind !== 'rules' && !p.disabled && (!p.external || this.options.externalConsent) && (p.cost === 'free' || this.options.allowMetered === true) && accepts(p));
  }
  async pick(signal: AbortSignal, accepts?: (p: P) => boolean): Promise<RuntimeSelection<P> | null> {
    const started = this.now();
    for (const p of this.allowed(accepts)) {
      signal.throwIfAborted();
      const hit = this.cache.get(p.adapter.id);
      let ok = hit && this.now() - hit.at < (hit.ok ? OK_TTL : FAIL_TTL) ? hit.ok : undefined;
      if (ok === undefined) {
        try { ok = await p.adapter.available(AbortSignal.any([signal, AbortSignal.timeout(4000)])); } catch { ok = false; }
        signal.throwIfAborted();
        this.cache.set(p.adapter.id, { ok, at: this.now() });
      }
      if (ok) return { profile: p, probeMs: this.now() - started };
    }
    return null;
  }
  /** A runtime failed mid-request: skip it until its cache entry expires. */
  markFailed(id: string) { this.cache.set(id, { ok: false, at: this.now() }); }
  status() {
    return this.profiles.map(p => ({ id: p.adapter.id, label: p.adapter.label, kind: p.kind, external: p.external, cost: p.cost, disabled: p.disabled ?? null,
      eligible: this.allowed().includes(p), available: this.cache.get(p.adapter.id)?.ok ?? null }));
  }
}
