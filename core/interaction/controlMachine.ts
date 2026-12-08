// YEIWON CORE · Interaction · one state machine for what a control IS and what it LOOKS like.
// Each state names its layout (shapes) and its actions; the DOM reads both from the same snapshot, so the
// visible form can never disagree with what the buttons do. Transitions are pure; an event that a state does
// not accept is ignored (no half-applied UI). History supports "cancel → back to the previous form".
export interface MachineDef<S extends string, E extends { type: string }, C> {
  initial: S;
  on: { [K in S]?: { [T in E['type']]?: (ctx: C, e: Extract<E, { type: T }>) => { to: S; ctx?: C } | null } };
}
export interface MachineState<S extends string, C> { state: S; ctx: C; history: { state: S; ctx: C }[] }
export function start<S extends string, E extends { type: string }, C>(def: MachineDef<S, E, C>, ctx: C): MachineState<S, C> {
  return { state: def.initial, ctx, history: [] };
}
export function send<S extends string, E extends { type: string }, C>(def: MachineDef<S, E, C>, m: MachineState<S, C>, e: E): MachineState<S, C> {
  const handler = def.on[m.state]?.[e.type as E['type']] as ((c: C, e: E) => { to: S; ctx?: C } | null) | undefined;
  const r = handler?.(m.ctx, e); if (!r) return m;
  return { state: r.to, ctx: r.ctx ?? m.ctx, history: [...m.history.slice(-19), { state: m.state, ctx: m.ctx }] };
}
/** Undo the last transition (restore form and data together). */
export const back = <S extends string, C>(m: MachineState<S, C>): MachineState<S, C> => { const p = m.history.at(-1); return p ? { ...p, history: m.history.slice(0, -1) } : m; };
