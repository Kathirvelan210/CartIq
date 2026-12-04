import React from 'react';
import {Pressable,Text,View} from 'react-native';
import {Minus,Plus} from 'lucide-react-native';
import {C} from '../theme';

type Props={name:string;quantity:number;stock:number;disabled?:boolean;onChange:(next:number)=>void;addLabel?:string};

export function CartQuantity({name,quantity,stock,disabled=false,onChange,addLabel='Add'}:Props){
 if(!quantity){
  const inactive=disabled||stock<1;
  return <Pressable accessibilityRole="button" accessibilityLabel={stock?'Add '+name+' from RS Store':name+' sold out'}
   accessibilityState={{disabled:inactive}} disabled={inactive} onPress={()=>onChange(1)}
   style={({pressed})=>({minHeight:42,borderRadius:12,paddingHorizontal:15,flexDirection:'row',gap:6,alignItems:'center',justifyContent:'center',
    backgroundColor:stock?C.green:C.surface,opacity:pressed||disabled?0.65:1})}>
   <Text style={{fontWeight:'700',color:stock?C.onGreen:C.muted}}>{stock?addLabel:'Sold out'}</Text>{stock>0&&<Plus size={16} color={C.onGreen}/>}
  </Pressable>;
 }
 function control(increase:boolean){
  const inactive=disabled||(increase&&quantity>=Math.min(stock,99));
  const Icon=increase?Plus:Minus;
  return <Pressable accessibilityRole="button" accessibilityLabel={(increase?'Increase ':'Decrease ')+name+' quantity'}
   accessibilityState={{disabled:inactive}} disabled={inactive} onPress={()=>onChange(quantity+(increase?1:-1))}
   style={({pressed})=>({width:42,height:42,alignItems:'center',justifyContent:'center',opacity:inactive?0.35:pressed?0.6:1})}>
   <Icon size={17} strokeWidth={2.4} color={C.green}/>
  </Pressable>;
 }
 return <View style={{flexDirection:'row',alignItems:'center',backgroundColor:C.mint,borderRadius:12}}>
  {control(false)}<Text accessibilityLiveRegion="polite" style={{minWidth:19,textAlign:'center',fontWeight:'800',fontVariant:['tabular-nums'],color:C.green}}>{quantity}</Text>{control(true)}
 </View>;
}
