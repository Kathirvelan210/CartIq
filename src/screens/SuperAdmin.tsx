import React,{useEffect,useRef,useState} from 'react';
import {Pressable,ScrollView,Text,View,useWindowDimensions} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {StatusBar} from 'expo-status-bar';
import {BarChart3,KeyRound,LogOut,Package,RefreshCw,ShieldCheck,UserPlus,Users} from 'lucide-react-native';
import {PriceAlertBell,PriceAlerts,type PriceAlert} from '../components/PriceAlerts';
import {useStore} from '../store';
import {Button,Field,Heading,Label,ui} from '../components/ui';
import {applyTheme} from '../theme';
import {rsApi,rsMoney} from '../services/rs-store';
import {request} from '../services/api';

type Overview={
 confirmed:number;paidMinor:number;codMinor:number;units:number;pending:number;cancelled:number;listings:number;outOfStock:number;
 best:{title:string;brand:string;pack:string;units:number;salesMinor:number}[];
 admins:{name:string;email:string}[];
 alerts:PriceAlert[];
};
const ink='#153F36',mint='#DFF1E5',border='#DCE6E0';
const card={backgroundColor:'#fff',borderRadius:18,borderWidth:1,borderColor:border,padding:20,gap:14};

function Metric({label,value}:{label:string;value:string}){
 return <View style={{gap:5,flexGrow:1,minWidth:120}}><Label muted>{label}</Label><Text style={{fontSize:25,color:ink,fontWeight:'700'}}>{value}</Text></View>;
}
function Line({label,value}:{label:string;value:string}){
 return <View style={[ui.row,{justifyContent:'space-between',gap:12,borderTopWidth:1,borderColor:border,paddingTop:10}]}><Label>{label}</Label><Label style={{fontWeight:'700'}}>{value}</Label></View>;
}
function AdminTeam({admins,refresh}:{admins?:Overview['admins'];refresh:()=>void}){
 const [name,setName]=useState(''),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false);
 const [error,setError]=useState(''),[message,setMessage]=useState('');
 const lock=useRef(false);
 async function create(){
  if(lock.current)return;
  if(!name.trim()||!/^\S+@\S+\.\S+$/.test(email.trim())||password.length<12){
   setError('Enter a staff name, a valid email and a password of at least 12 characters.');return;
  }
  lock.current=true;setBusy(true);setError('');setMessage('');
  try{
   await rsApi('/super/admins','POST',{name:name.trim(),email:email.trim(),password});
   setMessage('Admin account created for '+email.trim()+'.');setPassword('');setName('');setEmail('');refresh();
  }catch(e){setError((e as Error).message);}finally{lock.current=false;setBusy(false);}
 }
 const wide=useWindowDimensions().width>=850;
 return <View style={{flexDirection:wide?'row':'column',gap:16,alignItems:'stretch'}}>
  <View style={[card,{flex:wide?1:undefined}]}><View style={[ui.row,{gap:10}]}><UserPlus color={ink} size={22}/><Heading style={{fontSize:21}}>Create store admin</Heading></View>
   <Field label="Staff name" maxLength={80} value={name} onChangeText={setName}/>
   <Field label="Email address" maxLength={254} autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail}/>
   <Field label="Password (12 or more characters)" secureTextEntry autoComplete="new-password" value={password} onChangeText={setPassword}/>
   {!!error&&<View accessibilityRole="alert"><Label style={{color:'#9C3D2F'}}>{error}</Label></View>}
   {!!message&&<View accessibilityLiveRegion="polite"><Label>{message}</Label></View>}
   <Button title="Create admin" loading={busy} onPress={()=>void create()}/>
  </View>
  <View style={[card,{flex:wide?1:undefined,alignSelf:wide?'flex-start':'stretch'}]}><Heading style={{fontSize:21}}>Store admins{admins?' · '+admins.length:''}</Heading>
   {admins?.length===0&&<Label muted>Your first store admin will appear here.</Label>}
   {admins?.map(a=><View key={a.email} style={{borderTopWidth:1,borderColor:border,paddingTop:10}}><Label style={{fontWeight:'700'}}>{a.name}</Label><Label muted>{a.email}</Label></View>)}
  </View>
 </View>;
}
function CredentialCard({provider,revision}:{provider:'quickcommerce'|'gemini';revision:number}){
 const title=provider==='quickcommerce'?'QuickCommerceAPI':'Gemini';
 const path='/rs/super/credentials/'+provider;
 const [value,setValue]=useState(''),[status,setStatus]=useState('Checking configuration…');
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 const saving=useRef(false);
 const [version,refresh]=useState(0);
 useEffect(()=>{
  let active=true;
  rsApi<{configured:boolean;enabled:boolean}>('/super/credentials/'+provider)
   .then(s=>{if(active)setStatus(!s.configured?'Key required':s.enabled?'Key configured':'Key configured · service disabled');})
   .catch(e=>{if(active)setStatus(e.message);});
  return ()=>{active=false;};
 },[provider,revision,version]);
 async function save(){
  if(saving.current)return;
  const key=value.trim();
  if(!/^[!-~]{8,512}$/.test(key)){setError('Enter a complete API key without spaces.');return;}
  saving.current=true;setBusy(true);setError('');setMessage('');
  try{
   await request(path,{method:'PUT',body:JSON.stringify({key})},70000);
   setValue('');
   setMessage(provider==='gemini'
    ? 'Gemini key saved. Google confirmed model access. Recipe generation is checked when you request a recipe.'
    : 'QuickCommerceAPI key saved. The provider confirmed access to the credit balance.');
   refresh(v=>v+1);
  }catch(e){setError((e as Error).message);}
  finally{saving.current=false;setBusy(false);}
 }
 return <View style={[card,{flexGrow:1,flexBasis:300}]}><Heading style={{fontSize:21}}>{title}</Heading>
  <Label muted>{status}</Label>
  <Field label={'New '+title+' API key'} value={value} editable={!busy} onChangeText={v=>{setValue(v);setMessage('');setError('');}}
   secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="off" maxLength={512}/>
  {!!error&&<View accessibilityRole="alert"><Label style={{color:'#9C3D2F'}}>{error}</Label></View>}
  {!!message&&<View accessibilityLiveRegion="polite"><Label>{message}</Label></View>}
  <Button title="Verify and save key" loading={busy} disabled={!value.trim()} onPress={()=>void save()}/>
 </View>;
}
function CreditBalance(){
 const [balance,setBalance]=useState<{available:number;checked:Date}|null>(null);
 const [error,setError]=useState(''),[busy,setBusy]=useState(false);
 const pending=useRef(false);
 async function check(){
  if(pending.current)return;
  pending.current=true;setBusy(true);setError('');setBalance(null);
  try{
   const result=await request<{available:number}>('/rs/super/credentials/quickcommerce/balance',{},55000);
   setBalance({available:result.available,checked:new Date()});
  }catch(e){setError((e as Error).message);}
  finally{pending.current=false;setBusy(false);}
 }
 return <View style={card}>
  <View style={{flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:12}}>
   <View style={{gap:4}}><Heading style={{fontSize:20}}>QuickCommerce credits</Heading>
    <View accessibilityLiveRegion="polite">{busy?<Label muted>Checking balance…</Label>:balance&&<>
     <Label style={{fontSize:18,fontWeight:'700'}}>{balance.available.toLocaleString('en-IN')} {balance.available===1?'credit':'credits'} available</Label>
     <Label muted>Checked {balance.checked.toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'})}</Label>
    </>}</View>
   </View>
   <Button title={balance?'Refresh balance':'View credit balance'} secondary disabled={busy} onPress={()=>void check()}/>
  </View>
  {!!error&&<View accessibilityRole="alert"><Label style={{color:'#9C3D2F'}}>{error}</Label></View>}
 </View>;
}
function Sales({data,wide}:{data:Overview;wide:boolean}){
 return <>
  <PriceAlerts alerts={data.alerts}/>
  <View style={{padding:wide?28:20,borderRadius:20,backgroundColor:ink,gap:8}}>
   <Text style={{color:'#D1E8DC',fontSize:15}}>Confirmed order value</Text>
   <Text style={{color:'#fff',fontWeight:'700',fontSize:wide?46:38}}>{rsMoney(data.paidMinor+data.codMinor)}</Text>
   <View style={{flexDirection:'row',flexWrap:'wrap',gap:22,paddingTop:8}}>
    <Text style={{color:'#E9F6EF'}}>Paid online  {rsMoney(data.paidMinor)}</Text><Text style={{color:'#E9F6EF'}}>Due on delivery  {rsMoney(data.codMinor)}</Text>
   </View>
  </View>
  <View style={[card,{flexDirection:'row',flexWrap:'wrap',gap:20}]}><Metric label="Confirmed orders" value={String(data.confirmed)}/><Metric label="Packs ordered" value={String(data.units)}/><Metric label="Average order value" value={data.confirmed?rsMoney(Math.round((data.paidMinor+data.codMinor)/data.confirmed)):'—'}/></View>
  <View style={{flexDirection:wide?'row':'column',gap:16}}>
   <View style={[card,{flex:wide?1.5:undefined}]}><View style={[ui.row,{gap:10}]}><BarChart3 color={ink} size={21}/><Heading style={{fontSize:21}}>Best-selling products</Heading></View>
    {data.best.length===0&&<Label muted>No confirmed orders yet. Products will be ranked by packs ordered.</Label>}
    {data.best.map(p=><View key={JSON.stringify([p.brand,p.title,p.pack])} style={{gap:5,borderTopWidth:1,borderColor:border,paddingTop:12}}>
     <View style={[ui.row,{justifyContent:'space-between',gap:10}]}><Label style={{fontWeight:'700',flex:1}}>{p.title}</Label><Label>{rsMoney(p.salesMinor)}</Label></View>
     <Label muted>{p.brand} · {p.pack} · {p.units} {p.units===1?'pack':'packs'}</Label>
     <View style={{height:5,borderRadius:4,backgroundColor:'#EEF3EE'}}><View style={{height:5,borderRadius:4,width:`${100*p.units/data.best[0]!.units}%`,backgroundColor:'#4F9877'}}/></View>
    </View>)}
   </View>
   <View style={[card,{flex:wide?1:undefined}]}><View style={[ui.row,{gap:10}]}><Package color={ink} size={21}/><Heading style={{fontSize:21}}>Store activity</Heading></View>
    <Line label="Awaiting payment" value={String(data.pending)}/><Line label="Cancelled orders" value={String(data.cancelled)}/><Line label="Product listings" value={String(data.listings)}/><Line label="Out of stock" value={String(data.outOfStock)}/><Line label="Store admins" value={String(data.admins.length)}/>
   </View>
  </View>
 </>;
}
export function SuperAdmin(){
 applyTheme(false);
 const {user,logout}=useStore(),wide=useWindowDimensions().width>=850;
 const [tab,setTab]=useState<'sales'|'admins'|'keys'>('sales'),[data,setData]=useState<Overview|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(true),[revision,bump]=useState(0);
 const refresh=()=>bump(v=>v+1);
 useEffect(()=>{
  let active=true;let timer:ReturnType<typeof setTimeout>;
  async function load(){
   setBusy(true);
   try{const current=await rsApi<Overview>('/super/overview');if(active){setData(current);setError('');}}
   catch(e){if(active){setError((e as Error).message);setData(null);}}
   finally{if(active){setBusy(false);timer=setTimeout(()=>void load(),60000);}}
  }
  void load();return ()=>{active=false;clearTimeout(timer);};
 },[revision]);
 return <SafeAreaView style={{flex:1,backgroundColor:'#F4F7F4'}}><StatusBar style="dark"/>
  <View style={{backgroundColor:'#fff',borderBottomWidth:1,borderColor:border}}>
   <View style={{maxWidth:1120,width:'100%',alignSelf:'center',paddingHorizontal:wide?34:18,paddingVertical:16,flexDirection:'row',alignItems:'center',gap:12}}>
    <View style={{backgroundColor:ink,borderRadius:11,padding:10}}><ShieldCheck size={23} color="#E7F4B9"/></View>
    <View style={{flex:1}}><Text style={{fontSize:20,fontWeight:'800',color:ink}}>RS Store</Text><Label muted>Super admin</Label></View>
    {wide&&<Label muted>{user?.email}</Label>}
    <PriceAlertBell alerts={data?.alerts??null} error={error}/>
    <Pressable accessibilityRole="button" onPress={()=>void logout()} style={[ui.row,{padding:8,gap:6}]}><LogOut color={ink} size={17}/><Label>Log out</Label></Pressable>
   </View>
  </View>
  <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{maxWidth:1120,width:'100%',alignSelf:'center',padding:wide?34:16,gap:16,paddingBottom:40}}>
   <View accessibilityRole="tablist" style={{flexDirection:'row',alignSelf:'flex-start',padding:4,backgroundColor:'#E5ECE6',borderRadius:12,gap:3}}>
    {(['sales','admins','keys'] as const).map(t=>{const Icon=t==='sales'?BarChart3:t==='admins'?Users:KeyRound;return <Pressable key={t} accessibilityRole="tab" accessibilityState={{selected:tab===t}} onPress={()=>setTab(t)} style={[ui.row,{gap:6,paddingHorizontal:wide?14:8,paddingVertical:10,backgroundColor:tab===t?'#fff':'transparent',borderRadius:9}]}><Icon color={ink} size={16}/><Label style={{fontWeight:'700'}}>{t==='sales'?'Overview':t==='admins'?'Admin team':'API keys'}</Label></Pressable>;})}
   </View>
   <View style={[ui.row,{justifyContent:'space-between',gap:10}]}><View style={{flex:1}}><Heading style={{fontSize:wide?32:25}}>{tab==='sales'?'Sales overview':tab==='admins'?'Admin team':'Provider API keys'}</Heading>{tab==='sales'&&<Label muted>All time · All delivery areas</Label>}</View>
    <Pressable accessibilityRole="button" accessibilityLabel="Refresh dashboard" onPress={refresh} disabled={busy} style={{borderRadius:10,padding:10,backgroundColor:mint}}><RefreshCw size={18} color={ink}/></Pressable>
   </View>
   {tab==='sales'&&<CreditBalance/>}
   {tab!=='keys'&&!!error&&<View accessibilityRole="alert"><Label style={{color:'#9C3D2F'}}>{error}</Label></View>}
   {tab!=='keys'&&busy&&!data&&<Label muted>Loading store activity…</Label>}
   {tab==='keys'?<View style={{flexDirection:'row',flexWrap:'wrap',gap:16}}><CredentialCard provider="quickcommerce" revision={revision}/><CredentialCard provider="gemini" revision={revision}/></View>:tab==='sales'?data&&<Sales data={data} wide={wide}/>:<AdminTeam admins={data?.admins} refresh={refresh}/>}
  </ScrollView>
 </SafeAreaView>;
}

