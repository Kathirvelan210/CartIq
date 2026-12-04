import React,{createContext,useContext,useEffect,useMemo,useRef,useState} from 'react';
import {Pressable,View} from 'react-native';
import {request} from '../services/api';
import {recipeStoreMatches} from '../services/recipe-store-matches';
import {rsMoney,useRsCart,type StoreProduct} from '../services/rs-store';
import {C} from '../theme';
import {CartQuantity} from './CartQuantity';
import {Button,Field,Label,ui} from './ui';

type Inventory={products:StoreProduct[];loading:boolean;error:string};
type Shop=Inventory&{pin:string;reload:()=>void;busy:boolean;change:(id:string,previous:number,next:number)=>Promise<void>};
const Context=createContext<Shop|null>(null);

export function RecipeStorePacks({children,openLocation}:{children:React.ReactNode;openLocation:()=>void}){
 const cart=useRsCart();
 const [inventory,setInventory]=useState<Inventory>({products:[],loading:true,error:''});
 const [revision,refresh]=useState(0),[busy,setBusy]=useState(false);
 const lock=useRef(false);
 useEffect(()=>{
  const ctrl=new AbortController();
  if(cart.pin){
   setInventory({products:[],loading:true,error:''});
   request<StoreProduct[]>('/rs/products?pin='+encodeURIComponent(cart.pin),{signal:ctrl.signal})
    .then(products=>{if(!ctrl.signal.aborted)setInventory({products,loading:false,error:''});})
    .catch((err:Error)=>{if(!ctrl.signal.aborted)setInventory({products:[],loading:false,error:err.message});});
  }
  return ()=>ctrl.abort();
 },[cart.pin,revision]);
 function reload(){refresh(n=>n+1);}
 async function change(id:string,previous:number,next:number){
  if(lock.current||!cart.ready)return;
  lock.current=true;setBusy(true);
  try{await cart.change(id,previous,next);}
  catch(err){reload();throw err;}
  finally{lock.current=false;setBusy(false);}
 }
 return <Context.Provider value={{...inventory,pin:cart.pin,reload,busy:busy||!cart.ready,change}}>
  {!cart.pin?<Button secondary title="Choose a delivery PIN to shop ingredients" onPress={openLocation}/>:
   inventory.error?<View accessibilityRole="alert"><Label>{inventory.error}</Label><Button secondary title="Retry RS Store inventory" onPress={reload}/></View>:null}
  {children}
 </Context.Provider>;
}

export function RecipeStorePack({name}:{name:string}){
 const shop=useContext(Context)!;
 const cart=useRsCart();
 const [chosen,setChosen]=useState(''),[open,setOpen]=useState(false),[search,setSearch]=useState(''),[error,setError]=useState('');
 const packs=useMemo(()=>recipeStoreMatches(name,shop.products),[name,shop.products]);
 const product=shop.products.find(p=>p.id===chosen&&p.pin===shop.pin)??packs.find(p=>p.pin===shop.pin);
 if(!shop.pin||shop.error)return null;
 if(shop.loading)return <Label muted>Checking RS Store stock…</Label>;
 const quantity=cart.lines.find(line=>line.id===product?.id)?.quantity??0;
 const words=search.toLowerCase().trim().split(/\s+/);
 const options=search.trim()?shop.products.filter(p=>words.every(word=>(p.title+' '+p.brand+' '+p.pack).toLowerCase().includes(word))):packs;
 const packLabel=(p:StoreProduct)=>[p.title,p.brand,p.pack,rsMoney(p.priceMinor)].filter(Boolean).join(' · ');
 return <View style={{borderRadius:10,backgroundColor:C.surface,paddingHorizontal:10,paddingVertical:product||open?8:0,gap:product||open?4:0}}>
  {product&&<View style={[ui.row,{gap:10,justifyContent:'space-between',flexWrap:'wrap'}]}>
   <View style={{flex:1,minWidth:132}}>
    <Label style={{fontSize:12,fontWeight:'700',color:C.green}}>RS Store</Label>
    <Label style={{fontWeight:'600'}}>{product.title}</Label>
    <Label muted>{[product.brand,product.pack,rsMoney(product.priceMinor)].filter(Boolean).join(' · ')}</Label>
   </View>
   <CartQuantity addLabel="Add to cart" name={product.title+' '+product.pack} quantity={quantity} stock={product.stock} disabled={shop.busy} onChange={next=>{
    setError('');void shop.change(product.id,quantity,next).catch((err:Error)=>setError(err.message));
   }}/>
  </View>}
  <View style={[ui.row,{gap:8,justifyContent:'space-between',flexWrap:'wrap'}]}>
   {!product&&<Label muted style={{flexGrow:1,fontSize:13}}>No matching pack</Label>}
   <Pressable accessibilityRole="button" accessibilityState={{expanded:open}} onPress={()=>{setOpen(!open);setSearch('');}}
    style={{minHeight:44,justifyContent:'center'}}>
    <Label style={{color:C.green,fontWeight:'700',fontSize:13}}>{open?'Close pack choices':product?'Change pack':'Search RS Store'}</Label>
   </Pressable>
  </View>
  {open&&<><Field label="Search RS Store packs" value={search} onChangeText={setSearch} placeholder={name}/>
   {options.slice(0,12).map(p=><Button secondary key={p.id} title={packLabel(p)+(p.stock?'':' · Sold out')} onPress={()=>{setChosen(p.id);setOpen(false);setError('');}}/>)}
   {options.length>12&&<Label muted>Refine your search to see more packs.</Label>}
   {search.trim()&&!options.length&&<Label muted>No RS Store packs found.</Label>}
  </>}
  {!!error&&<View accessibilityRole="alert"><Label style={{color:C.red}}>{error}</Label></View>}
 </View>;
}
