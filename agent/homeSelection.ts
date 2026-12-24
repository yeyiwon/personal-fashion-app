// A request to try an outfit applies to this navigation only. The home engine
// persists the resulting arrangement using its existing per-wardrobe storage.
const pending = new Map<string, string[]>();
export function tryOnHome(mode: string, ids: string[]) {
  pending.set(mode, [...ids]);
}
export function takeHomeSelection(mode: string) {
  const ids = pending.get(mode);
  pending.delete(mode);
  return ids;
}

export type RecordContext={place?:string;tripId?:string;date?:string;wearId?:string;savedId?:string;source?:"wear"|"saved";prompt?:string;weather?:string;shopping?:boolean;legacyAttachment?:import('../shoppingAttachment').ShoppingAttachment;returnPage?:string};
const chatRequests=new Map<string,{item:string;direct:boolean;record?:RecordContext}>();
export function requestGarmentChat(mode:string,id:string,direct=false,record?:RecordContext){chatRequests.set(mode,{item:id,direct,record});}
export function takeGarmentChat(mode:string){const id=chatRequests.get(mode);chatRequests.delete(mode);return id;}
