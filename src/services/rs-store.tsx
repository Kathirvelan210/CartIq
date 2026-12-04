import React,{createContext,useCallback,useContext,useEffect,useState} from 'react';
import {useStore} from '../store';
import {apiUrl,request} from './api';

export type StoreOffer={retailer:string;nativeId:string;pack:string;priceMinor:number;fetchedAt:string;freshUntil:string};
export type StoreProduct={photoVersion?:string|null;photoUrl?:string|null;id:string;title:string;brand:string;pack:string;pin:string;priceMinor:number;stock:number;category:string;revision:number;offers:StoreOffer[]};
export const productPhoto=(p:Pick<StoreProduct,'id'|'photoVersion'|'photoUrl'>)=>p.photoVersion?apiUrl()+'/rs/products/'+p.id+'/photo/'+p.photoVersion:p.photoUrl??null;
export type StoreLine=Pick<StoreProduct,'id'|'title'|'pack'|'brand'|'priceMinor'|'stock'|'photoVersion'|'photoUrl'>&{quantity:number};
export type StoreOrder={id:string;stage:string;method:string;totalMinor:number;payUrl:string|null;pin:string;address:string;phone:string;lines:string[]};
export const rsMoney=(minor:number)=>'₹'+(minor/100).toLocaleString('en-IN',{maximumFractionDigits:2});
export const rsApi=<T,>(path:string,method='GET',body?:unknown)=>request<T>('/rs'+path,{method,body:body===undefined?undefined:JSON.stringify(body)});
export function newStoreId(){
 if(globalThis.crypto?.randomUUID)return globalThis.crypto.randomUUID();
 // Identifies a user-scoped checkout attempt. Access is authorized independently on the server.
 return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const n=Math.floor(Math.random()*16);return (c==='x'?n:(n&3)|8).toString(16);});
}
function useStoreCart(){
 const {user,shoppingLocation}=useStore(),pin=shoppingLocation?.postcode||'',owner=user?.id||'';
 const [lines,setLines]=useState<StoreLine[]>([]),[error,setError]=useState(''),[ready,setReady]=useState(false);
 const [revision,bump]=useState(0),refresh=useCallback(()=>bump(v=>v+1),[]);
 useEffect(()=>{
  let active=true;
  setReady(false);setError('');
  if(!owner||!pin){setLines([]);setReady(true);return;}
  rsApi<StoreLine[]>('/cart?pin='+encodeURIComponent(pin)).then(rows=>{if(active)setLines(rows);}).catch(e=>{if(active){setError(e.message);setLines([]);}}).finally(()=>{if(active)setReady(true);});
  return ()=>{active=false;};
 },[owner,pin,revision]);
 const change=async(id:string,previous:number,quantity:number)=>{
  if(!user)throw new Error('Sign in to add items to your RS Store cart.');
  setReady(false);
  try{
   const updated=await rsApi<StoreLine[]|undefined>('/cart','PUT',{productId:id,pin,quantity,previous});
   setLines(updated??await rsApi<StoreLine[]>('/cart?pin='+encodeURIComponent(pin)));setError('');setReady(true);
  }catch(e){refresh();throw e;}
 };
 return {lines,change,refresh,pin,ready,error};
}
const Context=createContext<ReturnType<typeof useStoreCart>|null>(null);
export function RsCartProvider({children}:{children:React.ReactNode}){
 const store=useStore();
 return <ScopedCart key={JSON.stringify([store.user?.id,store.shoppingLocation?.postcode])}>{children}</ScopedCart>;
}
function ScopedCart({children}:{children:React.ReactNode}){
 const value=useStoreCart();
 return <Context.Provider value={value}>{children}</Context.Provider>;
}
export const useRsCart=()=>useContext(Context)!;

