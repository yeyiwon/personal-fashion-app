import {useCallback,useMemo} from 'react';
import {useScopedState} from './studio';
import {useJourneys} from './journeys';

/** Whether a wear record, plan or trip mentions a piece. Ids are UUIDs, so finding one in the record text is exact. */
export function useRecordedGarments(){
  const [wear]=useScopedState<unknown[]>('look.wear',[]),[plans]=useScopedState<unknown[]>('look.plans',[]),{rows}=useJourneys();
  const text=useMemo(()=>JSON.stringify([wear,plans,rows]),[wear,plans,rows]);
  return useCallback((id:string)=>text.includes(id),[text]);
}
