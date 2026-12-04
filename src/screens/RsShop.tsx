import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Image,Linking,Text,View,useWindowDimensions} from 'react-native';
import {Package,ShoppingBag} from 'lucide-react-native';
import {CartQuantity} from '../components/CartQuantity';
import {Button,Field,Heading,Label,ui} from '../components/ui';
import {C} from '../theme';
import {useStore} from '../store';
import {newStoreId,productPhoto,rsApi,rsMoney,useRsCart,type StoreLine,type StoreOrder,type StoreProduct} from '../services/rs-store';

const status:Record<string,string>={PAY_ON_DELIVERY:'Confirmed · Pay on delivery',AWAITING_PAYMENT:'Awaiting online payment',CHECK_PAYMENT:'Payment verification pending',PAID:'Payment received',CANCELLED:'Cancelled'};
export function OrderCard({order,staff=false,refresh}:{order:StoreOrder;staff?:boolean;refresh:()=>void}){
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 async function payment(){
  setError('');setBusy(true);
  try{
   const result=await rsApi<StoreOrder>('/orders/'+order.id+'/payment','POST');refresh();
   if(result.payUrl)await Linking.openURL(result.payUrl);
   else if(result.stage==='CHECK_PAYMENT')setError('Razorpay has not confirmed the payment link yet. Return here to check this order.');
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 return <View style={[ui.card,{gap:7}]}><Label muted>Order {order.id.slice(0,8)}</Label><Heading style={{fontSize:18}}>{status[order.stage]||order.stage}</Heading>
  {order.lines.map((l,i)=><Label key={i}>{l}</Label>)}<Label>{rsMoney(order.totalMinor)} · PIN {order.pin}</Label>
  {staff&&<Label>{order.address} · {order.phone}</Label>}
  {!staff&&['CHECK_PAYMENT','AWAITING_PAYMENT'].includes(order.stage)&&<Button title={order.stage==='AWAITING_PAYMENT'?'Pay with Razorpay':'Check payment / open Razorpay'} disabled={busy} onPress={()=>void payment()}/>}
  {!staff&&order.stage==='AWAITING_PAYMENT'&&<Button title="Cancel unpaid order" secondary disabled={busy} onPress={()=>{setBusy(true);void rsApi('/orders/'+order.id+'/cancel','POST').then(refresh).catch(e=>setError(e.message)).finally(()=>setBusy(false));}}/>}
  {!!error&&<Label style={{color:C.red}}>{error}</Label>}
 </View>;
}
function BasketLine({line,photo,first,disabled,onChange}:{line:StoreLine;photo:string|null;first:boolean;disabled:boolean;onChange:(next:number)=>void}){
 const [failed,setFailed]=useState<string|null>(null);
 const compact=useWindowDimensions().width<500;
 const stepper=<CartQuantity name={line.title+' '+line.pack} quantity={line.quantity} stock={line.stock} disabled={disabled} onChange={onChange}/>;
 return <View style={{borderTopWidth:first?0:1,borderColor:C.line,paddingVertical:16,gap:10}}>
  <View style={[ui.row,{gap:compact?10:14}]}>
   <View style={{width:compact?54:68,height:compact?54:68,borderRadius:12,backgroundColor:C.surface,alignItems:'center',justifyContent:'center',overflow:'hidden'}}>
    {photo&&photo!==failed?<Image source={{uri:photo}} resizeMode="contain" style={{width:'100%',height:'100%'}} onError={()=>setFailed(photo)}/>:<Package size={25} color={C.muted}/>}
   </View>
   <View style={{flex:1,minWidth:0,gap:2}}>
    <Text style={{color:C.text,fontWeight:'700',fontSize:16}}>{line.title}</Text>
    <Label muted>{line.pack}</Label><Label muted style={{fontSize:12}}>{rsMoney(line.priceMinor)} per pack</Label>
   </View>
   {!compact&&stepper}
   <Text style={{fontSize:17,fontWeight:'800',color:C.text,minWidth:compact?0:66,textAlign:'right'}}>{rsMoney(line.priceMinor*line.quantity)}</Text>
  </View>
  {compact&&<View style={{alignSelf:'flex-end'}}>{stepper}</View>}
  {line.quantity>line.stock&&<Label style={{color:C.red}}>{line.stock?'Only '+line.stock+' packs available.':'Sold out.'} Reduce the quantity to check out.</Label>}
 </View>;
}
export function RsBasket({browse,signIn}:{browse:()=>void;signIn:()=>void}){
 const {user}=useStore(),cart=useRsCart();
 const [step,setStep]=useState<'cart'|'delivery'|'payment'>('cart'),[address,setAddress]=useState(''),[phone,setPhone]=useState('');
 const [method,setMethod]=useState('COD'),[online,setOnline]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [orders,setOrders]=useState<StoreOrder[]>([]),[revision,bump]=useState(0);
 const [catalogPhotos,setCatalogPhotos]=useState<Map<string,string|null>>(new Map());
 const needsPhotos=cart.lines.some(l=>l.photoVersion===undefined&&l.photoUrl===undefined);
 useEffect(()=>{
  if(!needsPhotos||!cart.pin)return;
  let active=true;
  rsApi<StoreProduct[]>('/products?pin='+encodeURIComponent(cart.pin)).then(products=>{
   if(active)setCatalogPhotos(new Map(products.map(p=>[p.id,productPhoto(p)])));
  }).catch(()=>{});
  return ()=>{active=false;};
 },[needsPhotos,cart.pin]);
 const guard=useRef(false),token=useRef(newStoreId());
 const refresh=()=>bump(n=>n+1);
 useEffect(()=>{
  if(!user)return;let active=true;
  Promise.all([rsApi<StoreOrder[]>('/orders'),rsApi<{razorpay:boolean}>('/methods')]).then(([rows,methods])=>{if(active){setOrders(rows);setOnline(methods.razorpay);}}).catch(e=>{if(active)setError(e.message);});
  return ()=>{active=false;};
 },[user?.id,revision]);
 async function action(fn:()=>Promise<void>){
  if(guard.current)return;guard.current=true;setBusy(true);setError('');
  try{await fn();}catch(e){setError((e as Error).message);}finally{guard.current=false;setBusy(false);}
 }
 async function place(){
  await rsApi<StoreOrder>('/orders','POST',{requestKey:token.current,pin:cart.pin,address,phone,method,lines:cart.lines.map(({id,priceMinor,quantity})=>({id,priceMinor,quantity}))});
  token.current=newStoreId();setStep('cart');cart.refresh();refresh();
 }
 if(!user)return <View style={[ui.card,{gap:12}]}><Heading>Your RS Store cart</Heading><Button title="Sign in to shop" onPress={signIn}/></View>;
 const total=cart.lines.reduce((a,l)=>a+l.priceMinor*l.quantity,0);
 const packs=cart.lines.reduce((n,l)=>n+l.quantity,0);
 return <View style={{gap:14,width:'100%',maxWidth:840,alignSelf:'center'}}><Heading>{step==='cart'?'Your cart':step==='delivery'?'Delivery details':'Payment'}</Heading>
  {!!(error||cart.error)&&<View accessibilityRole="alert"><Label style={{color:C.red}}>{error||cart.error}</Label><Button secondary title="Refresh cart and orders" onPress={()=>{setError('');cart.refresh();refresh();setStep('cart');}}/></View>}
  {step==='cart'?<>
   {!cart.lines.length&&(cart.ready?(!cart.error&&<View style={[ui.card,{alignItems:'center',gap:14,paddingVertical:28}]}><ShoppingBag size={30} color={C.green}/><Heading style={{fontSize:19}}>Your cart is empty</Heading><Button title="Shop RS Store" onPress={browse}/></View>):<ActivityIndicator accessibilityLabel="Loading cart" color={C.green}/>)}
   {!!packs&&<>
    <View style={[ui.card,{padding:0,overflow:'hidden'}]}>
     <View style={[ui.row,{backgroundColor:C.mint,paddingVertical:13,paddingHorizontal:16,gap:10}]}><ShoppingBag size={20} color={C.green}/><Text style={{color:C.green,fontSize:17,fontWeight:'800',flex:1}}>RS Store</Text><Label>{packs} {packs===1?'pack':'packs'}</Label></View>
     <View style={{paddingHorizontal:16}}>{cart.lines.map((l,i)=><BasketLine key={l.id} first={i===0} line={l} photo={l.photoVersion===undefined&&l.photoUrl===undefined?catalogPhotos.get(l.id)??null:productPhoto(l)} disabled={busy||!cart.ready} onChange={next=>void action(()=>cart.change(l.id,l.quantity,next))}/>)}</View>
    </View>
    <View style={[ui.card,{gap:14,backgroundColor:C.surface}]}><View style={[ui.row,{justifyContent:'space-between'}]}><Label style={{fontWeight:'700'}}>Item total</Label><Heading style={{fontSize:23}}>{rsMoney(total)}</Heading></View>
     <Button title="Checkout" icon disabled={busy||!cart.ready||cart.lines.some(l=>l.quantity>l.stock)} onPress={()=>setStep('delivery')}/>
    </View>
   </>}
   {!!orders.length&&<Heading style={{fontSize:21}}>Your orders</Heading>}{orders.map(o=><OrderCard key={o.id} order={o} refresh={refresh}/>)}
  </>:step==='delivery'?<View style={[ui.card,{gap:8}]}><Label>Delivery PIN {cart.pin}</Label>
   <Field label="Street address, building and city" multiline maxLength={400} value={address} onChangeText={setAddress}/>
   <Field label="Mobile number" keyboardType="phone-pad" maxLength={10} value={phone} onChangeText={setPhone}/>
   <Button title="Continue to payment" disabled={address.trim().length<8||!(/^[6-9][0-9]{9}$/.test(phone))} onPress={()=>setStep('payment')}/>
   <Button secondary title="Back to cart" onPress={()=>setStep('cart')}/></View>:
  <View style={[ui.card,{gap:12}]}><Label>{address} · {cart.pin}</Label><Label>{phone}</Label>
   <Button secondary={method!=='COD'} title="Cash on delivery" onPress={()=>setMethod('COD')}/>
   <Button secondary={method!=='RAZORPAY'} disabled={!online} title={online?'Razorpay online payment':'Razorpay unavailable'} onPress={()=>setMethod('RAZORPAY')}/>
   <Heading style={{fontSize:22}}>Total {rsMoney(total)}</Heading>
   <Button title={method==='COD'?'Place cash-on-delivery order':'Create order for Razorpay'} disabled={busy||!cart.ready} onPress={()=>void action(place)}/>
   <Button title="Edit delivery details" secondary disabled={busy} onPress={()=>setStep('delivery')}/></View>}
 </View>;
}

