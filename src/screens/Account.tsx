import React,{useEffect,useState} from 'react';
import {KeyboardAvoidingView,Modal,Platform,Pressable,Text,View} from 'react-native';
import {ArrowUpRight,ChevronRight,Heart,LogOut,MapPin,Settings,Shield,UserRound} from 'lucide-react-native';
import {C} from '../theme';
import {useStore} from '../store';
import {ApiError} from '../services/api-client';
import {api,setToken,wifiGuest} from '../services/api';
import {Back,Button,Field,Heading,Label,ui} from '../components/ui';
export function Account({openAuth,openAdmin,openLocation,openSaved}:{openSaved:()=>void;openAuth:()=>void;openAdmin:()=>void;openLocation:()=>void}) {const {user,demo,offline,location,saved,logout,toast,setUser}=useStore();const [editing,setEditing]=useState(false),[name,setName]=useState(user?.name||''),[busy,setBusy]=useState(false),[mode,setMode]=useState<'password'|'email'|'verifyEmail'|null>(null),[current,setCurrent]=useState(''),[next,setNext]=useState(''),[confirmLogout,setConfirmLogout]=useState(false);
 const [profileRetry,retryProfile]=useState(0),[profileLoading,setProfileLoading]=useState(false),[profileError,setProfileError]=useState('');
 const userId=user?.id;
 useEffect(()=>{
  if(offline||!userId)return;
  const controller=new AbortController();
  setProfileLoading(true);setProfileError('');
  void api.me(controller.signal)
   .then(profile=>{if(!controller.signal.aborted&&profile.id===userId)setUser(profile);})
   .catch(error=>{if(!controller.signal.aborted)setProfileError(error.message);})
   .finally(()=>{if(!controller.signal.aborted)setProfileLoading(false);});
  return()=>controller.abort();
 },[offline,userId,profileRetry,setUser]);
 const [nameError,setNameError]=useState('');
 async function save(){if(busy)return;if(name.trim().length<2){setNameError('Enter at least two characters.');return;}setBusy(true);setNameError('');try{setUser(await api.updateProfile(name.trim()));setEditing(false);toast('Profile updated.');}catch(e){setNameError((e as Error).message);}finally{setBusy(false);}}
 async function update(){
 if(mode==='email'&&!/^\S+@\S+\.\S+$/.test(next)){toast('Enter a valid email address.');return;}
 if(mode==='verifyEmail'&&!/^[0-9]{8}$/.test(next)){toast('Enter the eight-digit code from your email.');return;}
 if(mode==='password'&&(next.length<12||!current)){toast('Enter your current password and a new password of at least 12 characters.');return;}
 setBusy(true);try{
  if(mode==='email'){await api.changeEmail(next);setMode('verifyEmail');setNext('');toast('Check your new email and enter its verification code.');return;}
  if(mode==='verifyEmail'){await api.verifyEmail(next);await setToken(null);setUser(null);toast('Email updated. Please sign in with your new email.');}
  else{await api.changePassword(current,next);await setToken(null);setUser(null);toast('Password changed. Please sign in again.');}
  setMode(null);setCurrent('');setNext('');
 }catch(e){toast((e as Error).message);}finally{setBusy(false);}}

 return <View><Label style={ui.eyebrow}>YOUR CORNER OF CARTIQ</Label><Heading style={{marginTop:6,marginBottom:24}}>A smarter shopping routine.</Heading><View style={[ui.card,{alignItems:'center',padding:28}]}><View style={{height:70,width:70,borderRadius:24,backgroundColor:C.mint,alignItems:'center',justifyContent:'center'}}><UserRound size={30} color={C.green}/></View><Heading style={{fontSize:23,marginTop:16}}>{user?user.name:'Hello, smart shopper.'}</Heading><Label muted style={{marginTop:5,textAlign:'center'}}>{user?user.email:'Sign in to keep your favourite finds with you.'}</Label>{user&&profileLoading&&<Label muted>Refreshing your profile…</Label>}{user&&profileError&&<View accessibilityRole="alert" style={{marginTop:12}}><Label style={{color:C.red}}>{profileError}</Label><Button title="Retry profile" secondary onPress={()=>retryProfile(n=>n+1)}/></View>}{!user&&<View style={{marginTop:22,width:'100%'}}><Button title={demo?'Explore account screens':'Sign in or create an account'} onPress={openAuth}/></View>}</View>
 {demo&&<View style={{backgroundColor:C.orangeLight,padding:16,borderRadius:15,marginTop:16}}><Label style={{fontSize:12,color:'#95582E'}}>You’re exploring sample grocery data. Your signed-in workspace and preferences are private to your account.</Label></View>}
 <View style={[ui.row,{gap:12,marginTop:20}]}><Pressable accessibilityRole="button" accessibilityLabel="Open saved products" onPress={openSaved} style={[ui.card,{flex:1}]}><Heart size={19} color={C.green}/><Heading style={{marginTop:10}}>{saved.length}</Heading><Label muted style={{fontSize:12}}>Saved finds</Label></Pressable><View style={[ui.card,{flex:1}]}><MapPin size={19} color={C.green}/><Heading style={{marginTop:10,fontSize:17}}>{location.name}</Heading><Label muted style={{fontSize:12}}>Your neighbourhood</Label></View></View>
 <View style={[ui.card,{marginTop:20,padding:8}]}>{[{label:'Delivery location',icon:MapPin,action:openLocation},{label:'Edit profile',icon:UserRound,action:()=>{if(!user){openAuth();return;}setName(user.name);setNameError('');setEditing(true);}},{label:'Change email',icon:ArrowUpRight,action:()=>{if(!user){openAuth();return;}setNext('');setMode('email');}},{label:'Change password',icon:Shield,action:()=>{if(!user){openAuth();return;}setNext('');setMode('password');}},...(offline||user?.role==='admin'?[{label:offline?'Preview admin dashboard':'Admin dashboard',icon:Settings,action:openAdmin}]:[])].map(({label,icon:Icon,action})=><Pressable key={label} accessibilityRole="button" onPress={action} style={[ui.row,{minHeight:58,paddingHorizontal:13,gap:13}]}><Icon size={18} color={C.green}/><Label style={{flex:1}}>{label}</Label><ChevronRight size={16} color={C.muted}/></Pressable>)}</View>
 {editing&&<Modal visible transparent animationType="fade" onRequestClose={()=>{if(!busy)setEditing(false);}}>
  <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined} style={{flex:1,padding:20,justifyContent:'center',alignItems:'center',backgroundColor:'#10281F99'}}>
   <View accessibilityViewIsModal style={[ui.card,{width:'100%',maxWidth:420,gap:12}]}>
    <Heading style={{fontSize:22}}>Edit profile</Heading>
    <Field label="Full name" value={name} autoFocus maxLength={80} editable={!busy} onChangeText={value=>{setName(value);setNameError('');}} onSubmitEditing={save} returnKeyType="done" error={nameError}/>
    <Button title="Save profile" onPress={save} loading={busy} disabled={busy}/>
    <Button title="Cancel" secondary disabled={busy} onPress={()=>setEditing(false)}/>
   </View>
  </KeyboardAvoidingView>
 </Modal>}
 {mode&&<View style={[ui.card,{marginTop:16}]}>{mode==='password'&&<Field label="Current password" secureTextEntry value={current} onChangeText={setCurrent}/>}<Field label={mode==='email'?'New email':mode==='verifyEmail'?'Verification code (8 digits)':'New password (12+ characters)'} value={next} onChangeText={setNext} secureTextEntry={mode==='password'} autoCapitalize="none" keyboardType={mode==='email'?'email-address':mode==='verifyEmail'?'number-pad':'default'}/><Button title={mode==='email'?'Send verification email':mode==='verifyEmail'?'Verify new email':'Update password'} loading={busy} onPress={update}/><Pressable onPress={()=>setMode(null)} style={{padding:15,alignItems:'center'}}><Label muted>Cancel</Label></Pressable></View>}
 {user&&<View style={{marginTop:20}}><Button secondary title="Sign out" onPress={()=>setConfirmLogout(true)}/>{confirmLogout&&<View style={[ui.card,{marginTop:12,gap:12}]}><Label>Sign out of CartIQ on this device?</Label><Button title="Yes, sign out" onPress={()=>{logout();setConfirmLogout(false);}}/><Button secondary title="Stay signed in" onPress={()=>setConfirmLogout(false)}/></View>}</View>}
 <View style={{alignItems:'center',marginVertical:30,gap:4}}><Text style={{color:C.green,fontSize:22,fontWeight:'800',letterSpacing:-1}}>cartiq<Text style={{color:C.brandStar}}>✦</Text></Text><Label muted style={{fontSize:11}}>Shop smart. Save more.</Label><Label muted style={{fontSize:10,marginTop:8}}>Version 1.0.0 · Raydon Solutions</Label></View></View>;
}
export function Auth({back}:{back:()=>void}) {const {offline,demo,setUser,toast}=useStore();const [register,setRegister]=useState(false),[name,setName]=useState(''),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[phone,setPhone]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [firstLogin,setFirstLogin]=useState(false);
 const [replacement,setReplacement]=useState('');
 const [confirmation,setConfirmation]=useState('');
 function cancelSetup(){
  setFirstLogin(false);
  setPassword('');
  setReplacement('');
  setConfirmation('');
  setError('');
 }
 if(wifiGuest)return <View style={ui.card}><Back onPress={back} title="Back to browsing"/><Heading>Guest preview</Heading><Label>Browse CartIQ on this Wi-Fi connection. Signing in and checking out require the hosted HTTPS app.</Label></View>;
 async function submit(){
  setError('');
  if(register&&name.trim().length<2){setError('Please enter your full name.');return;}
  if(!/^\S+@\S+\.\S+$/.test(email.trim())){setError('Please enter a valid email address.');return;}
  if(password.length<(register?12:1)){setError('Use at least 12 characters for your password.');return;}
  if(register&&phone&&!/^\+?[\d\s-]{10,15}$/.test(phone)){setError('Please enter a valid phone number.');return;}
  if(offline){setError('Account creation is available after your secure backend is connected. You can explore products and saved finds now.');return;}
  if(firstLogin){
   if(replacement.length<12||!replacement.trim()||replacement===password){
    setError('Choose a different password with at least 12 characters.');return;
   }
   if(replacement!==confirmation){setError('The passwords do not match.');return;}
  }
  setBusy(true);
  try{
   const session=register?await api.register(name.trim(),email.trim(),password,phone||undefined):
    await api.login(email.trim(),password,firstLogin?replacement:undefined);
   await setToken(session.token);
   setUser(session.user);
   toast(`Welcome, ${session.user.name}.`);
   back();
  }catch(e){
   if(!register&&e instanceof ApiError&&e.status===428){
    setFirstLogin(true);
   }else{
    setError((e as Error).message);
   }
  }finally{setBusy(false);}
 }
 if(firstLogin)return <View style={{maxWidth:480,width:'100%',alignSelf:'center',gap:10}}>
  <Back onPress={cancelSetup} title="Back to sign in"/>
  <Heading>Set your superadmin password</Heading>
  <Label muted>Choose a new password for {email.trim()} on this server. The temporary password expires when you finish setup.</Label>
  <Field label="New password (at least 12 characters)" value={replacement} onChangeText={setReplacement} secureTextEntry autoComplete="new-password"/>
  <Field label="Confirm new password" value={confirmation} onChangeText={setConfirmation} secureTextEntry autoComplete="new-password"/>
  {!!error&&<View accessibilityRole="alert"><Label style={{color:C.red}}>{error}</Label></View>}
  <Button title="Save password and sign in" onPress={submit} loading={busy}/>
 </View>;
 return <View style={{maxWidth:480,width:'100%',alignSelf:'center'}}><Back onPress={back} title="Your CartIQ account"/><View style={{width:64,height:64,borderRadius:20,backgroundColor:C.green,alignItems:'center',justifyContent:'center',marginTop:20,marginBottom:25}}><Text style={{fontSize:32,fontWeight:'900',color:C.lime}}>c.</Text></View><Heading style={{fontSize:34,lineHeight:40}}>{register?'Good savings start here.':'Welcome back, smart shopper.'}</Heading><Label muted style={{marginTop:12,marginBottom:30}}>{register?'Make room for better finds and everyday savings.':'Your favourites and better prices are waiting for you.'}</Label>{register&&<Field label="Full name" value={name} onChangeText={setName} autoComplete="name"/>}<Field label="Email address" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email"/><Field label={register?'Password (at least 12 characters)':'Password'} value={password} onChangeText={setPassword} secureTextEntry autoComplete={register?'new-password':'current-password'}/>{register&&<Field label="Phone number (optional)" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel"/>}{error&&<View accessibilityRole="alert" style={{backgroundColor:C.orangeLight,padding:14,borderRadius:12,marginBottom:18}}><Label style={{color:C.red,fontSize:12}}>{error}</Label></View>}<Button title={register?'Create account':'Sign in'} onPress={submit} loading={busy}/>{!offline&&demo&&<View style={{marginTop:12}}><Button secondary title="Try a private sample workspace" loading={busy} onPress={()=>{setBusy(true);api.demo().then(async session=>{await setToken(session.token);setUser(session.user);toast('Your private sample workspace is ready.');back();}).catch(e=>setError(e.message)).finally(()=>setBusy(false));}}/></View>}<Pressable accessibilityRole="button" onPress={()=>{setRegister(!register);setError('');}} style={{padding:22,alignItems:'center'}}><Label muted>{register?'Already have an account?':'New to CartIQ?'} <Text style={{fontWeight:'700',color:C.green}}>{register?'Sign in':'Create an account'}</Text></Label></Pressable><Label muted style={{fontSize:11,textAlign:'center'}}>Your credentials are sent securely to CartIQ. Passwords are never stored on your device.</Label></View>;
}
