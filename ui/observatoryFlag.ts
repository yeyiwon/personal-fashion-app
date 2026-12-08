// Kept apart from the panel so the main bundle does not pull the panel in.
export function observatoryEnabled() {
  try { return new URLSearchParams(location.search).get('debug') === 'perf' || localStorage.getItem('bello.debug') === 'perf'; } catch { return false; }
}
