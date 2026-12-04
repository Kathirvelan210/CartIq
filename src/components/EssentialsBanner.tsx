import React,{useRef} from 'react';
import {Image,Pressable,Text,View,useWindowDimensions} from 'react-native';
import {ArrowRight} from 'lucide-react-native';

const artwork=require('../../assets/daily-essentials.jpg');
const aspect=2700/573;
const spacing=16;

export function EssentialsBanner({onShop}:{onShop:(offset:number)=>void}){
 const compact=useWindowDimensions().width<760;
 const bottom=useRef(0);
 return <Pressable accessibilityRole="button" accessibilityLabel="Shop now — browse daily essentials by category"
  onLayout={({nativeEvent:{layout}})=>{bottom.current=layout.y+layout.height+spacing;}}
  onPress={()=>onShop(bottom.current)}
  style={({pressed})=>({width:'100%',maxWidth:1240,alignSelf:'center',marginBottom:spacing,
   borderRadius:16,overflow:'hidden',backgroundColor:'#31773C',opacity:pressed?0.92:1})}>
  {compact?<View style={{flexDirection:'row',minHeight:148}}>
   <View style={{flex:1,padding:16,justifyContent:'center',alignItems:'flex-start',gap:12}}>
    <Text style={{color:'white',fontWeight:'800',fontSize:22,lineHeight:26,letterSpacing:-0.5}}>Stock up on daily essentials</Text>
    <View style={{flexDirection:'row',alignItems:'center',gap:8,borderRadius:8,paddingVertical:7,paddingHorizontal:12,backgroundColor:'#FFF'}}>
     <Text style={{color:'#174F3D',fontSize:14,fontWeight:'700'}}>Shop now</Text><ArrowRight size={15} color="#174F3D"/>
    </View>
   </View>
   <View style={{width:'40%',overflow:'hidden'}}>
    <View style={{position:'absolute',top:'-8%',right:-84,height:'116%',aspectRatio:aspect}}>
     <Image source={artwork} accessible={false} resizeMode="cover" style={{width:'100%',height:'100%'}}/>
    </View>
   </View>
  </View>:<View style={{width:'100%',aspectRatio:aspect}}>
   <Image source={artwork} accessible={false} resizeMode="contain" style={{width:'100%',height:'100%'}}/>
  </View>}
 </Pressable>;
}
