import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Image,Pressable,ScrollView,StyleSheet,Text,TextInput,View,useWindowDimensions} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {StatusBar} from 'expo-status-bar';
import {ArrowLeft,Box,LogOut,Package,Plus,RefreshCw,Search,Store} from 'lucide-react-native';
import {Button,Field,Heading,Label} from '../components/ui';
import {ProductPhotoInput} from '../components/ProductPhotoInput';
import {InventoryPriceWarning,PriceAlertBell,PriceAlerts,type PriceAlert} from '../components/PriceAlerts';
import {applyTheme} from '../theme';
import {useStore} from '../store';
import {newStoreId,productPhoto,rsApi,rsMoney,type StoreProduct} from '../services/rs-store';

type Filter='available'|'out';
type InventoryProduct=StoreProduct&{priceAlert?:PriceAlert|null};
type Editor={id:string;original?:StoreProduct};
type PhotoEdit={kind:'link'|'upload';value:string};
function validPhotoLink(value:string){
 try{const url=new URL(value);return /^https:\/\//i.test(value)&&url.protocol==='https:'&&!!url.hostname&&!url.username&&!url.password;}
 catch{return false;}
}
const blank={title:'',brand:'',pack:'',category:'',pin:'',price:'',stock:''};
const green='#174B3D',border='#D9E3DB';
const styles=StyleSheet.create({
 page:{flex:1,backgroundColor:'#F4F7F4'},header:{backgroundColor:'#FFFFFF',borderBottomWidth:1,borderColor:border},
 container:{width:'100%',maxWidth:1080,alignSelf:'center'},row:{flexDirection:'row',alignItems:'center',gap:10},
 brand:{backgroundColor:green,padding:10,borderRadius:12},card:{backgroundColor:'#FFFFFF',borderWidth:1,borderColor:border,borderRadius:18},
 heading:{fontSize:30,color:green},subheading:{fontSize:18,color:green},action:{flexDirection:'row',alignItems:'center',justifyContent:'center',paddingHorizontal:16,minHeight:44,gap:7,borderRadius:12,backgroundColor:green},
 quiet:{alignItems:'center',justifyContent:'center',minHeight:44,paddingHorizontal:12,borderRadius:10},
 divider:{borderTopWidth:1,borderColor:border},warning:{color:'#92501C'},error:{color:'#A13E34'},
});
function ProductEditor({editor,close,saved}:{editor:Editor;close:()=>void;saved:(stock:number,title:string)=>void}){
 const old=editor.original;
 const [photo,setPhoto]=useState<PhotoEdit|null>(null),[preparing,setPreparing]=useState(false);
 const [linkResult,setLinkResult]=useState<{url:string;loaded:boolean}|null>(null);
 const link=photo?.kind==='link'?photo.value.trim():'';
 const newLink=!!link && link!==old?.photoUrl;
 const linkReady=!newLink || (linkResult?.url===link && linkResult.loaded);
 const preview=photo===null?(old?productPhoto(old):null):photo.kind==='link'?(validPhotoLink(link)?link:null):photo.value?'data:image/jpeg;base64,'+photo.value:null;
 const [form,setForm]=useState(old?{title:old.title,brand:old.brand,pack:old.pack,category:old.category,pin:old.pin,price:String(old.priceMinor/100),stock:String(old.stock)}:blank);
 const [error,setError]=useState(''),[busy,setBusy]=useState(false);
 const guard=useRef(false),wide=useWindowDimensions().width>=620;
 function field(key:keyof typeof blank,label:string,placeholder:string,maxLength:number){
  return <View style={{flex:wide?1:undefined,minWidth:0}}><Field label={label} value={form[key]} placeholder={placeholder} maxLength={maxLength} editable={!busy}
   keyboardType={key==='price'?'decimal-pad':key==='stock'||key==='pin'?'number-pad':'default'}
   onChangeText={value=>setForm(v=>({...v,[key]:value}))}/></View>;
 }
 async function submit(){
  if(guard.current||preparing||!linkReady)return;
  const {title,brand,pack,category,pin}=form;
  if(![title,brand,pack,category].every(s=>s.trim())||!(/^[1-9]\d{5}$/.test(pin))){
   setError('Enter a name, brand, pack, category and six-digit delivery PIN.');return;
  }
  const priceMinor=Math.round(Number(form.price)*100),stock=Number(form.stock);
  if(!/^\d+(\.\d{1,2})?$/.test(form.price)||priceMinor<1||priceMinor>100000000){
   setError('Enter a price from ₹0.01 to ₹10,00,000, using up to two decimal places.');return;
  }
  if(!/^\d+$/.test(form.stock)||stock>1000000){
   setError('Enter a whole stock quantity between 0 and 10,00,000.');return;
  }
  guard.current=true;setBusy(true);setError('');
  try{
   const imageChange=photo===null?{}:link?{photoUrl:link}:{photoBase64:photo.kind==='upload'?photo.value:''};
   await rsApi('/staff/products/'+editor.id,'PUT',{title:title.trim(),brand:brand.trim(),pack:pack.trim(),category:category.trim(),pin,priceMinor,stock,...imageChange,revision:old?.revision??-1});
   saved(stock,title.trim());
  }catch(e){setError((e as Error).message);}
  finally{guard.current=false;setBusy(false);}
 }
 return <View style={{gap:16}}>
  <Pressable accessibilityRole="button" disabled={busy} onPress={close} style={[styles.row,{alignSelf:'flex-start',minHeight:44}]}><ArrowLeft size={18} color={green}/><Label>Back to inventory</Label></Pressable>
  <Heading style={styles.heading}>{!old?'Add product':old.stock===0?'Restock product':'Edit product'}</Heading>
  <View style={[styles.card,{padding:wide?24:16}]}>
   {old?<View style={{gap:4,marginBottom:20}}><Heading style={styles.subheading}>{old.title}</Heading><Label muted>{old.brand} · {old.pack} · PIN {old.pin}</Label></View>:<>
    {field('title','Product name and variant','e.g. Toned milk',150)}
    <View style={{flexDirection:wide?'row':'column',gap:wide?16:0}}>{field('brand','Brand or grower','Brand name',100)}{field('category','Category','e.g. Dairy',80)}</View>
    <View style={{flexDirection:wide?'row':'column',gap:wide?16:0}}>{field('pack','Pack size','e.g. 500 ml',60)}{field('pin','Delivery PIN','6-digit PIN',6)}</View>
   </>}
   <View style={{flexDirection:wide?'row':'column',gap:wide?16:0}}>{field('price','Selling price (₹)','0.00',12)}{field('stock','Units in stock','0',7)}</View>
   <View style={{gap:8,marginBottom:18}}>
    <Label style={{fontWeight:'700'}}>Product photo</Label>
    <ProductPhotoInput disabled={busy||preparing} onPhoto={value=>setPhoto({kind:'upload',value})} onError={setError} onBusy={setPreparing}/>
    <Field label="Image link" placeholder="https://…" accessibilityHint="Paste a direct link to a product image." keyboardType="url" autoCapitalize="none" autoCorrect={false} maxLength={2048}
     value={photo===null?old?.photoUrl??'':photo.kind==='link'?photo.value:''} editable={!busy&&!preparing}
     onChangeText={value=>{setPhoto({kind:'link',value});if(value.trim()!==link)setLinkResult(null);setError('');}}/>
    {preview&&<Image key={link||'photo'} accessibilityLabel="Product photo preview" source={{uri:preview}} resizeMode="contain" style={{width:96,height:96,borderRadius:8}}
     onLoad={()=>{if(newLink)setLinkResult({url:link,loaded:true});}} onError={()=>{if(newLink)setLinkResult({url:link,loaded:false});}}/>}
    {newLink&&!linkReady&&<Label muted>{!validPhotoLink(link)?'Enter a direct HTTPS image link.':linkResult?.url===link?'Could not load this image. Check the link or choose a file.':'Loading photo preview…'}</Label>}
    {(preview||link)&&<Pressable accessibilityRole="button" disabled={busy||preparing} onPress={()=>setPhoto({kind:'upload',value:''})} style={{alignSelf:'flex-start',paddingVertical:6}}><Label>Remove photo</Label></Pressable>}
   </View>
   {!!error&&<View accessibilityRole="alert" style={{marginBottom:12}}><Label style={styles.error}>{error}</Label></View>}
   <View style={{alignSelf:wide?'flex-start':'stretch'}}><Button title={old?'Save changes':'Publish product'} loading={busy} disabled={preparing||!linkReady} onPress={()=>void submit()}/></View>
  </View>
 </View>;
}

export function RsStaff(){
 applyTheme(false);
 const {logout}=useStore(),wide=useWindowDimensions().width>=720;
 const [rows,setRows]=useState<InventoryProduct[]|null>(null),[filter,setFilter]=useState<Filter>('available'),[query,setQuery]=useState('');
 const [editor,setEditor]=useState<Editor|null>(null),[revision,refresh]=useState(0),[busy,setBusy]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const scroll=useRef<ScrollView>(null);
 useEffect(()=>{
  let active=true,timer:ReturnType<typeof setTimeout>;
  async function load(){
   setBusy(true);
   try{const items=await rsApi<InventoryProduct[]>('/staff/products');if(active){setRows(items);setError('');}}
   catch(e){if(active)setError((e as Error).message);}
   finally{if(active){setBusy(false);timer=setTimeout(()=>void load(),30000);}}
  }
  void load();return ()=>{active=false;clearTimeout(timer);};
 },[revision]);
 useEffect(()=>{scroll.current?.scrollTo({y:0,animated:false});},[editor?.id]);
 const available=rows?.filter(p=>p.stock>0).length??0;
 const words=query.trim().toLowerCase().split(/\s+/);
 const visible=(rows??[]).filter(p=>{
  if((p.stock>0)!==(filter==='available'))return false;
  const text=[p.title,p.brand,p.category,p.pack,p.pin].join(' ').toLowerCase();
  return words.every(w=>text.includes(w));
 });
 const priceChanges=(rows??[]).flatMap(product=>{
  if(product.stock<=0)return [];
  const offer=product.offers.filter(o=>Date.parse(o.freshUntil)>Date.now()).sort((a,b)=>a.priceMinor-b.priceMinor)[0];
  if(!offer||offer.priceMinor>product.priceMinor)return [];
  return [{product,offer}];
 });
 const alerts=(rows??[]).flatMap(product=>product.priceAlert?[product.priceAlert]:[]);
 const actionable=priceChanges.filter(({offer})=>offer.priceMinor>100);
 const priceLock=useRef(false),[lowering,setLowering]=useState(false);
 async function lowerPrices(){
  if(priceLock.current)return;
  priceLock.current=true;setLowering(true);setNotice('');
  let count=0;
  try{
   for(const {product,offer} of actionable){
    if(Date.parse(offer.freshUntil)<=Date.now())continue;
    await rsApi('/staff/products/'+product.id,'PUT',{title:product.title,brand:product.brand,pack:product.pack,
     category:product.category,pin:product.pin,stock:product.stock,revision:product.revision,priceMinor:offer.priceMinor-100});
    count++;
   }
   setNotice(count+' prices lowered.');
  }catch(e){setNotice(count+' prices lowered before the update stopped. '+(e as Error).message);}
  finally{priceLock.current=false;setLowering(false);refresh(n=>n+1);}
 }
 const areaPadding=wide?32:16;
 return <SafeAreaView style={styles.page}><StatusBar style="dark"/>
  <View style={styles.header}><View style={[styles.container,styles.row,{paddingHorizontal:areaPadding,paddingVertical:14}]}>
   <View style={styles.brand}><Store color="#E3F3BC" size={23}/></View>
   <View style={{flex:1}}><Text style={{fontWeight:'800',fontSize:20,color:green}}>RS Store</Text><Label muted>Store admin</Label></View>
   <PriceAlertBell alerts={rows?alerts:null} error={error}/>
   <Pressable accessibilityRole="button" style={[styles.row,styles.quiet]} onPress={()=>void logout()}><LogOut color={green} size={17}/><Label>Log out</Label></Pressable>
  </View></View>
  <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.container,{padding:areaPadding,paddingBottom:40,gap:16}]}>
   {editor?<ProductEditor key={editor.id} editor={editor} close={()=>{setEditor(null);refresh(n=>n+1);}} saved={(stock,title)=>{
    setEditor(null);setQuery('');setFilter(stock>0?'available':'out');setNotice(title+(editor.original?' updated.':' published.'));refresh(n=>n+1);
   }}/>:<>
    <View style={[styles.row,{justifyContent:'space-between',flexWrap:'wrap'}]}><Heading style={styles.heading}>Inventory</Heading>
     <Pressable accessibilityRole="button" style={styles.action} onPress={()=>{setNotice('');setEditor({id:newStoreId()});}}><Plus size={18} color="white"/><Text style={{color:'white',fontWeight:'700'}}>Add product</Text></Pressable></View>
    {rows&&<PriceAlerts alerts={alerts}/>}
    {!!actionable.length&&<Button title={'Set '+actionable.length+' prices ₹1 below their lowest match'} loading={lowering} disabled={busy||lowering} onPress={()=>void lowerPrices()}/>}
    {!!notice&&<View accessibilityLiveRegion="polite"><Label style={{color:green}}>{notice}</Label></View>}
    <View style={styles.card}>
     <View style={{padding:wide?20:14,gap:15}}>
      <View style={styles.row}><View style={[styles.row,{flex:1,borderWidth:1,borderColor:border,borderRadius:10,paddingHorizontal:12,backgroundColor:'#FAFCFA'}]}>
       <Search size={17} color="#64796B"/><TextInput accessibilityLabel="Search inventory" value={query} onChangeText={setQuery} placeholder="Search product, brand or PIN" placeholderTextColor="#637368" maxLength={150} style={{minHeight:44,minWidth:0,flex:1,color:green}}/>
      </View><Pressable accessibilityLabel="Refresh inventory" accessibilityRole="button" style={[styles.quiet,{borderWidth:1,borderColor:border}]} onPress={()=>refresh(n=>n+1)} disabled={busy}><RefreshCw size={18} color={green}/></Pressable></View>
      <View accessibilityRole="tablist" style={[styles.row,{flexWrap:'wrap',gap:6}]}>
       {(['available','out'] as const).map(f=><Pressable key={f} accessibilityRole="tab" accessibilityState={{selected:filter===f}} onPress={()=>setFilter(f)} style={[styles.row,{paddingHorizontal:12,minHeight:42,borderRadius:9,backgroundColor:filter===f?green:'#F0F4F0',gap:7}]}>
        <Text style={{color:filter===f?'white':green,fontWeight:'700'}}>{f==='available'?'Available':'Out of stock'}</Text>
        {rows!==null&&<Text style={{color:filter===f?'#DEEDDC':'#53695B'}}>{f==='available'?available:rows.length-available}</Text>}
       </Pressable>)}
      </View>
     </View>
     {!!error&&<View accessibilityRole="alert" style={{padding:16}}><Label style={styles.error}>{error}</Label></View>}
     {rows===null&&busy&&<ActivityIndicator accessibilityLabel="Loading inventory" style={{margin:24}} color={green}/>}
     {rows!==null&&visible.length===0&&!error&&<View style={[styles.divider,{alignItems:'center',padding:30,gap:8}]}><Package color="#678376" size={25}/><Label>{query.trim()?'No products match your search.':filter==='out'?'No out-of-stock products.':'No available products.'}</Label></View>}
     {visible.map(p=>{
      return <View key={p.id} style={[styles.divider,{padding:wide?20:14,gap:10}]}>
       <View style={{flexDirection:wide?'row':'column',alignItems:wide?'center':'stretch',gap:12}}>
        <View style={[styles.row,{flex:wide?1:undefined}]}><View style={{borderRadius:10,padding:10,backgroundColor:p.stock?'#EAF2E9':'#F5EFE8'}}>{productPhoto(p)?<Image source={{uri:productPhoto(p)!}} accessibilityLabel={p.title} resizeMode="contain" style={{width:36,height:36}}/>:<Box color={p.stock?green:'#8C6748'} size={19}/>}</View>
         <View style={{flex:1,gap:2}}><Text style={{fontSize:17,fontWeight:'700',color:green}}>{p.title}</Text><Label muted>{p.brand} · {p.pack} · PIN {p.pin}</Label></View>
        </View>
        <View style={[styles.row,{gap:wide?22:12}]}><Label style={{fontWeight:'700'}}>{rsMoney(p.priceMinor)}</Label><Label muted style={{flex:wide?undefined:1}}>{p.stock} units</Label>
         <Pressable accessibilityRole="button" accessibilityLabel={(p.stock?'Edit ':'Restock ')+p.title} style={[styles.quiet,{backgroundColor:p.stock?'#ECF2ED':'#F8ECD9'}]} onPress={()=>{setNotice('');setEditor({id:p.id,original:p});}}><Text style={{color:green,fontWeight:'700'}}>{p.stock?'Edit':'Restock'}</Text></Pressable>
        </View>
       </View>
       {p.priceAlert&&<InventoryPriceWarning alert={p.priceAlert}/>}
      </View>;
     })}
    </View>
   </>}
  </ScrollView>
 </SafeAreaView>;
}

