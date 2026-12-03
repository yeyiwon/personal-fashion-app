// The public sample runs inside the existing isolated trial database. Studio tools stay local.
const query = typeof window !== 'undefined' ? new URLSearchParams(location.search).get('agent-preview') : null;
const value = query ?? (typeof window !== 'undefined' && (import.meta.env?.DEV || import.meta.env?.VITE_BELLO_DESIGN_STUDIO === '1')
  ? (window as Window & {belloPortableTrial?: string}).belloPortableTrial : null);
export const agentPreview = value === 'first' || value === 'sample' || value === 'personal' ? value : null;
export const trialWorkspace = agentPreview === 'first' || agentPreview === 'sample';
