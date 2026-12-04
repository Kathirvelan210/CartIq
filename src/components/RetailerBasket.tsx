import React,{useEffect,useRef,useState} from 'react';
import {Image,Linking,Platform,Pressable,View} from 'react-native';
import {ArrowUpRight,MapPin,Minus,Package,Plus,Trash2} from 'lucide-react-native';
import {C,money} from '../theme';
import {Label,Heading} from './ui';
import {purchaseDestination} from '../services/purchase-links';
import {retailerIds,type RetailerId} from '../services/live-retailers';
import type {LiveCartLine} from '../services/live-cart';

const stores={
 blinkit:{name:'Blinkit',accent:'#F5CA37',tint:'#FFF6C6',ink:'#3B400F'},
 zepto:{name:'Zepto',accent:'#A974E8',tint:'#F3EAFF',ink:'#58268A'},
 instamart:{name:'Swiggy Instamart',accent:'#FF8E42',tint:'#FFF0DE',ink:'#843B09'},
};
type Props={lines:LiveCartLine[];place:string;change:(id:string,quantity:number)=>Promise<void>;onError:(message:string)=>void};

function CartRow({item,fresh,busy,update,onError}:{item:LiveCartLine;fresh:boolean;busy:boolean;update:(n:number)=>void;onError:Props['onError']}){
 const [failedImage,setFailedImage]=useState<string|null>(null);
 const destination=purchaseDestination(item.retailer,undefined,item.productUrl??undefined);
 const linkProps=Platform.OS==='web'
  ?{href:destination.url,hrefAttrs:{target:'_blank',rel:'noopener noreferrer'}}
  :{onPress:()=>void Linking.openURL(destination.url).catch(()=>onError('Could not open '+stores[item.retailer].name+'.'))};
 const store=stores[item.retailer].name;
 const limit=Math.min(item.stock??1,99);
 const hasImage=item.imageUrl&&item.imageUrl!==failedImage;
 return <View style={{borderTopWidth:1,borderColor:C.line,paddingHorizontal:16,paddingVertical:15,gap:12}}>
  <View style={{flexDirection:'row',alignItems:'center',gap:13}}>
   <View style={{width:72,height:72,backgroundColor:hasImage?'#FFFFFF':C.surface,borderWidth:1,borderColor:C.line,borderRadius:14,overflow:'hidden',justifyContent:'center',alignItems:'center'}}>
    {hasImage?(Platform.OS==='web'
     ?<img src={item.imageUrl!} alt={item.title} loading="lazy" referrerPolicy="no-referrer" style={{width:66,height:66,objectFit:'contain'}} onError={()=>setFailedImage(item.imageUrl)}/>
     :<Image source={{uri:item.imageUrl!}} accessibilityLabel={item.title} resizeMode="contain" style={{width:66,height:66}} onError={()=>setFailedImage(item.imageUrl)}/>)
     :<Package size={24} color={C.muted}/>}
   </View>
   <View style={{flex:1,minWidth:0,gap:3}}>
    <Label style={{fontSize:16,lineHeight:21,fontWeight:'700'}}>{item.title}</Label>
    <Label muted style={{fontSize:13}}>{item.pack||'Pack size unknown'}</Label>
    {fresh?<Label style={{fontWeight:'700'}}>{money(item.priceMinor*item.quantity/100)}{item.quantity>1&&<Label muted style={{fontSize:12}}> · {money(item.priceMinor/100)} each</Label>}</Label>
     :<Label style={{fontSize:13,color:C.orange}}>Offer expired</Label>}
   </View>
  </View>
  <View style={{flexDirection:'row',alignItems:'center',gap:4,flexWrap:'wrap'}}>
   <View style={{flexDirection:'row',alignItems:'center',backgroundColor:C.surface,borderWidth:1,borderColor:C.line,borderRadius:12}}>
    <Pressable accessibilityRole="button" accessibilityLabel={'Decrease quantity of '+item.title+' at '+store} disabled={busy||item.quantity<=1} accessibilityState={{disabled:busy||item.quantity<=1}} onPress={()=>update(item.quantity-1)} style={{padding:11,opacity:busy||item.quantity<=1?0.35:1}}><Minus size={17} color={C.text}/></Pressable>
    <Label style={{minWidth:20,textAlign:'center',fontWeight:'700'}}>{item.quantity}</Label>
    <Pressable accessibilityRole="button" accessibilityLabel={'Increase quantity of '+item.title+' at '+store} disabled={busy||!fresh||item.quantity>=limit} accessibilityState={{disabled:busy||!fresh||item.quantity>=limit}} onPress={()=>update(item.quantity+1)} style={{padding:11,opacity:busy||!fresh||item.quantity>=limit?0.35:1}}><Plus size={17} color={C.text}/></Pressable>
   </View>
   <Pressable accessibilityRole="button" accessibilityLabel={'Remove '+item.title+' from '+store} disabled={busy} onPress={()=>update(0)} style={{padding:12}}><Trash2 size={17} color={C.muted}/></Pressable>
   <View style={{flex:1}}/>
   <Pressable {...linkProps} accessibilityRole="link" accessibilityLabel={destination.exact?'Buy '+item.title+' on '+store:'Visit '+store+' website'}
    style={({pressed})=>({backgroundColor:destination.exact?C.green:C.surface,borderRadius:12,paddingHorizontal:13,minHeight:42,flexDirection:'row',gap:6,alignItems:'center',opacity:pressed?0.8:1})}>
    <Label style={{fontWeight:'700',color:destination.exact?C.onGreen:C.green}}>{destination.exact?'Buy':'Visit store'}</Label><ArrowUpRight size={15} color={destination.exact?C.onGreen:C.green}/>
   </Pressable>
  </View>
 </View>;
}

