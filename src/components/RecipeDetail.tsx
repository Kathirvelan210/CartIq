import React from 'react';
import {Pressable, View} from 'react-native';
import {Check, SlidersHorizontal} from 'lucide-react-native';
import type {RecipeEntry} from '../services/recipe-intelligence';
import {C} from '../theme';
import {Heading, Label, ui} from './ui';
import {RecipeStorePack} from './RecipeStorePacks';

type Props = {
  entry: RecipeEntry;
  checked: number[];
  onlyNeeded: boolean;
  onFilter: (onlyNeeded: boolean) => void;
  onCheck: (index: number) => void;
  onEdit: () => void;
};

export function RecipeDetail({entry, checked, onlyNeeded, onFilter, onCheck, onEdit}: Props) {
  const {recipe} = entry;
  const remaining = recipe.ingredients.length - checked.length;
  const facts = [
    ['Servings', String(recipe.servings)],
    ['Prep', recipe.prepMinutes + ' min'],
    ['Cook', recipe.cookMinutes + ' min'],
  ];
  return <>
    <View style={{borderRadius:20, overflow:'hidden', backgroundColor:C.hero, marginBottom:14}}>
      <View style={{padding:20, gap:8}}>
        <View style={[ui.row, {justifyContent:'space-between', gap:12}]}>
          <Label style={{flex:1, color:C.lime, fontSize:13, fontWeight:'700'}}>
            {entry.kind==='CURATED'?'Curated recipe':'AI recipe draft'}
          </Label>
          <Pressable accessibilityRole="button" accessibilityLabel="Change recipe preferences" onPress={onEdit}
            style={[ui.row,{gap:6, minHeight:44, paddingHorizontal:4}]}>
            <SlidersHorizontal size={15} color="#FFF"/><Label style={{color:'#FFF', fontSize:13}}>Preferences</Label>
          </Pressable>
        </View>
        <Heading style={{color:'#FFF', fontSize:30, lineHeight:36}}>{recipe.name}</Heading>
        <Label style={{color:'#E5F0E9', lineHeight:22}}>{recipe.description}</Label>
        <Label style={{color:'#D2E5D8', fontSize:13}}>{[recipe.cuisine, recipe.diet==='NON_VEGETARIAN'?'Non-vegetarian':'Vegetarian',
          recipe.difficulty.slice(0,1)+recipe.difficulty.slice(1).toLowerCase()].filter(Boolean).join('  ·  ')}</Label>
      </View>
      <View style={{flexDirection:'row', backgroundColor:C.greenDark, paddingVertical:14}}>
        {facts.map(([label,value],i)=><View key={label} style={{flex:1, paddingHorizontal:12, alignItems:'center',
          borderLeftWidth:i?1:0, borderColor:'#396454'}}>
          <Label style={{color:'#CEE0D5', fontSize:12, lineHeight:18}}>{label}</Label>
          <Label style={{color:'#FFF', fontWeight:'700', fontSize:17, lineHeight:24}}>{value}</Label>
        </View>)}
      </View>
    </View>
    <View style={[ui.card,{padding:16, gap:10, marginBottom:14}]}>
      <View style={[ui.row,{gap:10, justifyContent:'space-between',flexWrap:'wrap'}]}>
        <Heading style={{fontSize:21}}>Ingredients</Heading>
        <View accessibilityLiveRegion="polite"><Label style={{color:C.green, fontWeight:'700'}}>{remaining} to buy</Label></View>
      </View>
      <Label muted>Check the ingredients you already have.</Label>
      <View style={{flexDirection:'row', backgroundColor:C.surface, borderRadius:12, padding:3}}>
        {[false,true].map(needed=><Pressable key={String(needed)} accessibilityRole="button"
          accessibilityState={{selected:needed===onlyNeeded}} onPress={()=>onFilter(needed)}
          style={{flex:1, minHeight:44, justifyContent:'center', alignItems:'center', borderRadius:10,
            backgroundColor:needed===onlyNeeded?C.green:C.surface}}>
          <Label style={{fontWeight:'700',color:needed===onlyNeeded?C.onGreen:C.muted}}>{needed?'Shopping list':'All ingredients'}</Label>
        </Pressable>)}
      </View>
      <View>
        {recipe.ingredients.map((part,i)=>{
          const owned=checked.includes(i);
          if(onlyNeeded&&owned)return null;
          return <View key={entry.id+':'+i} style={{borderTopWidth:1,borderColor:C.line,paddingVertical:6}}>
            <Pressable accessibilityRole="checkbox" accessibilityLabel={`Already have ${part.name}, ${part.quantity} ${part.unit}`}
              accessibilityState={{checked:owned}} onPress={()=>onCheck(i)}
              style={[ui.row,{gap:10,minHeight:48,paddingVertical:5}]}>
              <View style={{width:24,height:24,borderRadius:8,borderWidth:1.5,borderColor:owned?C.green:C.muted,
                backgroundColor:owned?C.green:C.paper,alignItems:'center',justifyContent:'center'}}>
                {owned&&<Check size={16} strokeWidth={3} color={C.onGreen}/>}
              </View>
              <Label style={{flex:1,fontSize:16,fontWeight:'600',color:owned?C.muted:C.text,
                textDecorationLine:owned?'line-through':'none'}}>{part.name}</Label>
              <Label style={{maxWidth:'38%',textAlign:'right',fontWeight:'700'}}>{part.quantity} {part.unit}</Label>
            </Pressable>
            {!owned&&<RecipeStorePack name={part.name}/>}
          </View>;
        })}
        {onlyNeeded&&remaining===0&&<Label style={{paddingVertical:12,color:C.green}}>All ingredients are on hand.</Label>}
      </View>
    </View>
    <View style={[ui.card,{gap:14,marginBottom:14}]}>
      <Heading style={{fontSize:21}}>How to cook</Heading>
      {recipe.steps.map((step,i)=><View key={i} style={{flexDirection:'row',alignItems:'flex-start',gap:12}}>
        <View style={{width:30,height:30,borderRadius:10,backgroundColor:C.mint,alignItems:'center',justifyContent:'center'}}>
          <Label style={{fontWeight:'700',color:C.green}}>{i+1}</Label>
        </View>
        <Label style={{flex:1,lineHeight:23,paddingTop:3}}>{step}</Label>
      </View>)}
      {!!recipe.substitutions.length&&<View style={{borderTopWidth:1,borderColor:C.line,paddingTop:12,gap:6}}>
        <Label style={{fontWeight:'700'}}>Suggested substitutions</Label>
        {recipe.substitutions.map((item,i)=><Label key={i}>{item}</Label>)}
      </View>}
    </View>
  </>;
}
