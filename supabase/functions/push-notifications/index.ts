import {createClient,type SupabaseClient} from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';
import {getDueRoutineReminders} from './reminders.js';

type Json=string|number|boolean|null|{[key:string]:Json|undefined}|Json[];
type PushSubscriptionRecord={user_id:string;endpoint:string;p256dh:string;auth:string};
type PushReminder={key:string;title:string;body:string;tag:string};
type PreferenceRecord={user_id:string;lead_time_minutes:number;important_labels_enabled:boolean;time_zone:string};
type RoutineRecord={user_id:string;payload:unknown};
type Table<Row,Insert,Update>={Row:Row;Insert:Insert;Update:Update;Relationships:[]};
type Database={
 public:{
  Tables:{
   push_subscriptions:Table<
    PushSubscriptionRecord&{user_agent:string;created_at:string;last_seen_at:string},
    PushSubscriptionRecord&{user_agent?:string;created_at?:string;last_seen_at?:string},
    Partial<PushSubscriptionRecord>&{user_agent?:string;created_at?:string;last_seen_at?:string}
   >;
   notification_preferences:Table<
    PreferenceRecord&{updated_at:string},
    PreferenceRecord&{updated_at?:string},
    Partial<PreferenceRecord>&{updated_at?:string}
   >;
   notification_log:Table<
    {user_id:string;dedupe_key:string;sent_at:string},
    {user_id:string;dedupe_key:string;sent_at?:string},
    Partial<{user_id:string;dedupe_key:string;sent_at:string}>
   >;
   routine_state:Table<{user_id:string;payload:Json},never,never>;
  };
  Views:Record<string,never>;
  Functions:Record<string,never>;
  Enums:Record<string,never>;
  CompositeTypes:Record<string,never>;
 }
};
type AdminClient=SupabaseClient<Database,'public'>;

const corsHeaders={
 'Access-Control-Allow-Origin':'*',
 'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info, x-cron-secret',
 'Access-Control-Allow-Methods':'POST, OPTIONS'
};

function response(body:unknown,status=200){
 return new Response(JSON.stringify(body),{status,headers:{...corsHeaders,'Content-Type':'application/json'}});
}

function pushPayload(reminder:PushReminder){
 return JSON.stringify({title:reminder.title,body:reminder.body,tag:reminder.tag,dedupeKey:reminder.key,url:'/'});
}

function isExpired(error:unknown){
 return typeof error==='object'&&error!==null&&'statusCode'in error
  &&(error.statusCode===404||error.statusCode===410);
}

function isActionRequest(value:unknown):value is {action:string}{
 return typeof value==='object'&&value!==null&&'action'in value&&typeof value.action==='string';
}

async function removeSubscription(admin:AdminClient,userId:string,endpoint:string){
 const {error}=await admin.from('push_subscriptions').delete().eq('user_id',userId).eq('endpoint',endpoint);
 if(error)throw error;
}

async function sendToSubscription(subscription:PushSubscriptionRecord,reminder:PushReminder){
 await webpush.sendNotification({
  endpoint:subscription.endpoint,
  keys:{p256dh:subscription.p256dh,auth:subscription.auth}
 },pushPayload(reminder),{TTL:3600});
}

async function sendTest(admin:AdminClient,userId:string){
 const {data:subscriptions,error}=await admin.from('push_subscriptions')
  .select('user_id,endpoint,p256dh,auth').eq('user_id',userId);
 if(error)throw error;
 const subscriptionRows:PushSubscriptionRecord[]=subscriptions||[];
 if(!subscriptionRows.length)return response({sent:false,error:'Nenhuma assinatura push foi encontrada.'},409);
 const reminder={key:`test:${userId}`,title:'Teste de notificação',body:'As notificações do Minha rotina estão funcionando.',tag:'minha-rotina-push-teste'};
 let sent=0;
 for(const subscription of subscriptionRows){
  try{
   await sendToSubscription(subscription,reminder);
   sent++;
  }catch(error){
   if(isExpired(error))await removeSubscription(admin,userId,subscription.endpoint);
   else console.error('Push test delivery failed:',error);
  }
 }
 if(!sent)return response({sent:false,error:'O serviço push não aceitou nenhuma assinatura.'},502);
 return response({sent:true,delivered:sent});
}

async function reserveNotification(admin:AdminClient,userId:string,dedupeKey:string){
 const {error}=await admin.from('notification_log').insert({user_id:userId,dedupe_key:dedupeKey});
 if(error?.code==='23505')return false;
 if(error)throw error;
 return true;
}

async function dispatchReminder(admin:AdminClient,userId:string,subscriptions:PushSubscriptionRecord[],reminder:PushReminder){
 if(!await reserveNotification(admin,userId,reminder.key))return false;
 let sent=0;
 for(const subscription of subscriptions){
  try{
   await sendToSubscription(subscription,reminder);
   sent++;
  }catch(error){
   if(isExpired(error))await removeSubscription(admin,userId,subscription.endpoint);
   else console.error('Push delivery failed:',{userId,dedupeKey:reminder.key,error});
  }
 }
 if(sent===0){
  const {error}=await admin.from('notification_log').delete().eq('user_id',userId).eq('dedupe_key',reminder.key);
  if(error)throw error;
  return false;
 }
 return true;
}