export function RetailerBasket({lines,place,change,onError}:Props){
 const [busy,setBusy]=useState(false),guard=useRef(false),[,refresh]=useState(0);
 const now=Date.now();
 const nextExpiry=Math.min(...lines.map(l=>Date.parse(l.freshUntil)).filter(t=>t>now));
 useEffect(()=>{
  if(!Number.isFinite(nextExpiry))return;
  const timeout=setTimeout(()=>refresh(n=>n+1),Math.max(0,nextExpiry-Date.now())+1);
  return ()=>clearTimeout(timeout);
 },[nextExpiry]);
 async function update(id:string,quantity:number){
  if(guard.current)return;
  guard.current=true;setBusy(true);
  try{await change(id,quantity);}catch(error){onError(error instanceof Error?error.message:'Cart could not be updated.');}
  finally{guard.current=false;setBusy(false);}
 }
 function section(id:RetailerId){
  const items=lines.filter(item=>item.retailer===id);
  if(!items.length)return null;
  const store=stores[id],packs=items.reduce((n,i)=>n+i.quantity,0);
  const subtotal=items.every(i=>Date.parse(i.freshUntil)>now)?money(items.reduce((sum,i)=>sum+i.priceMinor*i.quantity,0)/100):null;
  return <View key={id} style={{backgroundColor:C.paper,borderRadius:20,borderWidth:1,borderColor:C.line,overflow:'hidden'}}>
   <View style={{paddingHorizontal:16,paddingVertical:13,backgroundColor:C.dark?C.surface:store.tint,flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:9}}>
    <View style={{width:4,height:28,borderRadius:3,backgroundColor:store.accent}}/>
    <View style={{flex:1}}><Heading style={{fontSize:18,lineHeight:24,color:C.dark?C.text:store.ink}}>{store.name}</Heading>
     <Label muted style={{fontSize:12}}>{packs} {packs===1?'pack':'packs'}</Label></View>
    <View style={{alignItems:'flex-end'}}><Label muted style={{fontSize:12}}>Item subtotal</Label><Label style={{fontWeight:'800',fontSize:18}}>{subtotal??'Price expired'}</Label></View>
   </View>
   {items.map(item=><CartRow key={item.id} item={item} fresh={Date.parse(item.freshUntil)>now} busy={busy} update={n=>void update(item.id,n)} onError={onError}/>)}
  </View>;
 }
 return <View style={{alignSelf:'center',width:'100%',maxWidth:880,gap:14,paddingBottom:18}}>
  <View style={{gap:5,marginVertical:4}}><Heading style={{fontSize:31,lineHeight:38}}>Your retailer cart</Heading>
   {!!place&&<View style={{flexDirection:'row',alignItems:'center',gap:5}}><MapPin size={14} color={C.muted}/><Label muted>{place}</Label></View>}</View>
  {retailerIds.map(section)}
  <Label muted style={{fontSize:12}}>Retailers confirm fees at checkout. Cart items expire after 30 minutes of inactivity.</Label>
 </View>;
}
