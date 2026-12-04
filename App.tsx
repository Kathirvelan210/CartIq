import {browserSearchStorage,clearRecentQueries,recentQueries,rememberQuery} from './src/services/recent-queries';
import {EssentialsBanner} from './src/components/EssentialsBanner';
import {DepartmentRail} from './src/components/DepartmentRail';
import React,{useEffect,useRef,useState} from 'react';
import {BackHandler,KeyboardAvoidingView,Platform,Pressable,RefreshControl,ScrollView,Text,TextInput,View,useWindowDimensions} from 'react-native';
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context';
import {StatusBar} from 'expo-status-bar';
import {ArrowUpRight,ChevronDown,ChefHat,House,MapPin,Search,ShieldCheck,Sparkles,UserRound,X,ShoppingCart,Sun,Moon} from 'lucide-react-native';
import {Provider,useStore} from './src/store';
import {Product} from './src/types';
import {C,applyTheme} from './src/theme';
import {ProductArt} from './src/components/ProductArt';
import {Discover} from './src/screens/Discover';
import {Details} from './src/screens/Details';
import {Account,Auth} from './src/screens/Account';
import {Admin} from './src/screens/Admin';
import {RsBasket} from './src/screens/RsShop';
import {SuperAdmin} from './src/screens/SuperAdmin';
import {RsStaff} from './src/screens/RsStaff';
import {RsCartProvider,useRsCart} from './src/services/rs-store';
import {Recipes,SmartHub} from './src/screens/SmartHub';
import {PurchaseSheet} from './src/components/PurchaseSheet';
import {LocationPicker} from './src/components/LocationPicker';
import type {BrowseIntent} from './src/services/department-lookup';
import {shoppingKey,shoppingLocationLabel} from './src/services/shopping-location';
import {Button,Empty,Heading,IconButton,Label,ui} from './src/components/ui';
type Tab='discover'|'search'|'recipes'|'saved'|'cart'|'smart'|'profile';
class ErrorBoundary extends React.Component<{children:React.ReactNode},{failed:boolean}>{state={failed:false};static getDerivedStateFromError(){return {failed:true};}render(){return this.state.failed?<SafeAreaView style={{flex:1,backgroundColor:C.bg,justifyContent:'center'}}><Empty title="Let’s try that again" body="Something interrupted CartIQ. Your saved finds are still on this device." action="Return to CartIQ" onPress={()=>this.setState({failed:false})}/></SafeAreaView>:this.props.children;}}
function Shell(){const [themeOverride,setThemeOverride]=useState<'light'|'dark'>('light');applyTheme(themeOverride==='dark');const rsCart=useRsCart(),store=useStore(),{width}=useWindowDimensions();const wide=width>=1000;const [discoverLanding,setDiscoverLanding]=useState(true);const [tab,setTab]=useState<Tab>('discover'),[selected,setSelected]=useState<Product|null>(null),[panel,setPanel]=useState<'auth'|'admin'|null>(null),[locationOpen,setLocationOpen]=useState(false);const account=store.user?.id??'';const [history,setHistory]=useState<{account:string;terms:string[]}>({account:'',terms:[]});const recentSearches=history.account===account?history.terms:[];const [searchFocused,setSearchFocused]=useState(false);const [headerSearch,setHeaderSearch]=useState(''),[listingQuery,setListingQuery]=useState(''),[listingCategory,setListingCategory]=useState('All'),[listingRevision,setListingRevision]=useState(0);const scroll=useRef<ScrollView>(null);const [clock,setClock]=useState(0);
 useEffect(()=>{const t=setInterval(()=>setClock(n=>n+1),60000);return()=>clearInterval(t);},[]);
 useEffect(()=>{scroll.current?.scrollTo({y:0,animated:false});},[tab,selected?.id,panel,discoverLanding]);
 useEffect(()=>{const sub=BackHandler.addEventListener('hardwareBackPress',()=>{if(locationOpen){setLocationOpen(false);return true;}if(selected||panel){setSelected(null);setPanel(null);return true;}if(tab!=='discover'){setTab(tab==='saved'?'profile':'discover');return true;}return false;});return()=>sub.remove();},[locationOpen,selected,panel,tab]);
 const landing=tab==='discover'&&discoverLanding&&!selected&&!panel;
 const showSidebar=store.demo&&wide&&!selected&&!panel&&(tab==='search'||tab==='discover'&&!discoverLanding);
 const activeProduct=selected?store.products.find(p=>p.id===selected.id)||selected:null;
 const [recent,setRecent]=useState<Product[]>([]);const [smartPage,setSmartPage]=useState<'Price trends'|'Overview'>('Overview');
 function openSmart(page:'Price trends'|'Cart'|'Overview'|'Recipes'){if(page==='Cart'){go('cart');return;}if(page==='Recipes'){go('recipes');return;}setSmartPage(page);go('smart');}
 function openProduct(product:Product){setSearchFocused(false);setRecent(items=>[product,...items.filter(p=>p.id!==product.id)].slice(0,6));setSelected(product);}
 const nav=[{id:'discover' as Tab,title:'Categories',icon:House},...(wide?[{id:'search' as Tab,title:'Compare',icon:Search}]:[]),{id:'cart' as Tab,title:'Cart',icon:ShoppingCart},{id:'recipes' as Tab,title:'Recipes',icon:ChefHat},{id:'smart' as Tab,title:'AI Smart Tools',icon:Sparkles},{id:'profile' as Tab,title:'Profile',icon:UserRound}];
 const [submitted,setSubmitted]=useState<BrowseIntent>();
 function go(t:Tab){setSubmitted(undefined);setSearchFocused(false);if(t==='discover'){setDiscoverLanding(true);setListingQuery('');setHeaderSearch('');setListingCategory('All');setListingRevision(n=>n+1);}setTab(t);setSelected(null);setPanel(null);}
 function submitSearch(value:string){
  const term=value.trim();
  if(!term)return;
  scroll.current?.scrollTo({y:0,animated:false});
  go('search');setHeaderSearch(term);setListingCategory('All');setListingQuery(term);setListingRevision(n=>n+1);
  setHistory({account,terms:rememberQuery(browserSearchStorage(),account,term,recentSearches)});
  setSubmitted(store.user&&store.shoppingLocation?{scope:shoppingKey(term,store.shoppingLocation,store.user.id),used:false}:undefined);
 }
 function search(){submitSearch(headerSearch);}
 function category(name:string){setDiscoverLanding(name==='All');setListingQuery('');setListingCategory(name);setListingRevision(n=>n+1);setHeaderSearch('');setTab('discover');setSelected(null);setPanel(null);}
 function close(){setSelected(null);setPanel(null);}
  useEffect(()=>{setPanel(null);setSelected(null);setRecent([]);setHistory({account,terms:recentQueries(browserSearchStorage(),account)});setHeaderSearch('');setListingQuery('');setSubmitted(undefined);setListingRevision(n=>n+1);},[account]);
  useEffect(()=>{
   if(store.user&&!store.offline&&store.locationSettingsReady&&store.locationConsent===null)setLocationOpen(true);
  },[store.user?.id,store.offline,store.locationSettingsReady,store.locationConsent]);
 function renderNav(vertical=false){const activeTab=!wide&&tab==='search'?'discover':tab;return nav.map(({id,title,icon:Icon})=><Pressable key={id} accessibilityRole="tab" accessibilityState={{selected:activeTab===id&&!panel&&!selected}} accessibilityLabel={title} onPress={()=>go(id)} style={({pressed})=>({flex:vertical?undefined:1,flexDirection:vertical?'row':'column',gap:vertical?14:5,alignItems:'center',justifyContent:vertical?'flex-start':'center',minHeight:vertical?54:62,paddingHorizontal:vertical?20:8,marginBottom:vertical?8:0,borderRadius:14,backgroundColor:activeTab===id?(vertical?C.mint:'transparent'):'transparent',opacity:pressed?.6:1})}><Icon size={vertical?20:22} color={activeTab===id?C.green:C.muted} strokeWidth={activeTab===id?2.3:1.7}/><Text style={{fontSize:vertical?14:10,fontWeight:activeTab===id?'700':'500',color:activeTab===id?C.green:C.muted}}>{title}</Text></Pressable>);}
 if(store.demo&&!store.offline)return <SafeAreaView style={{flex:1,padding:24,justifyContent:'center'}}>
  <Text accessibilityRole="header">Customer catalogue unavailable</Text>
  <Text>This backend is serving sample inventory. Connect a verified CartIQ backend to continue.</Text>
  <Pressable accessibilityRole="button" onPress={()=>void store.refresh()}><Text>Check backend again</Text></Pressable>
 </SafeAreaView>;
 return <SafeAreaView style={{flex:1,backgroundColor:C.bg}} edges={['top','left','right']}><StatusBar style={C.dark?'light':'dark'}/><View style={{flex:1,flexDirection:'column',maxWidth:1920,width:'100%',alignSelf:'center'}}>
 <View style={{flex:1,minWidth:0}}><View style={{backgroundColor:C.dark?C.surface:'#FFFBEA',paddingHorizontal:wide?60:16,paddingTop:wide?22:12,paddingBottom:20}}><View style={{width:'100%',maxWidth:1600,alignSelf:'center',gap:22}}><View style={[ui.row,{justifyContent:'space-between',gap:16}]}><Pressable accessibilityRole="button" accessibilityLabel="CartIQ home" onPress={()=>go('discover')}><Text style={{fontSize:wide?36:27,fontWeight:'900',letterSpacing:-1.5,color:C.green}}>cartiq<Text style={{color:C.brandStar}}>✦</Text></Text></Pressable>{wide&&<View style={{flex:1,flexDirection:'row',justifyContent:'center',gap:width<1200?2:8}}>
  {nav.filter(n=>n.id!=='cart').map(({id,title,icon:Icon})=>{
   const active=tab===id&&!panel&&!selected;
   return <Pressable key={id} accessibilityRole="button" accessibilityLabel={title} aria-current={active?'page':undefined}
    onPress={()=>go(id)} style={({pressed})=>({flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6,
     minHeight:42,paddingHorizontal:width<1200?8:13,borderRadius:12,backgroundColor:active?C.green:pressed?C.mint:'transparent'})}>
    <Icon size={17} strokeWidth={active?2.2:1.8} color={active?C.onGreen:C.green}/>
    <Label style={{fontSize:14,fontWeight:active?'700':'500',color:active?C.onGreen:C.text}}>{title}</Label>
   </Pressable>;
  })}
 </View>}<View style={[ui.row,{gap:10}]}><Pressable accessibilityRole="button" onPress={()=>{if(store.user)void store.logout();else setPanel('auth');}} style={{paddingHorizontal:16,paddingVertical:11,borderRadius:12,borderWidth:1,borderColor:C.green,backgroundColor:C.paper}}><Label style={{color:C.green,fontSize:12}}>{store.user?'Log out':'Log in'}</Label></Pressable><IconButton label={C.dark?'Switch to light theme':'Switch to dark theme'} onPress={()=>setThemeOverride(C.dark?'light':'dark')}>{C.dark?<Sun size={18} color={C.green}/>:<Moon size={18} color={C.green}/>}</IconButton></View></View><View style={[ui.row,{gap:12}]}><View style={[ui.row,{flex:1,minWidth:0,gap:10,backgroundColor:C.paper,borderWidth:1,borderColor:C.line,borderRadius:12,paddingHorizontal:16}]}><Search size={20} color={C.muted}/><TextInput accessibilityLabel="Search groceries" placeholder="Search groceries, brands, categories or pack sizes" placeholderTextColor={C.muted} value={headerSearch} maxLength={100} onFocus={()=>setSearchFocused(true)} onChangeText={setHeaderSearch} onSubmitEditing={search} returnKeyType="search" style={{flex:1,minWidth:0,minHeight:56,fontSize:wide?16:13,color:C.text}}/>{!!headerSearch&&<IconButton label="Clear grocery search" onPress={()=>setHeaderSearch('')}><X size={16} color={C.muted}/></IconButton>}<Pressable accessibilityRole="button" onPress={search}><Label style={{color:C.green,fontWeight:'700'}}>Search</Label></Pressable></View><Pressable accessibilityRole="button" accessibilityLabel="Open CartIQ cart" onPress={()=>go('cart')} style={[ui.row,{gap:8,paddingHorizontal:wide?22:12,height:56,backgroundColor:C.mint,borderWidth:1,borderColor:C.line,borderRadius:12}]}><ShoppingCart size={21} color={C.green}/><Label style={{fontWeight:'700',color:C.green}}>Cart ({rsCart.lines.reduce((n,e)=>n+e.quantity,0)})</Label></Pressable></View></View></View>
 {searchFocused&&!headerSearch.trim()&&recentSearches.length>0&&<View style={{backgroundColor:C.paper,paddingHorizontal:22,paddingBottom:10}}>
  <View style={[ui.row,{justifyContent:'space-between'}]}><Label muted>Recent searches</Label><Pressable accessibilityRole="button" onPress={()=>{clearRecentQueries(browserSearchStorage(),account);setHistory({account,terms:[]});}}><Label>Clear history</Label></Pressable></View>{recentSearches.map(term=><Pressable key={term} accessibilityRole="button" onPress={()=>submitSearch(term)} style={{paddingVertical:8}}><Label>{term}</Label></Pressable>)}
 </View>}
 {store.demo&&<View style={{paddingHorizontal:22,paddingVertical:7,backgroundColor:C.orangeLight,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6}}><View style={{width:5,height:5,borderRadius:4,backgroundColor:'#A17F2F'}}/><Text style={{fontSize:10,color:C.orange}}>Sample experience · Illustrative prices, not live store data</Text></View>}
 {!landing&&<Pressable accessibilityRole="button" onPress={()=>setLocationOpen(true)} style={[ui.row,{gap:8,paddingHorizontal:wide?36:16,paddingBottom:10}]}><MapPin size={14} color={C.green}/><Label muted style={{fontSize:12}}>Shopping in {store.shoppingLocation?shoppingLocationLabel(store.shoppingLocation):'an unselected location'} · Change location</Label></Pressable>}
 <KeyboardAvoidingView style={{flex:1,flexDirection:'row'}} behavior={Platform.OS==='ios'?'padding':undefined}>{!store.demo&&wide&&!selected&&!panel&&(tab==='search'||tab==='discover'&&!discoverLanding)&&<DepartmentRail compact={false} current={listingQuery} select={submitSearch}/>}{showSidebar&&<View style={{width:205,backgroundColor:C.paper,borderRightWidth:1,borderColor:C.line,padding:24,paddingTop:34}}><Pressable onPress={()=>go('discover')} accessibilityRole="button" accessibilityLabel="CartIQ home"><Text style={{fontSize:33,fontWeight:'900',letterSpacing:-2,color:C.green}}>cartiq<Text style={{color:C.brandStar,fontSize:28}}>✦</Text></Text></Pressable><Label muted style={{fontSize:10,marginTop:4,letterSpacing:1}}>SHOP SMART. SAVE MORE.</Label><Label style={{fontWeight:'700',marginTop:18,marginBottom:8}}>Grocery categories</Label><ScrollView style={{flex:1,minHeight:180,marginBottom:12}}>{store.categories.map(name=><Pressable key={name} accessibilityRole="button" onPress={()=>category(name)} style={{paddingVertical:12,paddingHorizontal:8,alignItems:'center',gap:6,borderBottomWidth:1,borderColor:C.line,backgroundColor:listingCategory===name?C.mint:C.paper}}>{store.products.find(p=>p.category===name)&&<ProductArt product={store.products.find(p=>p.category===name)!} size={52}/>}<Label style={{fontSize:12,textAlign:'center',fontWeight:listingCategory===name?'700':'400'}}>{name}</Label></Pressable>)}</ScrollView><View style={{marginTop:'auto',backgroundColor:C.surface,borderRadius:18,padding:18,gap:10}}><Sparkles size={24} color={C.green}/><Text style={{fontWeight:'700',fontSize:16,color:C.green}}>Small choices.{ '\n'}Better savings.</Text><Label muted style={{fontSize:11,lineHeight:18}}>Your favourite stores, thoughtfully compared.</Label></View><Label muted style={{fontSize:10,marginTop:20}}>Crafted by Raydon Solutions</Label></View>}
<ScrollView style={{flex:1}}  ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:wide?36:20,paddingBottom:36,maxWidth:1840,width:'100%',alignSelf:'center'}} refreshControl={<RefreshControl refreshing={store.loading} onRefresh={store.refresh} tintColor={C.green}/>}>{landing&&<EssentialsBanner onShop={offset=>scroll.current?.scrollTo({y:offset,animated:true})}/>}
{!store.demo&&!wide&&!selected&&!panel&&tab==='search'&&<DepartmentRail compact current={listingQuery} select={submitSearch}/>}
{panel==='auth'?<Auth back={close}/>:panel==='admin'?<Admin back={close}/>:activeProduct?<Details product={activeProduct} back={close}/>:tab==='cart'?<RsBasket browse={()=>go('discover')} signIn={()=>setPanel('auth')}/>:tab==='recipes'?<Recipes key={account} openAuth={()=>setPanel('auth')} openLocation={()=>setLocationOpen(true)}/>:tab==='smart'?<SmartHub openRecipes={()=>go('recipes')} initialPage={smartPage} openAuth={()=>setPanel('auth')} openProduct={openProduct}/>:tab==='profile'?<Account openSaved={()=>go('saved')} openAuth={()=>setPanel('auth')} openAdmin={()=>setPanel('admin')} openLocation={()=>setLocationOpen(true)}/>:<Discover onResultsOpen={()=>scroll.current?.scrollTo({y:0,animated:false})} onBrowseChange={setDiscoverLanding} key={tab+listingRevision+store.location.id} submitted={submitted} onDepartments={()=>go('discover')} initialQuery={listingQuery} initialCategory={listingCategory} recent={recent} openSmart={openSmart} searchOnly={tab==='search'} savedOnly={tab==='saved'} openProduct={openProduct} openLocation={()=>setLocationOpen(true)}/>}</ScrollView></KeyboardAvoidingView>
 {!wide&&<SafeAreaView edges={['bottom']} style={{backgroundColor:C.paper,borderTopWidth:1,borderColor:C.line}}><View accessibilityRole="tablist" style={{flexDirection:'row',paddingHorizontal:12}}>{renderNav()}</View></SafeAreaView>}
 {store.notice!==''&&<View pointerEvents="none" accessibilityRole="alert" style={{position:'absolute',bottom:wide?25:90,left:20,right:20,alignItems:'center'}}><View style={{backgroundColor:C.greenDark,borderRadius:14,paddingHorizontal:20,paddingVertical:14,maxWidth:500}}><Text style={{fontSize:13,color:'white',textAlign:'center'}}>{store.notice}</Text></View></View>}
 </View></View>
 {locationOpen&&<LocationPicker key={store.user?.id??'guest'} close={()=>setLocationOpen(false)}/>}
 <PurchaseSheet/></SafeAreaView>;
}
export default function App(){applyTheme(false);return <SafeAreaProvider><ErrorBoundary><Provider><RoleWorkspace/></Provider></ErrorBoundary></SafeAreaProvider>;}


function RoleWorkspace(){
 const {user}=useStore();
 if(user?.role==='super_admin')return <SuperAdmin key={user.id}/>;
 if(user?.role==='store_admin')return <RsStaff key={user.id}/>;
 return <RsCartProvider><Shell/></RsCartProvider>;
}
