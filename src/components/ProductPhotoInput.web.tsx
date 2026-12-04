import React from 'react';
import type {ProductPhotoInputProps} from './ProductPhotoInput';

async function prepare(file:File){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Choose a JPG, PNG or WebP image.');
 if(file.size>10*1024*1024)throw Error('Choose a photo smaller than 10 MB.');
 const url=URL.createObjectURL(file);
 try{
  const image=new Image();
  image.src=url;
  await image.decode();
  const scale=Math.min(1,768/Math.max(image.naturalWidth,image.naturalHeight));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
  canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
  const ctx=canvas.getContext('2d');
  if(!ctx)throw Error('Your browser could not prepare this photo.');
  ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(image,0,0,canvas.width,canvas.height);
  const data=canvas.toDataURL('image/jpeg',0.82);
  if(!data.startsWith('data:image/jpeg;base64,')||data.length>700000)throw Error('Try a smaller photo.');
  return data.slice('data:image/jpeg;base64,'.length);
 }finally{URL.revokeObjectURL(url);}
}
export function ProductPhotoInput({disabled,onBusy,onPhoto,onError}:ProductPhotoInputProps){
 async function select(event:React.ChangeEvent<HTMLInputElement>){
   const file=event.currentTarget.files?.[0];event.currentTarget.value='';
   if(!file)return;
   onBusy(true);onError('');
   try{onPhoto(await prepare(file));}catch(e){onError(e instanceof Error?e.message:'Choose a readable image.');}
   finally{onBusy(false);}
 }
 return <div style={{display:'flex',flexWrap:'wrap',alignItems:'center',gap:12}}>
  {typeof window!=='undefined' && window.matchMedia('(pointer: coarse)').matches &&
   <label style={{display:'grid',gap:4}}>Take photo
    <input type="file" aria-label="Take product photo" capture="environment" accept="image/*" disabled={disabled} onChange={select}/>
   </label>}
  <input type="file" aria-label="Choose product photo" accept="image/jpeg,image/png,image/webp" disabled={disabled}
   style={{maxWidth:'100%',minHeight:32}} onChange={select}/>
 </div>;
}
