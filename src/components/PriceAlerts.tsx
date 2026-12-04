import React,{useState} from 'react';
import {Modal,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {Bell,TriangleAlert,X} from 'lucide-react-native';
import {rsMoney} from '../services/rs-store';

export type PriceAlert={
 id:string;title:string;pack:string;pin:string;priceMinor:number;otherMinor:number;retailer:string;freshUntil:string;fetchedAt:string;
};
const retailerNames:Record<string,string>={blinkit:'Blinkit',zepto:'Zepto',instamart:'Swiggy Instamart'};
export function InventoryPriceWarning({alert}:{alert:PriceAlert}){
 const saved=Date.parse(alert.freshUntil)<=Date.now();
 return <Text style={styles.delta}>{rsMoney(alert.priceMinor-alert.otherMinor)} above {retailerNames[alert.retailer]??alert.retailer} · {saved?'Saved price':'Today’s price'} {rsMoney(alert.otherMinor)}</Text>;
}

export function PriceAlertBell({alerts,error}:{alerts:PriceAlert[]|null;error:string}){
 const [open,setOpen]=useState(false);
 const count=alerts?.length;
 const label=count===undefined?'Price alerts':`Price alerts (${count})`;
 return <>
  <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={()=>setOpen(true)}
   style={[styles.bell,!!count&&styles.bellActive]}>
   <Bell size={18} color={count?'#99212B':'#50645A'}/>
   <Text accessibilityLiveRegion="polite" style={{fontWeight:'700',color:count?'#99212B':'#50645A'}}>Alerts{count!==undefined?' · '+count:''}</Text>
  </Pressable>
  <Modal visible={open} transparent animationType="fade" onRequestClose={()=>setOpen(false)}>
   <View style={styles.backdrop}><View accessibilityViewIsModal style={styles.dialog}>
    <View style={styles.dialogHeader}><Text accessibilityRole="header" style={styles.heading}>RS Store price alerts</Text>
     <Pressable accessibilityRole="button" accessibilityLabel="Close price alerts" style={styles.close} onPress={()=>setOpen(false)}><X size={21} color="#431E21"/></Pressable>
    </View>
    <ScrollView contentContainerStyle={{padding:14,gap:8}}>
     {!!error&&<Text accessibilityRole="alert" style={styles.delta}>{error}</Text>}
     {alerts?<PriceAlerts alerts={alerts}/>:!error&&<Text style={styles.empty}>Loading price alerts…</Text>}
    </ScrollView>
   </View></View>
  </Modal>
 </>;
}
export function PriceAlerts({alerts}:{alerts:PriceAlert[]}){
 const now=Date.now();
 const current=alerts.filter(a=>a.priceMinor>a.otherMinor)
  .sort((a,b)=>Number(Date.parse(b.freshUntil)>now)-Number(Date.parse(a.freshUntil)>now)
   ||(b.priceMinor-b.otherMinor)-(a.priceMinor-a.otherMinor)||a.title.localeCompare(b.title));
 if(!current.length)return <Text style={styles.empty}>No active price alerts</Text>;
 return <View style={styles.panel}>
  <View style={styles.header}><TriangleAlert color="#A52528" size={22}/>
   <Text accessibilityRole="header" style={styles.heading}>Price alerts</Text>
   <Text accessibilityLiveRegion="polite" accessibilityLabel={current.length+' active alerts'} style={styles.count}>{current.length}</Text>
  </View>
  {current.map(a=><View key={a.id} style={styles.item}>
   <View style={styles.row}><Text style={styles.title}>{a.title} · {a.pack}</Text>
    <Text style={styles.delta}>{rsMoney(a.priceMinor-a.otherMinor)} above {Date.parse(a.freshUntil)>now?'today’s':'saved'} price</Text></View>
   <Text style={styles.detail}>RS Store {rsMoney(a.priceMinor)} · {retailerNames[a.retailer]??a.retailer} {rsMoney(a.otherMinor)} · PIN {a.pin}</Text>
   {Date.parse(a.freshUntil)<=now&&<Text style={styles.detail}>Last checked {new Date(a.fetchedAt).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Kolkata'})}</Text>}
  </View>)}
 </View>;
}
const styles=StyleSheet.create({
 bell:{minHeight:44,flexDirection:'row',gap:6,alignItems:'center',paddingHorizontal:10,borderRadius:10,backgroundColor:'#F1F4F1'},
 bellActive:{backgroundColor:'#FCE4E2'},
 backdrop:{flex:1,backgroundColor:'rgba(24,38,32,0.45)',justifyContent:'center',alignItems:'center',padding:16},
 dialog:{width:'100%',maxWidth:620,maxHeight:'88%',flexShrink:1,backgroundColor:'#fff',borderRadius:16,overflow:'hidden'},
 dialogHeader:{paddingLeft:16,paddingRight:8,flexDirection:'row',alignItems:'center',borderBottomWidth:1,borderColor:'#E2E8E3'},
 close:{minWidth:44,minHeight:48,alignItems:'center',justifyContent:'center'},
 panel:{backgroundColor:'#FFF5F4',borderWidth:1,borderLeftWidth:4,borderColor:'#E2A4A3',borderLeftColor:'#B72830',borderRadius:14,overflow:'hidden'},
 header:{paddingHorizontal:16,paddingVertical:12,backgroundColor:'#FCE4E2',flexDirection:'row',alignItems:'center',gap:9},
 heading:{flex:1,fontSize:18,fontWeight:'700',color:'#762027'},
 count:{backgroundColor:'#9F2730',color:'#fff',paddingHorizontal:9,paddingVertical:2,borderRadius:12,fontWeight:'700'},
 item:{paddingHorizontal:16,paddingVertical:10,borderTopWidth:1,borderColor:'#F1CDCA',gap:4},
 row:{flexDirection:'row',alignItems:'baseline',flexWrap:'wrap',gap:6},
 title:{flexGrow:1,flexShrink:1,fontSize:15,fontWeight:'700',color:'#431E21'},
 delta:{color:'#99212B',fontWeight:'700',fontSize:13},
 detail:{color:'#664449',fontSize:13,lineHeight:18},empty:{fontSize:14,color:'#50645A'}
});
