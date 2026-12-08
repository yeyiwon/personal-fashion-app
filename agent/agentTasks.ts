// BELLO · agent tasks kept across screens and app restarts (PRODUCT wiring of the CORE task state
// machine). Each request is one task: planning → running (per real tool event) → completed /
// failed / cancelled. A task cut off by a restart comes back as failed + interrupted and is retried
// only when the person taps retry, so a write can never repeat on its own.
import { useCallback, useEffect, useRef } from 'react';
import { useScopedState } from '../studio';
import { addStep, createTask, restoreTasks, transition, FINAL, type TaskRecord, type TaskState } from '../core/agent/taskState';

const LABEL: Record<string, string> = {
  search_wardrobe: '옷장 검색', get_garment_details: '옷 정보 확인', get_current_outfit: '지금 코디 확인', get_saved_outfits: '저장 코디 찾기',
  get_wear_history: '착용 기록 확인', get_preferences: '취향 확인', get_style_profile: '취향 분석', recall_memory: '기억 찾기',
  recommend_outfit: '코디 만들기', replace_garment: '부분 교체', set_pin: '고정', lock_garment: '고정', unlock_garment: '고정 해제',
  add_garment: '옷 추가', remove_garment_from_outfit: '코디에서 빼기', compare_garments: '옷 비교', analyze_purchase: '구매 후보 분석',
  get_wishlist: '위시리스트 확인', get_trip_context: '여행 확인', plan_trip: '날짜별 코디 만들기', get_packing_list: '준비물 모으기',
  apply_outfit_to_trip: '여행 날짜에 적용', save_outfit: '코디 저장', undo_action: '되돌리기', get_weather: '날씨 확인',
};
export const toolLabel = (name: string) => LABEL[name] ?? name;
export const STATE_LABEL: Record<TaskState, string> = {
  pending: '대기', planning: '계획 중', running: '실행 중', waiting_input: '확인 필요', completed: '완료', failed: '실패', cancelled: '중단됨',
};
/** A second submit of the same request on the same screen within this window is a double tap. */
const DUPLICATE_MS = 8000;

export function useAgentTasks() {
  const [tasks, setTasks] = useScopedState<TaskRecord[]>('agent.tasks', []);
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current) return; restored.current = true;
    setTasks(prev => restoreTasks(prev));
  }, [setTasks]);
  const update = useCallback((id: string, f: (t: TaskRecord) => TaskRecord) => setTasks(prev => prev.map(t => {
    if (t.id !== id) return t;
    try { return f(t); } catch { return t; }
  })), [setTasks]);
  return {
    tasks,
    /** a completed or running task for the same key a moment ago: do not start another */
    duplicate: (key: string, now = Date.now()) => tasks.some(t => t.key === key && (!FINAL.has(t.state) || (t.state === 'completed' && now - t.updatedAt < DUPLICATE_MS))),
    begin(key: string, title: string) {
      const t = transition(createTask(key, title.slice(0, 80)), 'planning');
      setTasks(prev => [...prev.filter(x => FINAL.has(x.state) || x.key !== key).slice(-19), t]);
      return t.id;
    },
    running: (id: string) => update(id, t => (t.state === 'planning' ? transition(t, 'running') : t)),
    step: (id: string, name: string, ok: boolean, code?: string, ms = 0) => update(id, t => addStep(t.state === 'planning' ? transition(t, 'running') : t,
      { name, args: '', status: ok ? 'done' : 'failed', code, label: toolLabel(name), ms })),
    finish: (id: string, state: 'completed' | 'failed' | 'cancelled', error?: string) => update(id, t => {
      const from = t.state === 'planning' && state === 'completed' ? transition(t, 'running') : t;
      return transition(from, state, error ? { error } : {});
    }),
    /** retry: the failed record is dropped and the caller sends its request again as a new task */
    drop: (id: string) => setTasks(prev => prev.filter(t => t.id !== id)),
  };
}
