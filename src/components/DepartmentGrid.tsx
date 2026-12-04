import React, {useState} from 'react';
import {Image, Linking, Pressable, Text, View, useWindowDimensions} from 'react-native';
import {ChevronDown, ChevronUp} from 'lucide-react-native';
import {C} from '../theme';
import {Label} from './ui';
import {departments, featuredDepartments, moreDepartments, type GroceryCategory} from '../services/grocery-categories';
import {departmentPhotos} from '../services/department-photos';
import credits from '../../assets/departments/credits.json';

export function DepartmentGrid({open}: {open: (category: GroceryCategory) => void}) {
  const {width} = useWindowDimensions();
  const [expanded, setExpanded] = useState(false);
  const [showCredits, setShowCredits] = useState(false);
  const [hovered, setHovered] = useState<GroceryCategory | null>(null);
  const [focused, setFocused] = useState<GroceryCategory | null>(null);
  const columns = width >= 1120 ? 6 : width >= 760 ? 4 : width >= 490 ? 3 : 2;
  const visible = expanded ? [...featuredDepartments, ...moreDepartments] : featuredDepartments;
  const ToggleIcon = expanded ? ChevronUp : ChevronDown;
  return <View style={{gap: 14}}>
    <View style={{flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5}}>
      {visible.map(id => <View key={id} style={{width: (100 / columns + '%') as `${number}%`, padding: 5}}>
        <Pressable accessibilityRole="button" accessibilityLabel={'Shop ' + departments[id].label}
          onPress={() => open(id)} onHoverIn={() => setHovered(id)} onHoverOut={() => setHovered(null)}
          onFocus={() => setFocused(id)} onBlur={() => setFocused(null)}
          style={({pressed}) => ({
            flex: 1, padding: 9, gap: 8, borderWidth: 1, borderRadius: 14,
            borderColor: pressed || hovered === id || focused === id ? C.green : C.line,
            backgroundColor: pressed ? C.mint : C.paper,
          })}>
          <View style={{width: '100%', aspectRatio: 1, borderRadius: 9, overflow: 'hidden', backgroundColor: C.surface}}>
            <Image source={departmentPhotos[id]} resizeMode="cover" accessible={false} style={{width: '100%', height: '100%'}}/>
          </View>
          <Text numberOfLines={2} style={{fontWeight: '600', fontSize: 14, lineHeight: 19, color: C.text, paddingHorizontal: 2, paddingBottom: 2}}>
            {departments[id].label}
          </Text>
        </Pressable>
      </View>)}
    </View>
    <Pressable accessibilityRole="button" accessibilityState={{expanded}} onPress={() => setExpanded(!expanded)}
      style={{alignSelf: 'center', flexDirection: 'row', gap: 6, alignItems: 'center', paddingVertical: 12, paddingHorizontal: 16}}>
      <Label style={{color: C.green, fontWeight: '600'}}>{expanded ? 'Show fewer departments' : 'More departments'}</Label>
      <ToggleIcon size={16} color={C.green}/>
    </Pressable>
    {expanded && <Pressable accessibilityRole="button" accessibilityState={{expanded: showCredits}} onPress={() => setShowCredits(!showCredits)}>
      <Label muted style={{fontSize: 12}}>Department photo credits</Label>
    </Pressable>}
    {expanded && showCredits && credits.filter(c => ['pulses', 'flour', 'personal', 'baby', 'frozen'].includes(c.slug)).map(c => <View key={c.slug}>
      <Text accessibilityRole="link" onPress={() => void Linking.openURL(c.url)} style={{color: C.green}}>{c.title} · Wikimedia Commons</Text>
      <Label muted>{c.author}</Label>
      <Text accessibilityRole={c.licenseUrl ? 'link' : undefined} onPress={c.licenseUrl ? () => void Linking.openURL(c.licenseUrl) : undefined} style={{color: C.muted}}>{c.license}</Text>
    </View>)}
  </View>;
}
