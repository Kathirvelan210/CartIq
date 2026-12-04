import React,{useRef} from 'react';
import {Image,View} from 'react-native';
import * as Picker from 'expo-image-picker';
import {manipulateAsync,SaveFormat} from 'expo-image-manipulator';
import {Button} from './ui';

export type ProductPhotoInputProps={disabled:boolean;onPhoto:(data:string)=>void;onBusy:(busy:boolean)=>void;onError:(message:string)=>void};
export function ProductPhotoInput({disabled,onPhoto,onBusy,onError}:ProductPhotoInputProps){
 const picking=useRef(false);
 async function pick(camera:boolean){
  if(disabled||picking.current)return;
  picking.current=true;
  onBusy(true);
  onError('');
  try{
   if(camera && !(await Picker.requestCameraPermissionsAsync()).granted){
    onError('Allow camera access in Settings, or choose a photo from your library.');
    return;
   }
   const options:Picker.ImagePickerOptions={mediaTypes:['images'],quality:1};
   const result=camera?await Picker.launchCameraAsync(options):await Picker.launchImageLibraryAsync(options);
   if(result.canceled)return;
   const asset=result.assets[0];
   if(!asset)throw Error('No photo was selected.');
   const {width,height}=asset.width&&asset.height?asset:await Image.getSize(asset.uri);
   const resize=width>=height?{width:768}:{height:768};
   const image=await manipulateAsync(asset.uri,Math.max(width,height)>768?[{resize}]:[],{compress:0.8,format:SaveFormat.JPEG,base64:true});
   if(!image.base64 || image.base64.length>700000)throw Error('Choose a smaller photo.');
   onPhoto(image.base64);
  }catch(e){onError(e instanceof Error?e.message:'The photo could not be opened.');}
  finally{picking.current=false;onBusy(false);}
 }
 return <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>
  <Button secondary title="Take photo" disabled={disabled} onPress={()=>void pick(true)}/>
  <Button secondary title="Choose from library" disabled={disabled} onPress={()=>void pick(false)}/>
 </View>;
}