async function dispatchDueReminders(admin:AdminClient){
 const cutoff=new Date(Date.now()-7*24*60*60*1000).toISOString();
 const {error:cleanupError}=await admin.from('notification_log').delete().lt('sent_at',cutoff);
 if(cleanupError)throw cleanupError;

 const {data:subscriptionData,error:subscriptionError}=await admin.from('push_subscriptions')
  .select('user_id,endpoint,p256dh,auth');
 if(subscriptionError)throw subscriptionError;
 const subscriptions:PushSubscriptionRecord[]=subscriptionData||[];
 if(!subscriptions.length)return response({sent:0,users:0});

 const subscriptionsByUser=new Map<string,PushSubscriptionRecord[]>();
 for(const subscription of subscriptions){
  const items=subscriptionsByUser.get(subscription.user_id)||[];
  items.push(subscription);
  subscriptionsByUser.set(subscription.user_id,items);
 }
 const userIds=[...subscriptionsByUser.keys()];
 const [{data:routineData,error:routineError},{data:preferenceData,error:preferenceError}]=await Promise.all([
  admin.from('routine_state').select('user_id,payload').in('user_id',userIds),
  admin.from('notification_preferences').select('user_id,lead_time_minutes,important_labels_enabled,time_zone').in('user_id',userIds)
 ]);
 if(routineError)throw routineError;
 if(preferenceError)throw preferenceError;

 const routines:RoutineRecord[]=routineData||[];
 const preferenceRows:PreferenceRecord[]=preferenceData||[];
 const preferencesByUser=new Map<string,PreferenceRecord>(preferenceRows.map(row=>[row.user_id,row]));
 let sent=0;
 for(const routine of routines){
  const userSubscriptions=subscriptionsByUser.get(routine.user_id)||[];
  const preferences=preferencesByUser.get(routine.user_id)||{};
  let reminders;
  try{reminders=getDueRoutineReminders(routine.payload,Date.now(),preferences);}
  catch(error){console.error('Could not calculate routine reminders:',{userId:routine.user_id,error});continue;}
  for(const reminder of reminders){
   if(await dispatchReminder(admin,routine.user_id,userSubscriptions,reminder))sent++;
  }
 }
 return response({sent,users:userIds.length});
}

Deno.serve(async(request)=>{
 if(request.method==='OPTIONS')return new Response('ok',{headers:corsHeaders});
 if(request.method!=='POST')return response({error:'Método não permitido.'},405);

 const supabaseUrl=Deno.env.get('SUPABASE_URL');
 const anonKey=Deno.env.get('SUPABASE_ANON_KEY');
 const serviceRoleKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 const vapidPublicKey=Deno.env.get('VAPID_PUBLIC_KEY');
 const vapidPrivateKey=Deno.env.get('VAPID_PRIVATE_KEY');
 const cronSecret=Deno.env.get('CRON_SECRET');
 const vapidSubject=Deno.env.get('VAPID_SUBJECT');
 if(!supabaseUrl||!anonKey||!serviceRoleKey||!vapidPublicKey||!vapidPrivateKey||!vapidSubject||!cronSecret){
  console.error('Push function is missing required Supabase, VAPID, or cron secrets.');
  return response({error:'A função push ainda não está configurada.'},500);
 }

 const admin=createClient<Database>(supabaseUrl,serviceRoleKey,{auth:{persistSession:false,autoRefreshToken:false}});
 const body:unknown=await request.json().catch(()=>null);
 if(!isActionRequest(body))return response({error:'Solicitação inválida.'},400);

 if(request.headers.get('x-cron-secret')===cronSecret){
  if(body.action!=='dispatch')return response({error:'Ação de agendamento inválida.'},400);
 }else{
  if(body.action!=='test')return response({error:'Não autorizado.'},401);
  const authorization=request.headers.get('authorization')||'';
  const token=authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  if(!token)return response({error:'Não autorizado.'},401);
  const authClient=createClient<Database>(supabaseUrl,anonKey,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await authClient.auth.getUser(token);
  if(error||!data.user)return response({error:'Sessão inválida.'},401);

  webpush.setVapidDetails(vapidSubject,vapidPublicKey,vapidPrivateKey);
  try{return await sendTest(admin,data.user.id);}
  catch(error){console.error('Push test failed:',error);return response({error:'Não foi possível enviar a notificação de teste.'},500);}
 }

 webpush.setVapidDetails(vapidSubject,vapidPublicKey,vapidPrivateKey);
 try{return await dispatchDueReminders(admin);}
 catch(error){console.error('Scheduled push dispatch failed:',error);return response({error:'Não foi possível processar as notificações agendadas.'},500);}
});
