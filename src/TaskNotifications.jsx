import React,{useEffect,useState} from 'react';
import {createPortal} from 'react-dom';
import {today} from './model';
import {NotificationBell} from './NotificationBell';
import {getTimedTaskReminders,getUntimedLabelReminder} from './task-reminders.js';

const STORAGE_KEY='minha-rotina-lembretes-ativados';

function readEnabled(){
 try{return localStorage.getItem(STORAGE_KEY)==='true';}
 catch{return false;}
}

async function showReminder(title,body,tag){
 const registration=await navigator.serviceWorker?.getRegistration();
 const options={body,tag,icon:'/icon-192.png',badge:'/icon-192.png',data:{url:'/'}};
 if(registration?.showNotification)await registration.showNotification(title,options);
 else new Notification(title,options);
}

export function TaskNotifications({tasks,labels=[],day,visible,userId,permission:sharedPermission,onPermissionChange=()=>{}}){
 const [enabled,setEnabled]=useState(readEnabled);
 const [permission,setPermission]=useState(()=>('Notification'in window?Notification.permission:'unsupported'));
 const [message,setMessage]=useState(()=>('Notification'in window?'Ative lembretes com o nome das tarefas e etiquetas.':'Este navegador não oferece notificações.'));
 const [target,setTarget]=useState(null);

 useEffect(()=>{setTarget(visible?document.getElementById('task-notifications'):null);},[visible]);
 useEffect(()=>{if(sharedPermission)setPermission(sharedPermission);},[sharedPermission]);

 useEffect(()=>{
  if(!enabled||permission!=='granted')return undefined;
  const check=async()=>{
   if(day!==today())return;
   const dailyLabelReminder=getUntimedLabelReminder(labels);
   if(dailyLabelReminder){
    const key=`minha-rotina-etiqueta-diaria:v2:${userId||'local'}:${day}`;
    try{
     if(!localStorage.getItem(key)){
      await showReminder(dailyLabelReminder.title,dailyLabelReminder.body,key);
      localStorage.setItem(key,'true');
     }
    }catch{
     setMessage('Não foi possível mostrar o lembrete de hoje. Confira as permissões de notificação do navegador.');
    }
   }
   for(const reminder of getTimedTaskReminders(tasks,labels,day)){
    const key=`minha-rotina-lembrete:v2:${userId||'local'}:${day}:${reminder.key}`;
    try{
     if(localStorage.getItem(key))continue;
     await showReminder(reminder.title,reminder.body,key);
     localStorage.setItem(key,'true');
    }catch{
     setMessage('Não foi possível mostrar o lembrete. Confira as permissões de notificação do navegador.');
    }
   }
  };
  void check();
  const timer=window.setInterval(()=>{void check();},15000);
  return()=>window.clearInterval(timer);
 },[day,enabled,permission,tasks,labels,userId]);

 async function toggle(){
  if(enabled){
   try{localStorage.setItem(STORAGE_KEY,'false');setEnabled(false);setMessage('Lembretes desativados neste dispositivo.');}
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
   setMessage('Ativado: tarefas e etiquetas com horário avisam 15 min antes; etiquetas sem horário mostram o nome no lembrete de hoje. Mantenha o app aberto.');
  }catch{
   setMessage('Não foi possível ativar as notificações neste navegador.');
  }
 }

 const active=enabled&&permission==='granted';
 const label=permission==='unsupported'?'Notificações não disponíveis neste navegador':permission==='denied'?'Permissão de notificações bloqueada no navegador':active?'Desativar lembretes do dia':'Ativar lembretes do dia';
 return target&&visible?createPortal(<div className="notification-controls">
  <NotificationBell enabled={active} disabled={permission==='unsupported'} label={label} title={message} onClick={toggle}/>
  <span className="visually-hidden" role="status" aria-live="polite">{message}</span>
 </div>,target):null;
}
