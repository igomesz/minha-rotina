import {week} from './model.js';
import {pomodoroDay} from './pomodoro-history.js';

const LOCAL_KEY_PREFIX='minha-rotina-pomodoro-study:v1:';
const statFields=[
 ['today_seconds','todaySeconds'],
 ['week_seconds','weekSeconds'],
 ['month_seconds','monthSeconds'],
 ['all_time_seconds','allTimeSeconds']
];

export function emptyPomodoroStudyStats(){
 return {todaySeconds:0,weekSeconds:0,monthSeconds:0,allTimeSeconds:0};
}

function localKey(userId,day){
 return `${LOCAL_KEY_PREFIX}${userId||'local'}:${day}`;
}

function validDay(day){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day))return false;
 const timestamp=Date.parse(`${day}T00:00:00Z`);
 return Number.isFinite(timestamp)&&new Date(timestamp).toISOString().slice(0,10)===day;
}

function readDay(storage,userId,day){
 const raw=storage.getItem(localKey(userId,day));
 if(!raw)return [];
 const sessions=JSON.parse(raw);
 if(!Array.isArray(sessions))throw Error('Histórico local de estudo inválido.');
 const ids=new Set();
 for(const session of sessions){
  if(!session||typeof session.sessionId!=='string'||!session.sessionId||session.sessionId.length>100||ids.has(session.sessionId)||!Number.isInteger(session.durationSeconds)||session.durationSeconds<60||session.durationSeconds>10800)throw Error('Histórico local de estudo inválido.');
  ids.add(session.sessionId);
 }
 return sessions;
}

function validateFocus(session,completedAt){
 if(!session||typeof session.id!=='string'||!session.id||session.id.length>100||session.mode!=='focus'||!Number.isInteger(session.durationSeconds)||session.durationSeconds<60||session.durationSeconds>10800||!Number.isFinite(completedAt)||completedAt<0)throw Error('Etapa de foco concluída inválida.');
}

export function recordLocalPomodoroFocus(storage,userId,session,completedAt){
 validateFocus(session,completedAt);
 const day=pomodoroDay(completedAt),sessions=readDay(storage,userId,day);
 if(sessions.some(item=>item.sessionId===session.id))return false;
 storage.setItem(localKey(userId,day),JSON.stringify([...sessions,{sessionId:session.id,durationSeconds:session.durationSeconds}]));
 return true;
}

export function readLocalPomodoroStudyStats(storage,userId,timestamp=Date.now()){
 const currentDay=pomodoroDay(timestamp),weekStart=week(currentDay),monthStart=`${currentDay.slice(0,7)}-01`,prefix=`${LOCAL_KEY_PREFIX}${userId||'local'}:`;
 const stats=emptyPomodoroStudyStats();
 for(let index=0;index<storage.length;index++){
  const key=storage.key(index);
  if(!key||!key.startsWith(prefix))continue;
  const day=key.slice(prefix.length);
  if(!validDay(day))throw Error('Histórico local de estudo inválido.');
  const seconds=readDay(storage,userId,day).reduce((total,session)=>total+session.durationSeconds,0);
  stats.allTimeSeconds+=seconds;
  if(day===currentDay)stats.todaySeconds+=seconds;
  if(day>=weekStart&&day<=currentDay)stats.weekSeconds+=seconds;
  if(day>=monthStart&&day<=currentDay)stats.monthSeconds+=seconds;
 }
 return stats;
}

function parseCloudStats(data){
 if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Totais de estudo inválidos no servidor.');
 const stats=emptyPomodoroStudyStats();
 for(const [source,destination] of statFields){
  const seconds=data[source];
  if(!Number.isSafeInteger(seconds)||seconds<0)throw Error('Totais de estudo inválidos no servidor.');
  stats[destination]=seconds;
 }
 return stats;
}

export function createPomodoroStudyStore(client){
 return {
  async read(){
   const {data,error}=await client.rpc('read_my_pomodoro_stats');
   if(error)throw error;
   return parseCloudStats(data);
  },
  async record(session,completedAt){
   validateFocus(session,completedAt);
   const {data,error}=await client.rpc('record_my_pomodoro_focus',{
    p_session_id:session.id,
    p_duration_seconds:session.durationSeconds,
    p_completed_at:new Date(completedAt).toISOString()
   });
   if(error)throw error;
   if(typeof data!=='boolean')throw Error('Não foi possível confirmar o registro do foco.');
   return data;
  }
 };
}
