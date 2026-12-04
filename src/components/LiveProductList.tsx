import React,{useMemo,useRef,useState} from 'react';
import {Image,Pressable,StyleSheet,View} from 'react-native';
import {CartQuantity} from './CartQuantity';
import {Check,Package,RefreshCw,ShoppingBag} from 'lucide-react-native';
import type {RetailerLookup,RetailerProduct} from '../services/api';
import {comparisonAmount} from '../services/four-source';
import {productPhoto,rsMoney,useRsCart,type StoreProduct} from '../services/rs-store';
import {retailerIds} from '../services/live-retailers';
import {useStore} from '../store';
import {Heading,Label,ui} from './ui';
import {C} from '../theme';
import {listingTitle,produceIdentity} from '../services/grocery-identity';

const names={blinkit:'Blinkit',zepto:'Zepto',instamart:'Swiggy Instamart'};
const colors={blinkit:['#fff186','#244600'],zepto:['#f4e4ff','#602399'],instamart:['#fff0dc','#a34000']};
const logos={blinkit:'blinkit.webp',zepto:'zepto.webp',instamart:'swiggy.png'};
export function RetailerMark({id}:{id:RetailerLookup}){
 const [failed,setFailed]=useState(false);
 return <View style={{flexDirection:'row',alignItems:'center',gap:4,alignSelf:'flex-start',backgroundColor:colors[id][0],paddingHorizontal:8,paddingVertical:2,borderRadius:5}}>
  {!failed&&<Image accessible={false} resizeMode="contain" onError={()=>setFailed(true)} source={{uri:'https://quickcommerceapi.com/platforms/'+logos[id]}} style={{width:20,height:20,borderRadius:4}}/>}<Label style={{fontSize:12,fontWeight:'800',color:colors[id][1]}}>{names[id]}</Label></View>;
}
export type Receipt={retailer:RetailerLookup;requestId:string;products:RetailerProduct[];excludedListingCount:number};
export function ReceiptProducts({receipt}:{receipt:Receipt}){
 return <View style={[ui.card,{gap:12}]}>
  <RetailerMark id={receipt.retailer}/><Heading>Previously returned prices</Heading>
  <Label muted>{receipt.products.length} packs · Supplied receipt · Current prices and availability are unverified.</Label>
  {!!receipt.excludedListingCount&&<Label muted>{receipt.excludedListingCount} conflicting listings omitted.</Label>}
  {receipt.products.map(p=><View key={JSON.stringify([p.nativeId,p.pack])} style={{paddingVertical:8,borderTopWidth:1,borderColor:C.line,gap:4}}>
   <Label style={{fontWeight:'700'}}>{p.title}</Label><Label>{p.pack||'Pack unknown'} · {comparisonAmount(p.priceMinor)}</Label>
  </View>)}
 </View>;
}

