import {useStore} from '../store';
import {shoppingKey} from '../services/shopping-location';
import {LiveProductList,RetailerMark,ReceiptProducts,type Receipt,type ComparisonResult,type Coverage} from './LiveProductList';
import React,{useEffect,useRef,useState} from 'react';
import {View,Pressable,useWindowDimensions} from 'react-native';
import {Store} from 'lucide-react-native';
import {api,request,type RetailerLookup,type RetailerComparison} from '../services/api';
import type {ShoppingLocation} from '../services/shopping-location';
import {C} from '../theme';
import {Button,Field,Label,ui} from './ui';

const root='/shopping/retailers/private-search/compare-all';
const names={blinkit:'Blinkit',zepto:'Zepto',instamart:'Swiggy Instamart'};
const ids=['blinkit','zepto','instamart'] as const;
type Row=RetailerComparison['retailers'][number];
type ProgressRow=Pick<Row,'retailer'|'result'|'outcome'|'message'>&{providerRequestId:string|null;upstreamStatus:number|null};
type Quote={id:string|null;refresh:boolean;expiresAt:string;maximumCredits:number;selection:{query:string;latitude:number;longitude:number;postcode:string|null};
 quote:{balance:number;allowance:number;checkedAt:string;blocker:string|null;legs:{retailer:RetailerLookup;platform:string;duplicate:boolean}[]}};
type CachedRow={jobId:string;expiresAt:string;row:ProgressRow};
type Progress={id:string;rows:ProgressRow[];done:boolean;error:string|null;billing:{settled:boolean;balance:number|null}|null};

