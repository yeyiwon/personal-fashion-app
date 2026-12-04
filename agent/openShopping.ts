import {requestGarmentChat} from './homeSelection';
import {useStudio} from '../studio';
export function useOpenShopping(go:(page:string)=>void){
  const {mode}=useStudio();
  return (item:string|import('../shoppingAttachment').ShoppingAttachment)=>{
    const page=location.hash.slice(2).split('?')[0];
    requestGarmentChat(mode,typeof item==='string'?item:item.id,false,{shopping:true,legacyAttachment:typeof item==='string'?undefined:item,returnPage:page,prompt:'이 옷 살까 말까?'});
    go('home');
    window.dispatchEvent(new Event('bello-shopping-request'));
  };
}