export type Coverage={retailer:RetailerLookup;refreshAfter:string;exactQuery:boolean};
type MatchedOffer={retailer:RetailerLookup;item:RetailerProduct;savedAt:string;refreshAfter:string};
type ShoppingProduct=Omit<StoreProduct,'offers'>;
type Card={product:ShoppingProduct|null;offers:MatchedOffer[];lowestRetailers:string[];historical:boolean};
export type ComparisonResult={coverage:Coverage[];cards:Card[]};
type PriceRow={id:string;label:string;pack:string;price:number|null;note?:string};
function cardId(c:Card){
 const offer=c.offers[0];
 return c.product?.id??JSON.stringify([offer?.retailer,offer?.item.nativeId,offer?.item.pack]);
}
function pricedOffer({item}:MatchedOffer){
 return item.available===true&&item.inventory!==0&&item.currency==='INR'&&(item.priceMinor??0)>0;
}
function visibleCards(cards:Card[],selected:readonly RetailerLookup[]){
 if(selected.length===retailerIds.length)return cards;
 const now=Date.now();
 const ranked=cards.flatMap(card=>{
  const offers=card.offers.filter(offer=>selected.includes(offer.retailer));
  if(!card.product&&!offers.length)return [];
  const amounts=new Map<string,number>();
  const hasStorePrice=!!card.product&&card.product.stock>0&&card.product.priceMinor>0;
  if(hasStorePrice)amounts.set('rs',card.product!.priceMinor);
  // Historical retailer quotes can be compared with RS, or with each other on the latest saved day.
  const latest=Math.max(...offers.map(o=>Date.parse(o.refreshAfter)));
  const eligible=offers.filter(pricedOffer);
  let historical=false;
  for(const offer of eligible){
   const expires=Date.parse(offer.refreshAfter);
   if(!hasStorePrice&&expires<=now&&(latest>now||expires!==latest))continue;
   amounts.set(offer.retailer,offer.item.priceMinor!);
   if(expires<=now)historical=true;
  }
  const min=Math.min(...amounts.values());
  const lowestRetailers=amounts.size<2?[]:[...amounts.keys()].filter(id=>amounts.get(id)===min);
  return [{card:{...card,offers,historical,lowestRetailers},count:eligible.length+Number(hasStorePrice)}];
 });
 return ranked.sort((a,b)=>b.count-a.count).map(row=>row.card);
}
function groupCards(cards:Card[]){
 const groups=new Map<string,Card[]>();
 for(const card of cards){
  const item=card.product??card.offers[0]?.item;
  if(!item)continue;
  const produce=produceIdentity(item);
  const key=produce?JSON.stringify(['produce',produce.title]):JSON.stringify([item.brand?.trim().toLowerCase(),listingTitle(item)]);
  const group=groups.get(key);
  if(group)group.push(card);else groups.set(key,[card]);
 }
 return groups;
}
function packChoices(group:Card[]){
 const packs=group.map(c=>{
  const item=c.product??c.offers[0]!.item;
  return {pack:item.pack||'Pack unknown',brand:item.brand,source:c.offers[0]?.retailer};
 });
 return packs.map((p,i)=>{
  if(!packs.some((other,j)=>j!==i&&other.pack===p.pack))return p.pack;
  const label=p.brand||'Unbranded';
  return [p.pack,label,...(p.source&&packs.some((other,j)=>j!==i&&other.pack===p.pack&&other.brand===p.brand)?[names[p.source]]:[])].join(' · ');
 });
}
const layout=StyleSheet.create({
 priceGrid:{borderWidth:1,borderRadius:12,overflow:'hidden'},
 tableRow:{flexDirection:'row',alignItems:'center',columnGap:8,paddingHorizontal:10,paddingVertical:6},
 retailerCol:{flex:1.35,minWidth:0},
 packCol:{flex:1,minWidth:0},
 amountCol:{flex:0.9,minWidth:0,alignItems:'flex-end'},
 caption:{fontSize:12,lineHeight:16},
 amount:{fontVariant:['tabular-nums'],fontWeight:'700',fontSize:15,lineHeight:20},
});
function PriceGrid({prices,card,compact}:{prices:PriceRow[];card:Card;compact:boolean}){
 const badge=(card.lowestRetailers.length>1?'Joint lowest':'Lowest')+(card.historical?' listed price':' item price');
 return <View style={[layout.priceGrid,{borderColor:C.line,backgroundColor:C.paper}]}>
  {compact&&<View style={[layout.tableRow,{backgroundColor:C.surface}]}>
   <Label muted style={[layout.caption,layout.retailerCol]}>Retailer</Label>
   <Label muted style={[layout.caption,layout.packCol]}>Pack</Label>
   <View style={layout.amountCol}><Label muted style={layout.caption}>Price</Label></View>
  </View>}
  <View style={{flexDirection:compact?'column':'row'}}>{prices.map((p,i)=>{
   const best=card.lowestRetailers.includes(p.id);
   const amount=<Label style={[layout.amount,{color:best?C.green:p.price===null?C.muted:C.text}]}>{p.price===null?'—':rsMoney(p.price)}</Label>;
   const winner=best&&<View style={{flexDirection:'row',alignItems:'center',gap:3}}>
    {!compact&&<Check size={13} color={C.green}/>}
    <Label style={{fontSize:11,lineHeight:14,fontWeight:'700',color:C.green,textAlign:compact?'right':'left',flexShrink:1}}>{badge}</Label>
   </View>;
   const retailer=<Label style={{fontWeight:'700',fontSize:13,lineHeight:18}}>{p.label}</Label>;
   const note=p.note&&<Label muted style={{fontSize:11,lineHeight:15}}>{p.note}</Label>;
   return <View key={p.id} accessibilityLabel={[p.label,p.price===null?'':rsMoney(p.price),p.pack,p.note,best?badge:''].filter(Boolean).join(' ')}
    style={[compact?layout.tableRow:{flex:1,minWidth:0,paddingHorizontal:12,paddingVertical:8,gap:2},
     {backgroundColor:best?C.mint:C.paper,borderColor:C.line,borderTopWidth:compact?1:0,borderLeftWidth:!compact&&i>0?1:0}]}>
    {compact?<><View style={layout.retailerCol}>{retailer}{note}</View><Label style={[layout.packCol,layout.caption]}>{p.pack||'—'}</Label>
     <View style={layout.amountCol}>{amount}{winner}</View></>:<>
     {retailer}{amount}<Label style={layout.caption}>{p.pack||'—'}</Label>{note}{winner}</>}
   </View>;
  })}</View>
 </View>;
}
function ProductCard({card,choices,liveTimes,quantity,onChange,disabled,compact,selected}:{card:Card;choices:React.ReactNode;liveTimes:Partial<Record<RetailerLookup,number>>;compact:boolean;selected:readonly RetailerLookup[];
 quantity:number;onChange:(next:number)=>void;disabled:boolean}){
 const [broken,setBroken]=useState<string|null>(null);
 const product=card.product,first=card.offers[0]?.item;
 const title=product?.title??first?.title??'',brand=product?.brand??first?.brand;
 const image=(product&&productPhoto(product))||card.offers.find(o=>o.item.imageUrl)?.item.imageUrl;
 const prices:PriceRow[]=[{id:'rs',label:'RS Store',pack:product?.pack??'',price:product?.priceMinor??null,
  note:product?(product.stock===0?'Out of stock':undefined):'No matching RS pack'}];
 for(const id of selected){
  const offer=card.offers.find(o=>o.retailer===id);
  if(!offer){prices.push({id,label:names[id],pack:'',price:null,note:'No matching offer saved'});continue;}
  const stock=offer.item.available===true&&offer.item.inventory!==0;
  const date=new Date(offer.savedAt);
  const origin=liveTimes[id]===date.getTime()?'Fetched':'Saved';
  const when=date.toLocaleDateString('en-IN',{day:'numeric',month:'short',timeZone:'Asia/Kolkata'});
  prices.push({id,label:names[id],pack:offer.item.pack||'Pack unknown',price:offer.item.currency==='INR'?offer.item.priceMinor:null,
   note:origin+' '+when+(stock?'':' · Stock unconfirmed')});
 }
 const size=compact?80:100;
 return <View style={[ui.card,{padding:compact?12:16,borderRadius:16,gap:12}]}>
  <View style={[ui.row,{gap:compact?12:16}]}>
   <View style={{height:size,width:size,borderRadius:12,backgroundColor:C.surface,alignItems:'center',justifyContent:'center',overflow:'hidden'}}>
    {image&&image!==broken?<Image accessible={false} source={{uri:image}} onError={()=>setBroken(image)} resizeMode="contain" style={{width:size,height:size}}/>:<Package size={32} color={C.green}/>}
   </View>
   <View style={{flex:1,minWidth:0,flexDirection:compact?'column':'row',alignItems:compact?'flex-start':'center',gap:8}}>
   <View style={{flex:compact?undefined:1,minWidth:0,maxWidth:'100%',gap:2}}><Heading style={{fontSize:compact?17:19,lineHeight:24,letterSpacing:-0.3}}>{title}</Heading>
    {!!(brand||product?.category)&&<Label muted style={layout.caption}>{[brand,product?.category].filter(Boolean).join(' · ')}</Label>}</View>
   {product&&<CartQuantity name={title+' '+product.pack} quantity={quantity} stock={product.stock} disabled={disabled} onChange={onChange}/>}
   </View>
  </View>
  {choices}
  <PriceGrid prices={prices} card={card} compact={compact}/>
 </View>;
}
export function LiveProductList({cards,selected,pin,query,loading,liveTimes,onRefreshStock,refreshDisabled}:{cards:Card[];selected:readonly RetailerLookup[];pin:string;query:string;loading:boolean;liveTimes:Partial<Record<RetailerLookup,number>>;onRefreshStock:()=>void;refreshDisabled:boolean}){
 const cart=useRsCart(),{toast}=useStore();
 const [adding,setAdding]=useState(false),lock=useRef(false);
 const visible=useMemo(()=>visibleCards(cards,selected),[cards,selected]);
 const groups=useMemo(()=>groupCards(visible),[visible]);
 const [selectedPacks,setSelectedPacks]=useState<Record<string,string>>({});
 const [compact,setCompact]=useState(true);
 const quantities=new Map(cart.lines.map(l=>[l.id,l.quantity]));
 async function change(product:ShoppingProduct,next:number){
  if(lock.current||cart.pin!==product.pin)return;
  lock.current=true;setAdding(true);
  try{await cart.change(product.id,quantities.get(product.id)??0,next);}
  catch(e){toast((e as Error).message);}finally{lock.current=false;setAdding(false);}
 }
 return <View onLayout={e=>setCompact(e.nativeEvent.layout.width<600)} style={{gap:12}}><View style={[ui.row,{gap:8,flexWrap:'wrap',justifyContent:'space-between'}]}>
   <View style={[ui.row,{gap:7}]}><ShoppingBag size={18} color={C.green}/><Heading style={{fontSize:19}}>Product comparison</Heading></View>
   <Pressable accessibilityRole="button" accessibilityLabel="Refresh RS Store stock" disabled={refreshDisabled}
    onPress={onRefreshStock} style={[ui.row,{gap:6,minHeight:44,paddingHorizontal:10,borderRadius:10,backgroundColor:C.surface,opacity:refreshDisabled?0.5:1}]}>
    <RefreshCw size={15} color={C.green}/><Label style={{color:C.green,fontWeight:'600'}}>Refresh stock</Label>
   </Pressable>
  </View>
  {loading&&!visible.length&&<Label muted>Checking local prices…</Label>}
  {!loading&&!visible.length&&<Label muted>{selected.length?'No saved matches at PIN '+pin+'. Search your selected retailers to see their offers.':'No matching RS Store products at PIN '+pin+'.'}</Label>}
  {!loading&&visible.length>0&&visible.every(card=>!card.product)&&<Label muted>RS Store has no matching listing for “{query}” at PIN {pin}. Prices below are from other retailers.</Label>}
  {Array.from(groups,([key,group])=>{
   const card=group.find(c=>cardId(c)===selectedPacks[key])??group[0]!;
   const p=card.product,labels=group.length>1?packChoices(group):[];
   const choices=group.length>1&&<View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>{group.map((option,i)=>{
    const active=option===card,id=cardId(option);
    return <Pressable key={id} accessibilityRole="button" accessibilityState={{selected:active}} accessibilityLabel={'Select '+labels[i]}
     onPress={()=>setSelectedPacks(previous=>({...previous,[key]:id}))}
     style={{backgroundColor:active?C.mint:C.paper,borderWidth:1,borderColor:active?C.green:C.line,borderRadius:9,paddingHorizontal:10,minHeight:36,justifyContent:'center'}}>
     <Label style={{fontSize:12,fontWeight:active?'700':'400'}}>{labels[i]}</Label></Pressable>;
   })}</View>;
   return <ProductCard key={key} card={card} selected={selected} choices={choices} liveTimes={liveTimes} compact={compact} disabled={adding||!cart.ready} quantity={p?quantities.get(p.id)??0:0}
    onChange={next=>{if(p)void change(p,next);}}/>;
  })}
 </View>;
}