export function CompareAllControls({query,location}:{query:string;location:ShoppingLocation}){
 const [preview,setPreview]=useState<Quote|null>(null),[progress,setProgress]=useState<Progress|null>(null);
 const [busy,setBusy]=useState(false),[sent,setSent]=useState(false),[error,setError]=useState('');
 const [showRequests,setShowRequests]=useState(false);
 const [selected,setSelected]=useState<readonly RetailerLookup[]>(ids);
 const selectorWidth=useWindowDimensions().width<740?'44%':145;
 const account=useStore().user?.id??'';
 const placeKey=shoppingKey(query,location,account);
 const [receiptOpen,setReceiptOpen]=useState(false),[receiptText,setReceiptText]=useState('');
 const [recorded,setRecorded]=useState<{scope:string;value:Receipt}|null>(null);
 const [reading,setReading]=useState(false),[receiptError,setReceiptError]=useState('');
 const scope=selected.length===ids.length?placeKey:JSON.stringify([placeKey,...selected]);
 const [restoring,setRestoring]=useState(true);
 const [cached,setCached]=useState<CachedRow[]>([]);
 const [stored,setStored]=useState<{key:string;result:ComparisonResult}|null>(null),[cacheRevision,reloadSaved]=useState(0);
 const comparison=stored?.key===placeKey?stored.result:null;
 const saved=comparison?.coverage??[];
 const covers=(values:Coverage[],id:RetailerLookup)=>values.some(s=>s.retailer===id&&s.exactQuery&&Date.parse(s.refreshAfter)>Date.now());
 const selection={query,latitude:location.latitude,longitude:location.longitude,postcode:location.postcode,retailers:selected};
 async function readSaved(signal:AbortSignal){
  return request<ComparisonResult>('/rs/comparison',{method:'POST',signal,body:JSON.stringify({pin:location.postcode,latitude:location.latitude,longitude:location.longitude,query})});
 }
 useEffect(()=>{
  // Re-read the local catalogue at midnight in India, including after an idle tab wakes.
  const day=86400000,offset=19800000;
  const timer=setTimeout(()=>reloadSaved(v=>v+1),day-(Date.now()+offset)%day+50);
  return ()=>clearTimeout(timer);
 },[cacheRevision]);
 async function readCache(signal:AbortSignal){
  if(!selected.length)return [];
  return request<CachedRow[]>(root+'/cached',{method:'POST',signal,body:JSON.stringify(selection)});
 }
 useEffect(()=>{
  const controller=new AbortController();setRestoring(true);setCached([]);
  void readSaved(controller.signal).then(async result=>{
   if(controller.signal.aborted)return;
   setStored({key:placeKey,result});
   const list=result.coverage;
   if(selected.every(id=>covers(list,id)))return;
   const rows=await readCache(controller.signal);if(!controller.signal.aborted)setCached(rows);
  })
   .catch((e:Error)=>{if(!controller.signal.aborted)setError(e.message);}).finally(()=>{if(!controller.signal.aborted)setRestoring(false);});
  return()=>controller.abort();
 },[scope,account,cacheRevision,progress?.done,progress?.rows.length]);
 const receiptExpiry=preview?Date.parse(preview.expiresAt)+180_000:0;
 const [,tick]=useState(0);
 useEffect(()=>{
  const dates=[...cached.map(c=>c.expiresAt),...(progress?.rows??[]).flatMap(r=>r.result?[r.result.freshUntil??new Date(Date.parse(r.result.fetchedAt)+900000).toISOString()]:[])];
  if(progress&&receiptExpiry>Date.now())dates.push(new Date(receiptExpiry).toISOString());
  const timers=dates.map(d=>setTimeout(()=>tick(n=>n+1),Math.max(0,Date.parse(d)-Date.now())+10));
  return()=>timers.forEach(clearTimeout);
 },[progress,cached,receiptExpiry]);
 const currentCache=cached.filter(c=>Date.parse(c.expiresAt)>Date.now()&&selected.includes(c.row.retailer));
 const receiptRows=receiptExpiry>Date.now()?progress?.rows??[]:[];
 const missing=selected.filter(id=>!covers(saved,id)&&!currentCache.some(c=>c.row.retailer===id)&&!receiptRows.some(r=>r.retailer===id&&r.result?.products.length&&Date.parse(r.result.freshUntil??new Date(Date.parse(r.result.fetchedAt)+900000).toISOString())>Date.now()));
 const visibleRows=[...receiptRows,...currentCache.filter(c=>!receiptRows.some(r=>r.retailer===c.row.retailer)).map(c=>c.row)];
 const action=useRef<AbortController|null>(null);
 function toggle(id:RetailerLookup){
  if(action.current||busy||sent&&!progress?.done)return;
  setSelected(current=>ids.filter(retailer=>retailer===id?!current.includes(id):current.includes(retailer)));
  setPreview(null);setProgress(null);setCached([]);setSent(false);setError('');setShowRequests(false);
 }
 useEffect(()=>()=>action.current?.abort(),[]);
 useEffect(()=>{
  if(!preview?.id||sent)return;
  const timer=setTimeout(()=>setPreview(null),Math.max(0,Date.parse(preview.expiresAt)-Date.now()));
  return()=>clearTimeout(timer);
 },[preview,sent]);
 async function run(mode:'stock'|'search'|'refresh'|'confirm'){
  const confirm=mode==='confirm';
  if(action.current||(mode!=='stock'&&!selected.length)||restoring||(mode!=='stock'&&sent&&!progress?.done)||confirm&&(!preview?.id||preview.quote.blocker||sent))return;
  const ctrl=new AbortController();action.current=ctrl;setBusy(true);setError('');
  try{
   if(!confirm){
    const result=await readSaved(ctrl.signal);
    if(ctrl.signal.aborted)return;
    setStored({key:placeKey,result});
    if(mode==='stock')return;
    let needed=selected;
    if(mode==='search'){
     const list=result.coverage;
     const rows=selected.every(id=>covers(list,id))?[]:await readCache(ctrl.signal);
     if(ctrl.signal.aborted)return;
     needed=selected.filter(id=>!covers(list,id)&&!rows.some(c=>c.row.retailer===id&&Date.parse(c.expiresAt)>Date.now()));
     setCached(rows);
    }
    setProgress(null);setSent(false);setPreview(null);setShowRequests(false);
    if(!needed.length)return;
    await api.selectPosition(location);
    if(ctrl.signal.aborted)return;
    const endpoint=mode==='refresh'?'/prepare-refresh':'/prepare';
    const next=await request<Quote>(root+endpoint,{method:'POST',signal:ctrl.signal,
     body:JSON.stringify({...selection,retailers:needed})});
    if(next.maximumCredits!==needed.length||next.quote.legs.length!==needed.length||
       !needed.every(id=>next.quote.legs.some(leg=>leg.retailer===id)))throw Error('The preview did not match the requested retailers. No searches were sent.');
    setPreview(next);
   }else{
    setSent(true);
    let state=await request<Progress>(root+'/confirm',{method:'POST',signal:ctrl.signal,
     body:JSON.stringify({id:preview!.id,approved:true})});
    const until=Date.now()+90_000;
    while(!ctrl.signal.aborted){
     setProgress(state);
     if(state.done)break;
     if(Date.now()>=until)throw Error('Status check timed out. Verify the ledger before another search.');
     await new Promise(resolve=>setTimeout(resolve,500));
     if(ctrl.signal.aborted)return;
     state=await request<Progress>(root+'/'+state.id,{signal:ctrl.signal});
    }
   }
  }catch(e){if(!ctrl.signal.aborted)setError(confirm?'Submission or status check failed. Do not resubmit. Verify the ledger before another search.':(e as Error).message);}
  finally{action.current=null;if(!ctrl.signal.aborted)setBusy(false);}
 }
 return <View style={{gap:14}}>
  <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>
   <View accessible accessibilityRole="switch" accessibilityLabel="RS Store, always selected" aria-checked={true} aria-disabled={true}
    style={[ui.card,{flexGrow:1,flexBasis:selectorWidth,gap:5,padding:12,borderRadius:12,borderColor:C.green,backgroundColor:C.mint}]}>
    <View style={[ui.row,{gap:5}]}><Store size={18} color={C.green}/><Label style={{fontSize:13,fontWeight:'800',color:C.green}}>RS Store</Label></View>
    <Label style={{fontSize:13}}>Always on</Label>
   </View>
   {ids.map(id=>{
    const leg=preview?.quote.legs.find(row=>row.retailer===id),row=visibleRows.find(r=>r.retailer===id);
    const received=receiptRows.some(r=>r.retailer===id);
    const pending=sent&&!progress?.done&&!!leg&&!received;
    const status=row?.result?.products.length?`${row.result.products.length} packs · ${received?'received':'previously fetched'}`:row?.result?'No matching products':
     row?row.message:leg?.duplicate?'Previously requested':sent&&!progress?.done?'Search still running':sent?'No result received':'One search';
    const on=selected.includes(id),locked=busy||sent&&!progress?.done;
    return <Pressable key={id} accessibilityRole="switch" accessibilityLabel={'Search '+names[id]} aria-checked={on} aria-disabled={locked} onPress={()=>toggle(id)} disabled={locked}
     style={[ui.card,{flexGrow:1,flexBasis:selectorWidth,gap:5,padding:12,borderRadius:12,borderColor:on?C.green:C.line,backgroundColor:on?C.mint:C.paper}]}>
     <RetailerMark id={id}/>
     <Label style={{fontSize:13}}>{on?'On · '+(pending?'Search still running':!received&&covers(saved,id)?'Saved today':status??'No result'):'Off · No request'}</Label>
     {!!row?.result?.excludedListingCount&&on&&<Label muted>{row.result.excludedListingCount} listings omitted because the retailer returned ambiguous pack IDs.</Label>}
     {showRequests&&row?.upstreamStatus&&<Label muted>HTTP {row.upstreamStatus}</Label>}
     {showRequests&&row?.providerRequestId&&<Label muted>Request {row.providerRequestId}</Label>}
    </Pressable>;
   })}
  </View>
  {!!currentCache.length&&<Label>Previously fetched · {currentCache.map(c=>names[c.row.retailer]).join(', ')} · 0 new credits</Label>}
  {saved.some(row=>selected.includes(row.retailer))&&<Label muted>Saved retailer prices · Viewing uses no credits</Label>}
  {(!preview||progress?.done)&&missing.length>0&&<Button title={missing.length===3?'Compare all prices':`Compare prices · ${missing.length} ${missing.length===1?'retailer':'retailers'}`} disabled={busy||restoring} onPress={()=>void run('search')}/>}
  {(!preview||progress?.done)&&selected.length>0&&(saved.length>0||visibleRows.length>0||progress?.done)&&<Button title="Refresh prices" disabled={busy||restoring} onPress={()=>void run('refresh')}/>}
  {preview&&!sent&&<View style={{gap:6}}>
   {preview.quote.blocker||!preview.id
    ? <View accessibilityRole="alert"><Label style={{color:C.red}}>{preview.quote.blocker||'This search is unavailable.'} No searches sent.</Label></View>
    : <Button title={`Confirm ${preview.quote.legs.map(leg=>names[leg.retailer]).join(', ')} · up to ${preview.maximumCredits} ${preview.maximumCredits===1?'credit':'credits'}`}
       disabled={busy||restoring} onPress={()=>void run('confirm')}/>}
   <Pressable accessibilityRole="button" disabled={busy} onPress={()=>setPreview(null)} style={{alignSelf:'center',paddingHorizontal:14,paddingVertical:8}}>
    <Label style={{color:C.green}}>{preview.quote.blocker||!preview.id?'Dismiss':'Cancel'}</Label>
   </Pressable>
  </View>}
  {preview&&sent&&<View style={{backgroundColor:C.surface,borderRadius:14,padding:16,gap:6}}>
   <Label style={{fontWeight:'700'}}>Search receipt · {preview.selection.query}</Label>
   <Label>{preview.quote.legs.map(leg=>names[leg.retailer]).join(' · ')}</Label>
   <Label>{location.label} · {preview.selection.latitude}, {preview.selection.longitude}{preview.selection.postcode?' · PIN '+preview.selection.postcode:''}</Label>
   <Pressable accessibilityRole="button" onPress={()=>setShowRequests(!showRequests)}><Label style={{color:C.green}}>{showRequests?'Hide request details':'View request details'}</Label></Pressable>
   {showRequests&&preview.quote.legs.map(leg=><Label key={leg.retailer} muted>GET /v1/search?q={encodeURIComponent(preview.selection.query)}&amp;platform={leg.platform}&amp;lat={preview.selection.latitude}&amp;lon={preview.selection.longitude}{preview.selection.postcode?'&pincode='+preview.selection.postcode:''}</Label>)}
  </View>}
  {progress?.billing&&<Label>{progress.billing.settled?'Billing settled':'Billing uncertain · further searches blocked'}{progress.billing.balance!=null?' · Provider balance '+progress.billing.balance:''}</Label>}
  <LiveProductList pin={location.postcode!} query={query} cards={comparison?.cards??[]} selected={selected} loading={restoring}
   onRefreshStock={()=>void run('stock')} refreshDisabled={busy||restoring}
   liveTimes={Object.fromEntries(receiptRows.filter(r=>r.result).map(r=>[r.retailer,Date.parse(r.result!.fetchedAt)]))}/>

  {!!(error||progress?.error)&&<View accessibilityRole="alert"><Label>{error||progress?.error}</Label></View>}
  <Pressable accessibilityRole="button" onPress={()=>setReceiptOpen(!receiptOpen)}><Label style={{color:C.green}}>{receiptOpen?'Close saved receipt':'View a saved API receipt'}</Label></Pressable>
  {receiptOpen&&<View style={{gap:8}}>
   <Field label="Retailer search response (JSON)" multiline maxLength={750000} value={receiptText} onChangeText={setReceiptText}/>
   <Button title="Read receipt · 0 credits" disabled={reading||!receiptText.trim()} onPress={async()=>{
    setReading(true);setReceiptError('');setRecorded(null);
    try{await api.selectPosition(location);const value=await request<Receipt>(root+'/read-receipt',{method:'POST',body:JSON.stringify({selection,receipt:receiptText})});
     setRecorded({scope:placeKey,value});setReceiptText('');
    }catch(e){setReceiptError((e as Error).message);}finally{setReading(false);}
   }}/>
   {!!receiptError&&<View accessibilityRole="alert"><Label>{receiptError}</Label></View>}
   {recorded?.scope===placeKey&&<ReceiptProducts receipt={recorded.value}/>}
  </View>}
 </View>;
}
