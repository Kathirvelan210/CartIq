import React,{useState} from 'react';
import {Pressable,View} from 'react-native';
import {ChevronLeft,ChevronRight} from 'lucide-react-native';
import type {ShoppingDay} from '../services/workspace';
import {C,money} from '../theme';
import {Heading,IconButton,Label,ui} from './ui';

const monthLabel=new Intl.DateTimeFormat('en-IN',{month:'long',year:'numeric',timeZone:'UTC'});
const dateLabel=new Intl.DateTimeFormat('en-IN',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'});
const count=(n:number,word:string)=>n+' '+word+(n===1?'':'s');

export function ShoppingActivityChart({days,currentMonth}:{days:ShoppingDay[];currentMonth:string}){
 const [offset,setOffset]=useState(0);
 const [measure,setMeasure]=useState<'spending'|'packs'>('spending');
 const month=new Date(currentMonth+'-01T00:00:00Z');
 month.setUTCMonth(month.getUTCMonth()-offset);
 const prefix=month.toISOString().slice(0,7);
 const rows=days.filter(d=>d.day.startsWith(prefix));
 const amount=(d:ShoppingDay)=>measure==='spending'?d.amountMinor:d.packs;
 const largest=Math.max(1,...rows.map(amount));
 const total=rows.reduce((sum,d)=>sum+amount(d),0);
 return <View style={{gap:14}}>
  <View style={[ui.row,{justifyContent:'space-between'}]}>
   <Heading style={{fontSize:18}}>{monthLabel.format(month)}</Heading>
   <View style={ui.row}>
    {offset<5&&<IconButton label="Previous month" onPress={()=>setOffset(offset+1)}><ChevronLeft color={C.green} size={20}/></IconButton>}
    {offset>0&&<IconButton label="Next month" onPress={()=>setOffset(offset-1)}><ChevronRight color={C.green} size={20}/></IconButton>}
   </View>
  </View>
  <View accessibilityRole="tablist" style={[ui.row,{gap:6}]}>
   {(['spending','packs'] as const).map(key=><Pressable key={key} accessibilityRole="tab"
    accessibilityState={{selected:measure===key}} onPress={()=>setMeasure(key)}
    style={[ui.pill,{paddingVertical:9,backgroundColor:measure===key?C.green:C.surface}]}>
    <Label style={{color:measure===key?C.onGreen:C.text}}>{key==='spending'?'Spending':'Packs bought'}</Label>
   </Pressable>)}
  </View>
  {rows.length===0?<Label muted>No purchases or expenses recorded this month.</Label>:<>
   <Label muted>{measure==='spending'?money(total/100)+' in orders and recorded expenses':count(total,'pack')+' bought this month'}</Label>
   {rows.map(row=>{
    const value=amount(row);
    const details=[row.purchases&&count(row.purchases,'purchase'),row.expenses&&count(row.expenses,'recorded expense')].filter(Boolean).join(' · ');
    return <View key={row.day} style={{gap:4}}>
     <View style={[ui.row,{justifyContent:'space-between'}]}><Label>{dateLabel.format(new Date(row.day+'T00:00:00Z'))}</Label>
      <Label style={{fontWeight:'700'}}>{measure==='spending'?money(value/100):count(value,'pack')}</Label></View>
     <View style={{height:9,backgroundColor:C.surface,borderRadius:5}}><View style={{height:9,width:`${100*value/largest}%`,borderRadius:5,backgroundColor:C.green}}/></View>
     <Label muted style={{fontSize:12}}>{details}</Label>
    </View>;
   })}
  </>}
 </View>;
}
