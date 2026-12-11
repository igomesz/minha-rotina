import React,{useEffect,useState} from 'react';
import {createPortal} from 'react-dom';
import {today} from './model';
import {NotificationBell} from './NotificationBell';
import {supabase} from './supabase';
import {getTimedTaskReminders,getUntimedLabelReminder} from './task-reminders.js';
import {Icon} from './Icon';

const STORAGE_KEY='minha-rotina-lembretes-ativados';
const DEFAULT_PREFERENCES={lead_time_minutes:15,important_labels_enabled:true,time_zone:'America/Sao_Paulo'};
const VAPID_PUBLIC_KEY=import.meta.env.VITE_VAPID_PUBLIC_KEY||'';

function readEnabled(){
 try{return localStorage.getItem(STORAGE_KEY)==='true';}
 catch{return false;}
}

function isPushSupported(){
 return typeof window!=='undefined'&&'Notification'in window&&'serviceWorker'in navigator&&'PushManager'in window;
}

function isIosDevice(){
 return /iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
}

function isInstalledPwa(){
 return navigator.standalone===true||window.matchMedia('(display-mode: standalone)').matches;
}

function decodeVapidKey(value){
 const base64=value.replace(/-/g,'+').replace(/_/g,'/');
 const padded=base64+'='.repeat((4-base64.length%4)%4);
 return Uint8Array.from(window.atob(padded),character=>character.charCodeAt(0));
}

async function saveSubscription(userId,subscription){
 const keys=subscription.toJSON().keys;
 if(!keys?.p256dh||!keys?.auth)throw Error('O navegador não forneceu as chaves da assinatura push.');
 const {error}=await supabase.from('push_subscriptions').upsert({
  user_id:userId,
  endpoint:subscription.endpoint,
  p256dh:keys.p256dh,
  auth:keys.auth,
  user_agent:navigator.userAgent,
  last_seen_at:new Date().toISOString()
 },{onConflict:'endpoint'});
 if(error)throw error;
}

async function showReminder(title,body,tag,dedupeKey){
 const registration=await navigator.serviceWorker?.getRegistration();
 const options={body,tag,icon:'/icon-192.png',badge:'/icon-192.png',data:{url:'/',dedupeKey}};
 if(registration?.showNotification)await registration.showNotification(title,options);
 else new Notification(title,options);
}

