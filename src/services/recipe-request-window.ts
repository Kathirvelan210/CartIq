import {ApiError} from './api-client';

// Spring's RecipeLibrary reserves one AI request per account for 30 seconds.
const windowMs=30_000;
const pending=new Set<string>();
const deadlines=new Map<string,number>();
const storageKey=(owner:string)=>'cartiq.recipeWait.'+encodeURIComponent(owner);

function remember(owner:string,until:number){
 deadlines.set(owner,until);
 try{globalThis.sessionStorage?.setItem(storageKey(owner),String(until));}catch{/* Storage is optional on native or private browsers. */}
}
export function recipeRequestWindow(owner:string,now=Date.now()){
 let until=deadlines.get(owner)??0;
 if(!until){
  try{until=Number(globalThis.sessionStorage?.getItem(storageKey(owner)));}catch{/* Memory only. */}
 }
 const seconds=Number.isFinite(until)&&until<=now+windowMs?Math.max(0,Math.ceil((until-now)/1000)):0;
 return {pending:pending.has(owner),seconds};
}

export async function sendRecipeRequest<T>(owner:string,send:()=>Promise<T>,changed:()=>void){
 const current=recipeRequestWindow(owner);
 if(current.pending||current.seconds)return;
 pending.add(owner);
 remember(owner,Date.now()+windowMs);
 changed();
 try{return await send();}
 catch(error){
  if(error instanceof ApiError){
   if(error.status===429&&error.message==='Wait before generating another recipe.'){
    // Another tab or the shopping assistant may already have reserved this window.
    remember(owner,Date.now()+windowMs);
    return;
   }
   if(error.code==='GEMINI_SERVER'&&error.providerStatus===503){
    throw new Error('Gemini recipe generation is temporarily unavailable (503). Google received the request. Your recipe preferences are still here. Try again in a few minutes.');
   }
  }
  throw error;
 }finally{pending.delete(owner);changed();}
}