export function TaskNotifications({tasks,labels=[],day,visible,userId,permission:sharedPermission,onPermissionChange=()=>{}}){
 const [enabled,setEnabled]=useState(readEnabled);
 const [permission,setPermission]=useState(()=>('Notification'in window?Notification.permission:'unsupported'));
 const [message,setMessage]=useState('');
 const [target,setTarget]=useState(null);
 const [subscription,setSubscription]=useState(null);
 const [preferences,setPreferences]=useState(DEFAULT_PREFERENCES);
 const [loading,setLoading]=useState(false);
 const [preferencesLoaded,setPreferencesLoaded]=useState(false);
 const [subscriptionLoaded,setSubscriptionLoaded]=useState(!userId);
 const [settingsOpen,setSettingsOpen]=useState(false);
 const iosInstallRequired=isIosDevice()&&!isInstalledPwa();
 const pushSupported=isPushSupported();

 useEffect(()=>{setTarget(visible?document.getElementById('task-notifications'):null);},[visible]);
 useEffect(()=>{if(sharedPermission)setPermission(sharedPermission);},[sharedPermission]);

 useEffect(()=>{
  if(!userId||!supabase){
   setPreferences(DEFAULT_PREFERENCES);
   setPreferencesLoaded(true);
   setSubscription(null);
   setSubscriptionLoaded(true);
   return undefined;
  }
  let active=true;
  setPreferences(DEFAULT_PREFERENCES);
  setPreferencesLoaded(false);
  setSubscriptionLoaded(false);
  const syncPreferences=async()=>{
   try{
    const {data,error}=await supabase.from('notification_preferences')
     .select('lead_time_minutes,important_labels_enabled,time_zone')
     .eq('user_id',userId).maybeSingle();
    if(error)throw error;
    if(active&&data)setPreferences({...DEFAULT_PREFERENCES,...data});
   }catch{
    if(active)setMessage('Não foi possível carregar as preferências push. Confira se a configuração foi instalada no Supabase.');
   }finally{
    if(active)setPreferencesLoaded(true);
   }
  };
  const syncSubscription=async()=>{
   try{
    const registration=await navigator.serviceWorker?.ready;
    const current=await registration?.pushManager.getSubscription();
    if(active)setSubscription(current||null);
    if(current){
     await saveSubscription(userId,current);
    }
   }catch{
    if(active)setMessage('Não foi possível sincronizar esta assinatura push com o Supabase.');
   }finally{
    if(active)setSubscriptionLoaded(true);
   }
  };
  void (async()=>{await syncPreferences();await syncSubscription();})();
  const onVisible=()=>{if(document.visibilityState==='visible')void syncSubscription();};
  document.addEventListener('visibilitychange',onVisible);
  return()=>{active=false;document.removeEventListener('visibilitychange',onVisible);};
 },[userId]);

 useEffect(()=>{
  if(!enabled||permission!=='granted'||subscription||!subscriptionLoaded)return undefined;
  const check=async()=>{
   if(day!==today())return;
   const dailyLabelReminder=getUntimedLabelReminder(labels,preferences.important_labels_enabled,day);
   if(dailyLabelReminder){
    const key=`minha-rotina-etiqueta-diaria:v2:${userId||'local'}:${day}`;
    try{
     if(!localStorage.getItem(key)){
      await showReminder(dailyLabelReminder.title,dailyLabelReminder.body,dailyLabelReminder.tag,dailyLabelReminder.dedupeKey);
      localStorage.setItem(key,'true');
     }
    }catch{
     setMessage('Não foi possível mostrar o lembrete de hoje. Confira as permissões de notificação do navegador.');
    }
   }
   for(const reminder of getTimedTaskReminders(tasks,labels,day,Date.now(),preferences.lead_time_minutes,preferences.important_labels_enabled)){
    const key=`minha-rotina-lembrete:v2:${userId||'local'}:${day}:${reminder.key}`;
    try{
     if(localStorage.getItem(key))continue;
     await showReminder(reminder.title,reminder.body,reminder.tag,reminder.dedupeKey);
     localStorage.setItem(key,'true');
    }catch{
     setMessage('Não foi possível mostrar o lembrete. Confira as permissões de notificação do navegador.');
    }
   }
  };
  void check();
  const timer=window.setInterval(()=>{void check();},15000);
  return()=>window.clearInterval(timer);
 },[day,enabled,permission,preferences.important_labels_enabled,preferences.lead_time_minutes,subscription,subscriptionLoaded,tasks,labels,userId]);

 async function toggleLocalReminders(){
  if(enabled){
   try{localStorage.setItem(STORAGE_KEY,'false');setEnabled(false);setMessage('Lembretes neste dispositivo desativados.');}
   catch{setMessage('Não foi possível salvar essa preferência neste dispositivo.');}
   return;
  }
  if(permission==='unsupported'){setMessage('Este navegador não oferece notificações.');return;}
  try{
   const result=permission==='granted'?permission:await Notification.requestPermission();
   setPermission(result);
   onPermissionChange(result);
   if(result!=='granted'){setMessage(result==='denied'?'Permissão negada. Ative as notificações nas configurações do navegador.':'Permissão de notificação não concedida.');return;}
   localStorage.setItem(STORAGE_KEY,'true');
   setEnabled(true);
   setMessage('Lembretes neste dispositivo ativados. O app precisa estar aberto para conferir tarefas e etiquetas.');
  }catch{
   setMessage('Não foi possível ativar as notificações neste navegador.');
  }
 }

 async function togglePush(){
  if(!userId||!supabase){setMessage('Entre na sua conta para ativar notificações push.');return;}
  setLoading(true);
  try{
   if(subscription){
    const {error}=await supabase.from('push_subscriptions').delete().eq('user_id',userId).eq('endpoint',subscription.endpoint);
    if(error)throw error;
    await subscription.unsubscribe();
    setSubscription(null);
    setMessage('Notificações push desativadas neste dispositivo.');
    return;
   }
   if(iosInstallRequired){setMessage('Adicione o app à tela de início para receber notificações. No Safari, toque em Compartilhar e em “Adicionar à Tela de Início”.');return;}
   if(!pushSupported){setMessage('Notificações push não são compatíveis com este navegador ou dispositivo.');return;}
   if(!VAPID_PUBLIC_KEY){setMessage('A chave pública de notificações ainda não foi configurada no app.');return;}
   const result=permission==='granted'?permission:await Notification.requestPermission();
   setPermission(result);
   onPermissionChange(result);
   if(result!=='granted'){
    setMessage(result==='denied'?'Permissão negada. No iPhone, abra Ajustes > Notificações > Minha rotina e permita as notificações.':'Permissão de notificação não concedida.');
    return;
   }
   const registration=await navigator.serviceWorker.ready;
   const current=await registration.pushManager.getSubscription();
   if(current){
    await saveSubscription(userId,current);
    setSubscription(current);
    setMessage('Notificações push ativadas neste dispositivo.');
    return;
   }
   const created=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decodeVapidKey(VAPID_PUBLIC_KEY)});
   await saveSubscription(userId,created);
   setSubscription(created);
   setEnabled(false);
   try{localStorage.setItem(STORAGE_KEY,'false');}catch{}
   setMessage('Notificações push ativadas neste dispositivo.');
  }catch{
   setMessage('Não foi possível configurar o push. Confira a permissão, a chave pública e a configuração do Supabase.');
  }finally{setLoading(false);}
 }

 async function sendTest(){
  if(!supabase)return;
  setLoading(true);
  try{
   const {data,error}=await supabase.functions.invoke('push-notifications',{body:{action:'test'}});
   if(error)throw error;
   if(!data?.sent)throw Error('O servidor não confirmou o envio.');
   setMessage('Notificação de teste enviada. Ela pode levar alguns segundos para chegar.');
  }catch{
   setMessage('Não foi possível enviar o teste. Confira se a Edge Function e as chaves VAPID foram configuradas.');
  }finally{setLoading(false);}
 }

 async function savePreference(changes){
  if(!userId||!supabase)return;
  const previous=preferences,next={...preferences,...changes};
  setPreferences(next);
  try{
   const {error}=await supabase.from('notification_preferences').upsert({user_id:userId,...next,updated_at:new Date().toISOString()},{onConflict:'user_id'});
   if(error)throw error;
   setMessage('Preferência de notificação salva.');
  }catch{
   setPreferences(previous);
   setMessage('Não foi possível salvar a preferência. Confira se a configuração push foi instalada no Supabase.');
  }
 }

 const localEnabled=enabled&&permission==='granted';
 const pushEnabled=Boolean(subscription);
 const pushLabel=iosInstallRequired?'Adicione o app à tela de início para receber notificações':!pushSupported?'Notificações push não disponíveis neste navegador':pushEnabled?'Desativar notificações push':'Ativar notificações push';
 const guidance=iosInstallRequired?'No Safari: Compartilhar > Adicionar à Tela de Início. Abra o ícone instalado e ative as notificações.':permission==='denied'?'Permissão negada. No iPhone, abra Ajustes > Notificações > Minha rotina e permita as notificações.':'';

 return target&&visible?createPortal(<div className="notification-controls">
  {userId?<>
   <button type="button" className="quiet push-action" disabled={loading||!subscriptionLoaded||(iosInstallRequired&&!pushEnabled)||(!pushEnabled&&!pushSupported)} aria-pressed={pushEnabled} aria-label={pushLabel} onClick={togglePush}>
    <Icon name={pushEnabled?'bell':'bell-off'} size={15}/>
    <span>{pushEnabled?'Notificações ativadas':'Ativar notificações'}</span>
   </button>
   {pushEnabled&&<button type="button" className="quiet push-test" disabled={loading} onClick={sendTest}>Enviar teste</button>}
   <details className="notification-settings" open={settingsOpen} onToggle={event=>setSettingsOpen(event.currentTarget.open)}>
    <summary aria-label="Configurações de notificações">Ajustes</summary>
    <div className="notification-settings-panel">
     <label className="notification-lead"> Avisar antes
      <select value={preferences.lead_time_minutes} disabled={!preferencesLoaded} onChange={event=>void savePreference({lead_time_minutes:Number(event.target.value)})}>
       {[5,10,15,30].map(minutes=><option key={minutes} value={minutes}>{minutes} min</option>)}
      </select>
     </label>
     <label className="notification-checkbox"><input type="checkbox" checked={preferences.important_labels_enabled} disabled={!preferencesLoaded} onChange={event=>void savePreference({important_labels_enabled:event.target.checked})}/> Alertas de etiquetas importantes</label>
     <label className="notification-checkbox"><input type="checkbox" checked={localEnabled} onChange={()=>void toggleLocalReminders()}/> Avisos neste aparelho enquanto o app estiver aberto</label>
    </div>
   </details>
  </>:<>
   <NotificationBell enabled={localEnabled} disabled={permission==='unsupported'} label={permission==='unsupported'?'Notificações não disponíveis neste navegador':localEnabled?'Desativar lembretes do dia':'Ativar lembretes do dia'} title="Ativa lembretes neste aparelho, enquanto o app estiver aberto." onClick={toggleLocalReminders}/>
   <span className="notification-local-label">Lembretes neste aparelho</span>
  </>}
  {(message||guidance||permission==='unsupported')&&<span className="notification-status" role="status" aria-live="polite">{message||guidance||'Este navegador não oferece notificações.'}</span>}
 </div>,target):null;
}
