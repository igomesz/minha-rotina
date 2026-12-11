import React,{useEffect,useMemo,useRef,useState}from'react';
import{createRoot}from'react-dom/client';
import{Analytics}from'@vercel/analytics/react';
import{KEY,today,date,iso,add,days,week,month,scheduled,score,average,completionStreaks,reviseTask,overrideTaskForDay,empty,validate,labelsForDay,dailyQuote,formatTaskTime,defaultPomodoro,labelUrgencyColor}from'./model';
import{LabelManager}from'./LabelManager';
import './style.css';
import {TaskTimeRangeFields} from './TaskTimeRangeFields';
import {TaskNotifications} from './TaskNotifications';
import {ActivityPanel} from './ActivityPanel';
import {AccountGate,AccountBar} from './Account';
import {FriendsPanel} from './Friends.jsx';
import {useRoutineStore} from './useRoutineStore';
import {TodayChecklist} from './TodayChecklist';
import {PomodoroPanel,PomodoroStudySummary,playPomodoroSound,unlockPomodoroAudio} from './Pomodoro';
import {pomodoroDay,readPomodoroHistory,recordPomodoroCompletion} from './pomodoro-history';
import {createPomodoroStudyStore,emptyPomodoroStudyStats,readLocalPomodoroStudyStats,recordLocalPomodoroFocus} from './pomodoro-study';
import {supabase} from './supabase';
import{Icon}from'./Icon';
import {TodayDateTime} from './TodayDateTime';
import {TaskIconPicker} from './TaskIconPicker';
const weekdays=['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
const fmt=(s,opts={day:'numeric',month:'long'})=>{const label=date(s).toLocaleDateString('pt-BR',opts);return opts.month==='long'&&opts.year==='numeric'?label.charAt(0).toLocaleUpperCase('pt-BR')+label.slice(1):label;};
const pct=n=>n===null?'—':`${Math.round(n)}%`;
const color=n=>n===null?'var(--muted)':'var(--success)';
const POMODORO_NOTIFICATIONS_KEY='minha-rotina-pomodoro-notifications-enabled';
function readPomodoroNotificationsEnabled(){
 try{
  const saved=localStorage.getItem(POMODORO_NOTIFICATIONS_KEY);
  return saved===null?typeof Notification!=='undefined'&&Notification.permission==='granted':saved==='true';
 }catch{return typeof Notification!=='undefined'&&Notification.permission==='granted';}
}
function App({user}){
 const {state,error,setError,ready,busy,locked,save,refresh,syncStatus}=useRoutineStore(user);
 const [endTime,setEndTime]=useState('');
 const [taskIcon,setTaskIcon]=useState('');
 const [tab,setTab]=useState('Hoje'),[now,setNow]=useState(today()),[selected,setSelected]=useState(today()),[anchor,setAnchor]=useState(today()),[editing,setEditing]=useState(null),[editingForToday,setEditingForToday]=useState(false),[editingFromTasks,setEditingFromTasks]=useState(false),[name,setName]=useState(''),[description,setDescription]=useState(''),[time,setTime]=useState(''),[chosen,setChosen]=useState([1,2,3,4,5]),[notice,setNotice]=useState(''),[light,setLight]=useState(false),[showArchived,setShowArchived]=useState(false),[weekExpanded,setWeekExpanded]=useState(true),[labelOpen,setLabelOpen]=useState(false),[labelDate,setLabelDate]=useState(today());
 const [pomodoroNow,setPomodoroNow]=useState(Date.now());
 const [pomodoroCompletions,setPomodoroCompletions]=useState([]);
 const [pomodoroStudyStats,setPomodoroStudyStats]=useState(emptyPomodoroStudyStats);
 const [pomodoroStudyLoading,setPomodoroStudyLoading]=useState(true);
 const [pomodoroStudyError,setPomodoroStudyError]=useState('');
 const [pomodoroNotificationsEnabled,setPomodoroNotificationsEnabled]=useState(readPomodoroNotificationsEnabled);
 const [notificationPermission,setNotificationPermission]=useState(()=>typeof Notification==='undefined'?'unsupported':Notification.permission);
 const [showLaunch,setShowLaunch]=useState(false),[transitionTab,setTransitionTab]=useState('');
 const [quoteOffset,setQuoteOffset]=useState(0);
 const alertedPomodoro=useRef(null),transitionTimer=useRef(null);
 useEffect(()=>{
  const openToday=event=>{
   if(event.data?.type!=='OPEN_TODAY')return;
   setTab('Hoje');
   setSelected(today());
   setAnchor(today());
  };
  navigator.serviceWorker?.addEventListener('message',openToday);
  return()=>navigator.serviceWorker?.removeEventListener('message',openToday);
 },[]);
 const pomodoro=state.pomodoro||defaultPomodoro();
 const pomodoroSession=pomodoro.session;
 const pomodoroStatus=!pomodoroSession||pomodoroSession.status==='stopped'?'idle':pomodoroSession.status==='running'&&pomodoroSession.endsAt<=pomodoroNow?'finished':pomodoroSession.status;
 const pomodoroDisplayMode=pomodoroStatus==='finished'?pomodoroSession?.mode||pomodoro.mode:pomodoro.mode;
 const pomodoroFocusScreen=tab==='Pomodoro'&&pomodoroDisplayMode==='focus';
 const pomodoroRemaining=pomodoroStatus==='running'?Math.max(0,Math.ceil((pomodoroSession.endsAt-pomodoroNow)/1000)):pomodoroStatus==='paused'?pomodoroSession.remainingSeconds:pomodoroStatus==='finished'?0:pomodoro.durations[pomodoro.mode]*60;
 const pomodoroTasks=state.tasks.filter(task=>!task.archivedFrom||task.archivedFrom>now).map(task=>({id:task.id,name:task.versions.filter(version=>version.from<=now).at(-1)?.name||task.versions.at(-1).name}));
 const pomodoroTaskName=pomodoroTasks.find(task=>task.id===(pomodoroSession?.taskId||pomodoro.taskId))?.name||'';
 async function persistPomodoroFocus(session,completedAt){
  const store=user?createPomodoroStudyStore(supabase):null;
  try{
   if(store)await store.record(session,completedAt);
   else recordLocalPomodoroFocus(localStorage,user?.id,session,completedAt);
  }catch{
   setPomodoroStudyError('O foco foi concluído, mas não foi possível salvar o tempo de estudo. Tente novamente ao atualizar o app.');
   return;
  }
  try{
   const stats=store?await store.read():readLocalPomodoroStudyStats(localStorage,user?.id);
   setPomodoroStudyStats(stats);
   setPomodoroStudyError('');
  }catch{
   setPomodoroStudyError('O foco foi salvo, mas não foi possível atualizar os totais. Atualize os dados e tente novamente.');
  }
 }
 useEffect(()=>{const t=setInterval(()=>setNow(today()),30000);return()=>clearInterval(t);},[]);
 useEffect(()=>setQuoteOffset(0),[now]);
 useEffect(()=>{try{setPomodoroCompletions(readPomodoroHistory(localStorage,user?.id,now));}catch{setError('A contagem local do Pomodoro n\u00e3o p\u00f4de ser lida.');}},[now,user?.id]);
 useEffect(()=>{
  let active=true;
  const store=user?createPomodoroStudyStore(supabase):null;
  const refreshStats=async()=>{
   try{
    const stats=store?await store.read():readLocalPomodoroStudyStats(localStorage,user?.id);
    if(active){setPomodoroStudyStats(stats);setPomodoroStudyError('');}
   }catch{
    if(active)setPomodoroStudyError('Não foi possível carregar o tempo de estudo. Atualize os dados e tente novamente.');
   }finally{
    if(active)setPomodoroStudyLoading(false);
   }
  };
  void refreshStats();
  const onFocus=async()=>{
   if(document.hidden)return;
   await refreshStats();
   if(pomodoroStatus==='finished'&&pomodoroSession?.mode==='focus')await persistPomodoroFocus(pomodoroSession,pomodoroSession.endsAt||Date.now());
  };
  const interval=store?window.setInterval(()=>{if(!document.hidden)void refreshStats();},30000):null;
  window.addEventListener('focus',onFocus);
  window.addEventListener('online',onFocus);
  document.addEventListener('visibilitychange',onFocus);
  return()=>{
   active=false;
   if(interval!==null)window.clearInterval(interval);
   window.removeEventListener('focus',onFocus);
   window.removeEventListener('online',onFocus);
   document.removeEventListener('visibilitychange',onFocus);
  };
 },[user?.id,now,pomodoroStatus,pomodoroSession?.id,pomodoroSession?.mode,pomodoroSession?.endsAt]);
 useEffect(()=>{if(!window.matchMedia('(max-width:760px)').matches)return;try{if(sessionStorage.getItem('minha-rotina-launch-seen')==='true')return;sessionStorage.setItem('minha-rotina-launch-seen','true');setShowLaunch(true);}catch{setShowLaunch(true);}},[]);
 useEffect(()=>{if(!showLaunch)return undefined;const hide=()=>setShowLaunch(false),timer=window.setTimeout(hide,650),options={once:true};window.addEventListener('pointerdown',hide,options);window.addEventListener('keydown',hide,options);return()=>{window.clearTimeout(timer);window.removeEventListener('pointerdown',hide);window.removeEventListener('keydown',hide);};},[showLaunch]);
 useEffect(()=>()=>{if(transitionTimer.current)window.clearTimeout(transitionTimer.current);},[]);
 useEffect(()=>{if(pomodoroStatus!=='running')return undefined;setPomodoroNow(Date.now());const timer=window.setInterval(()=>setPomodoroNow(Date.now()),1000);return()=>window.clearInterval(timer);},[pomodoroStatus,pomodoroSession?.id,pomodoroSession?.status,pomodoroSession?.endsAt]);
 useEffect(()=>{
  if(pomodoroStatus!=='finished'||!pomodoroSession||alertedPomodoro.current===pomodoroSession.id)return;
  alertedPomodoro.current=pomodoroSession.id;
  playPomodoroSound(pomodoroSession.mode);
  const completedAt=pomodoroSession.endsAt||pomodoroNow,completedDay=pomodoroDay(completedAt);
  try{
   const history=recordPomodoroCompletion(localStorage,user?.id,completedDay,pomodoroSession);
   if(completedDay===now)setPomodoroCompletions(history);
  }catch{
   setError('Não foi possível registrar a etapa concluída neste dispositivo.');
  }
  if(pomodoroSession.mode==='focus')void persistPomodoroFocus(pomodoroSession,completedAt);
  if(typeof navigator.vibrate==='function'){
   try{navigator.vibrate([180,80,180]);}
   catch{setNotice('A etapa terminou, mas a vibração não está disponível.');}
  }
  if(notificationPermission==='granted'&&pomodoroNotificationsEnabled){
   void(async()=>{
    try{
     const registration=await navigator.serviceWorker?.getRegistration(),title='Etapa do Pomodoro concluída',body=pomodoroSession.mode==='focus'?'Foco concluído. Hora de escolher sua pausa.':'Pausa concluída. Hora de retomar o foco.',options={body,tag:`minha-rotina-pomodoro:${pomodoroSession.id}`,icon:'/icon-192.png',badge:'/icon-192.png',data:{url:'/'}};
     if(registration?.showNotification)await registration.showNotification(title,options);
     else new Notification(title,options);
    }catch{
     setNotice('A etapa terminou, mas o aviso visual não pôde ser mostrado.');
    }
   })();
  }
 },[pomodoroStatus,pomodoroSession?.id,now,user?.id,notificationPermission,pomodoroNotificationsEnabled,pomodoroNow]);
 async function savePomodoro(next){return save({...state,pomodoro:next});}
 async function togglePomodoroNotifications(){if(pomodoroNotificationsEnabled){try{localStorage.setItem(POMODORO_NOTIFICATIONS_KEY,'false');setPomodoroNotificationsEnabled(false);setNotice('Notificações do Pomodoro desativadas neste dispositivo.');}catch{setError('Não foi possível salvar essa preferência neste dispositivo.');}return;}if(typeof Notification==='undefined'){setNotificationPermission('unsupported');setNotice('Este navegador não oferece notificações.');return;}try{const result=notificationPermission==='granted'?notificationPermission:await Notification.requestPermission();setNotificationPermission(result);if(result!=='granted'){setNotice(result==='denied'?'Permissão negada. Ative as notificações nas configurações do navegador.':'Permissão de notificação não concedida.');return;}localStorage.setItem(POMODORO_NOTIFICATIONS_KEY,'true');setPomodoroNotificationsEnabled(true);setNotice('Notificações do Pomodoro ativadas neste dispositivo.');}catch{setError('Não foi possível ativar as notificações neste navegador.');}}
 async function selectPomodoroMode(mode){if(locked||!['focus','shortBreak','longBreak'].includes(mode))return;await savePomodoro({...pomodoro,mode,session:null});}
 async function associatePomodoroTask(taskId){if(locked||pomodoroSession||!pomodoroTasks.some(task=>task.id===taskId)&&taskId!=='')return;await savePomodoro({...pomodoro,taskId});}
 async function savePomodoroDurations(durations){if(locked||Object.values(durations).some(value=>!Number.isInteger(value)||value<1||value>180)){setError('Escolha durações entre 1 e 180 minutos.');return;}if(await savePomodoro({...pomodoro,durations}))setNotice('Durações do Pomodoro salvas.');}
 async function startPomodoro(){if(locked)return;void unlockPomodoroAudio();const durationSeconds=pomodoro.durations[pomodoro.mode]*60,session={id:Array.from(crypto.getRandomValues(new Uint8Array(16)),byte=>byte.toString(16).padStart(2,'0')).join(''),mode:pomodoro.mode,status:'running',taskId:pomodoro.taskId||'',durationSeconds,remainingSeconds:null,endsAt:Date.now()+durationSeconds*1000};setPomodoroNow(Date.now());await savePomodoro({...pomodoro,session});}
 async function pausePomodoro(){if(locked||pomodoroSession?.status!=='running')return;const remainingSeconds=Math.ceil((pomodoroSession.endsAt-Date.now())/1000);if(remainingSeconds<=0){setPomodoroNow(Date.now());return;}await savePomodoro({...pomodoro,session:{...pomodoroSession,status:'paused',remainingSeconds,endsAt:null}});}
 async function resumePomodoro(){if(locked||pomodoroSession?.status!=='paused')return;void unlockPomodoroAudio();await savePomodoro({...pomodoro,session:{...pomodoroSession,status:'running',remainingSeconds:null,endsAt:Date.now()+pomodoroSession.remainingSeconds*1000}});}
 async function stopPomodoro(){if(locked||!pomodoroSession||!['running','paused'].includes(pomodoroSession.status))return;await savePomodoro({...pomodoro,session:{...pomodoroSession,status:'stopped',remainingSeconds:pomodoroSession.durationSeconds,endsAt:null}});}
 const pomodoroPanelProps={config:pomodoro,session:pomodoroSession,status:pomodoroStatus,remainingSeconds:pomodoroRemaining,completedSessions:pomodoroCompletions,notificationPermission,pomodoroNotificationsEnabled,tasks:pomodoroTasks,taskName:pomodoroTaskName,locked,onModeChange:selectPomodoroMode,onTaskChange:associatePomodoroTask,onDurationsSave:savePomodoroDurations,onToggleNotifications:togglePomodoroNotifications,onOpen:()=>navigate('Pomodoro'),onStart:startPomodoro,onPause:pausePomodoro,onResume:resumePomodoro,onStop:stopPomodoro,onClear:()=>savePomodoro({...pomodoro,session:null})};
 function editLabel(d){setLabelDate(d);setLabelOpen(true);}
 async function addLabel(label){const labels={...state.labels,[labelDate]:[...labelsForDay(state,labelDate),label]};if(await save({...state,labels})){setNotice('Etiqueta adicionada para '+fmt(labelDate)+'.');return true;}return false;}
 async function updateLabel(id,changes){const dayLabels=labelsForDay(state,labelDate).map(label=>label.id===id?{...label,...changes}:label);if(await save({...state,labels:{...state.labels,[labelDate]:dayLabels}})){setNotice('Etiqueta atualizada.');return true;}return false;}
 async function removeLabel(id){const dayLabels=labelsForDay(state,labelDate).filter(label=>label.id!==id),labels={...state.labels};if(dayLabels.length)labels[labelDate]=dayLabels;else delete labels[labelDate];if(await save({...state,labels})){setNotice('Etiqueta removida.');return true;}return false;}
 function labelBanner(d){const labels=labelsForDay(state,d);return labels.length?<section className="date-highlight" data-color={labelUrgencyColor(labels[0].color)} aria-label="Datas importantes"><Icon name="calendar-days" className="label-symbol"/><div className="date-label-items"><small>{d===now?'IMPORTANTES HOJE':'DATAS IMPORTANTES'}</small>{labels.map(label=><span className="date-label-item" data-color={labelUrgencyColor(label.color)} key={label.id}>{label.time&&<time dateTime={label.time}>{label.time}</time>}<strong>{label.text}</strong></span>)}</div><button className="quiet" disabled={locked} onClick={()=>editLabel(d)}>Gerenciar etiquetas</button></section>:null;}
 function toggle(day,id){save({...state,done:{...state.done,[`${day}:${id}`]:!state.done[`${day}:${id}`]}});}
 function reorder(day,ids){if(locked)return;const current=scheduled(state,day).map(task=>task.id);if(ids.length!==current.length||ids.every((id,index)=>id===current[index]))return;save({...state,order:{...(state.order||{}),[day]:ids}});}
 function navigate(t){if(t!==tab&&['Hoje','Semana','M\u00eas','Amigos','Vis\u00e3o geral','Tarefas','Pomodoro'].includes(t)){setTransitionTab(t);if(transitionTimer.current)window.clearTimeout(transitionTimer.current);transitionTimer.current=window.setTimeout(()=>setTransitionTab(''),420);}setTab(t);setAnchor(now);setNotice('');}
 function startTabSwipe(){}
 function finishTabSwipe(){}
 function openDay(d){setSelected(d);setTab('Dia');}
 function edit(task,fromToday=false){const t=task?state.tasks.find(x=>x.id===task.id):null,dayOverride=t?state.dayOverrides?.[now]?.[t.id]:null,version=t?(dayOverride&&!dayOverride.deleted?dayOverride:t.versions.filter(v=>v.from<=now).at(-1)||t.versions.find(v=>v.from>now)):null;setEditing(t?.id||'new');setEditingForToday(Boolean(t&&fromToday));setEditingFromTasks(tab==='Tarefas'&&!fromToday);setName(version?.name||'');setDescription(version?.description||'');setTime(version?.time||'');setEndTime(version?.endTime||'');setChosen(version?.days||[1,2,3,4,5]);setTaskIcon(dayOverride?.icon??t?.icon??'');}
 async function submit(e){e.preventDefault();if(!name.trim()||!chosen.length)return;if(time&&endTime&&endTime<=time){setError('O horário final deve ser depois do horário inicial.');return;}const nameValue=name.trim(),descriptionValue=description.trim(),taskBefore=editing==='new'?null:state.tasks.find(t=>t.id===editing),versionBefore=taskBefore?(taskBefore.versions.filter(v=>v.from<=now).at(-1)||taskBefore.versions.find(v=>v.from>now)):null,scheduleChanged=Boolean(versionBefore&&!editingForToday&&(chosen.length!==versionBefore.days.length||chosen.some(day=>!versionBefore.days.includes(day)))),fields={name:nameValue,description:descriptionValue,days:editingForToday&&versionBefore?versionBefore.days:chosen,time,endTime};let next;
  if(editingFromTasks&&taskBefore){next=overrideTaskForDay(state,taskBefore.id,{...fields,icon:taskIcon},now);}
  else if(editing==='new'){const id=Array.from(crypto.getRandomValues(new Uint8Array(16)),byte=>byte.toString(16).padStart(2,'0')).join(''),task={id,versions:[{from:now,...fields}],...(taskIcon?{icon:taskIcon}:{})};if(editingFromTasks)task.onlyOn=[now];next={...state,tasks:[...state.tasks,task]};}
  else {const tasks=state.tasks.map(task=>{if(task.id!==editing)return task;const revised=reviseTask(task,fields,now);return {...revised,...(taskIcon?{icon:taskIcon}:{icon:undefined})};});next={...state,tasks};}
  const saving=save(next);setEditing(null);setEditingFromTasks(false);setNotice(editing==='new'?'Tarefa criada para hoje.':editingFromTasks?'Alteração aplicada hoje. Os outros dias e o histórico foram preservados.':scheduleChanged?'Alteração salva. Os dias agendados alterados entram em vigor amanhã; o histórico anterior foi preservado.':'Alteração salva imediatamente. O histórico anterior foi preservado.');void saving;}

 async function excludeTask(task,todayOnly=false){const t=state.tasks.find(x=>x.id===task.id);if(!t)return;const prompt=todayOnly?'Remover “'+(task.name||t.versions.at(-1).name)+'” de hoje? Os outros dias e o histórico serão preservados.':'Excluir “'+(task.name||t.versions.at(-1).name)+'” da sua rotina a partir de hoje? Os dias anteriores serão preservados.';if(!confirm(prompt))return;if(todayOnly){void save(overrideTaskForDay(state,t.id,null,now));setNotice('Tarefa removida de hoje. Os outros dias e o histórico foram preservados.');return;}if(!await save({...state,tasks:state.tasks.map(x=>x.id===t.id?{...x,archivedFrom:now}:x)}))return;setNotice('Tarefa excluída a partir de hoje. Os dias anteriores foram preservados.');}
 function taskVisibleInManager(task){return (showArchived||!task.archivedFrom)&&(showArchived||!state.dayOverrides?.[now]?.[task.id]?.deleted);}
 function taskDetails(task){return state.dayOverrides?.[now]?.[task.id]&&!state.dayOverrides[now][task.id].deleted?state.dayOverrides[now][task.id]:task.versions.at(-1);}
 async function importPrevious(){try{const raw=localStorage.getItem(KEY);if(!raw){setNotice('Não há rotina local neste navegador. Use Importar backup para carregar um arquivo.');return;}const previous=validate(JSON.parse(raw));if(confirm('Trazer a rotina antiga deste navegador para esta conta? Isso substitui a rotina atual da conta. O original local continuará guardado.')){if(await save(previous,true))setNotice('Rotina anterior importada para sua conta.');}}catch{setError('Não foi possível importar a rotina local. Use um arquivo de backup válido.');}}
 function backup(){const url=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=`minha-rotina-${now}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 async function shareApp(){const url=window.location.href;if(navigator.share){try{await navigator.share({title:'Minha rotina',text:'Conhe\u00e7a o Minha rotina.',url});return;}catch(error){if(error?.name==='AbortError')return;}}try{if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(url);else{const input=document.createElement('textarea');input.value=url;input.setAttribute('readonly','');input.style.position='fixed';input.style.opacity='0';document.body.appendChild(input);input.select();const copied=document.execCommand('copy');input.remove();if(!copied)throw Error('copy failed');}setNotice('Link copiado para compartilhar.');}catch{setError('N\u00e3o foi poss\u00edvel compartilhar nem copiar o link neste navegador.');}}
 async function restore(e){const file=e.target.files[0];e.target.value='';if(!file)return;try{if(file.size>5e6)throw Error('O arquivo é muito grande.');const next=validate(JSON.parse(await file.text()));if(confirm(user?'Importar substituirá a rotina desta conta na nuvem e nos seus dispositivos. Já exportou o backup atual?':'Importar substituirá os dados deste navegador. Já exportou o backup atual?')){if(await save(next,true))setNotice('Backup importado.');}}catch(err){setError(err.message);}}
 const day=tab==='Hoje'?now:selected,list=scheduled(state,day),daily=score(state,day),completedCount=list.filter(task=>task.done).length,progressStreak=useMemo(()=>completionStreaks(state,now),[state,now]),bounds=month(anchor),monthDays=days(...bounds),startWeek=week(anchor),weekDays=days(startWeek,add(startWeek,6)),year=date(anchor).getFullYear(),periodAverage=tab==='Semana'||tab==='Mês'?average(state,tab==='Semana'?weekDays:monthDays,now):null;
 const monthScores=Array.from({length:12},(_,m)=>{const s=iso(new Date(year,m,1,12));return {s,value:average(state,days(...month(s)),now)};});const validMonths=monthScores.filter(m=>m.value!==null);const best=validMonths.length?validMonths.reduce((a,b)=>a.value>=b.value?a:b):null;
 function dayButton(d){const value=d>now?null:score(state,d),labels=labelsForDay(state,d),labelCount=labels.length?`${labels.length} ${labels.length===1?'etiqueta':'etiquetas'}`:'',labelSummary=labels.map(label=>`${label.time?`${label.time} `:''}${label.text}`).join(', '),completionLabel=d>now?'Data futura':value===null?'Sem tarefas programadas':`${pct(value)} concluído`;return <button className={`day ${d===now?'current':''}`} aria-label={`${fmt(d)}${d===now?'. Hoje':''}. ${completionLabel}${labels.length?`. ${labelCount}: ${labelSummary}`:''}`} key={d} onClick={()=>openDay(d)} style={{'--score':color(value),'--completion':`${value??0}%`}}><span className="calendar-day-number">{date(d).getDate()}</span>{d===now&&<span className="calendar-today-marker">Hoje</span>}<strong>{d>now?'\u00b7':pct(value)}</strong>{labels.length>0&&<span className="calendar-labels" aria-hidden="true">{labels.map(label=><span className="calendar-label" data-color={labelUrgencyColor(label.color)} key={label.id}><span className="calendar-label-text">{label.text}</span>{label.time&&<time dateTime={label.time}>{label.time}</time>}</span>)}</span>}</button>;}
 function calendarCell(d){const labels=labelsForDay(state,d),count=labels.length;return <div className="calendar-cell" key={d}>{dayButton(d)}<button type="button" className="label-shortcut" disabled={locked} aria-label={`${count?'Gerenciar etiquetas':'Adicionar etiqueta'} em ${fmt(d,{weekday:'long',day:'numeric',month:'long'})}${count?`; ${count} já cadastrada${count===1?'':'s'}`:''}`} onClick={()=>editLabel(d)}><Icon name="plus"/><span className="label-shortcut-text">Etiqueta</span></button></div>;}
 function weekCard(d){const tasks=scheduled(state,d),future=d>now,value=future?null:score(state,d),labels=labelsForDay(state,d);return <article className={`weekly-day ${d===now?'is-today':''}`} key={d}><button className="weekly-heading" onClick={()=>openDay(d)} aria-label={`Abrir ${fmt(d,{weekday:'long',day:'numeric',month:'long'})}`}><span><strong>{fmt(d,{weekday:'long'})}</strong><small>{fmt(d,{day:'2-digit',month:'2-digit'})}{d===now?' \u00b7 Hoje':''}</small></span><span className="weekly-score" style={{color:color(value)}}>{future?'Previsto':pct(value)}</span></button>{labels.length>0&&<div className="weekly-date-label" data-color={labelUrgencyColor(labels[0].color)}><Icon name="calendar-days"/><div className="date-label-items">{labels.map(label=><span className="date-label-item" data-color={labelUrgencyColor(label.color)} key={label.id}>{label.time&&<time dateTime={label.time}>{label.time}</time>}<span>{label.text}</span></span>)}</div></div>}<div className="weekly-tasks">{tasks.length?tasks.map(t=><div className={`weekly-task ${t.done?'completed':''}`} key={t.id}><span className="weekly-check" aria-label={t.done?'Conclu\u00edda':future?'Programada':'Pendente'}>{t.done?<Icon name="check"/>:future?'·':'○'}</span><div><strong>{t.name}</strong>{(t.time||t.endTime)&&<time className="weekly-time" dateTime={t.time||undefined}>{formatTaskTime(t.time,t.endTime)}</time>}{t.description&&<p>{t.description}</p>}<small>{t.done?'Conclu\u00edda':future?'Programada':'Pendente'}</small></div></div>):<p className="weekly-empty">Nenhuma tarefa programada.</p>}</div></article>;}
 return <div className={`${light?'app light':'app'}${pomodoroFocusScreen?' pomodoro-focus-screen':''}`}><aside><a className="brand" href="#" onClick={e=>{e.preventDefault();navigate('Hoje');}}><span className="brand-icon"><Icon name="calendar-check"/></span> minha rotina<span className="brand-dot">.</span></a><div className="side-label">SEU ESPAÇO PESSOAL</div><nav>{['Hoje','Semana','M\u00eas','Amigos','Vis\u00e3o geral','Tarefas','Pomodoro'].map((t,i)=><button key={t} className={tab===t?'active':''} onClick={()=>navigate(t)}><Icon name={['calendar-check','calendar-days','calendar','users','chart','list-checks','timer'][i]}/>{t}</button>)}</nav><div className="side-foot"><span className="local-dot"/> {user?'Conta conectada':'Salvo neste navegador'}<small>Seu ritmo. Um dia de cada vez.</small></div></aside><main key={tab} onTouchStart={startTabSwipe} onTouchEnd={finishTabSwipe}><header>{tab==='Hoje'?<TodayDateTime day={now}/>:<span>{fmt(now,{weekday:'long',day:'numeric',month:'long'})}</span>}<div className="header-actions"><button className="quiet" onClick={shareApp}>Compartilhar</button><button type="button" className="quiet theme-toggle" onClick={()=>setLight(!light)} aria-label={light?'Ativar modo escuro':'Ativar modo claro'} title={light?'Ativar modo escuro':'Ativar modo claro'} aria-pressed={light}><Icon name={light?'moon':'sun'}/></button></div></header><AccountBar user={user} busy={busy} status={syncStatus} onRefresh={refresh}/>{!ready&&<div className="loading-routine" role="status">Carregando sua rotina da nuvem… Se não carregar, confira sua conexão.<br/><button className="quiet" onClick={refresh}>Tentar novamente</button></div>}{error&&<div role="alert" className="alert">{error}</div>}{notice&&<div role="status" className="notice">{notice}</div>}
 <div className={`heading ${tab==='Hoje'?'home-heading':''}`}>{tab==='Hoje'?<div className="daily-quote-card"><p className="eyebrow">FRASE DO DIA</p><h1 aria-live="polite" aria-atomic="true">{dailyQuote(now,quoteOffset)}</h1><div className="daily-quote-actions"><button type="button" className="quiet" aria-label="Frase anterior" title="Frase anterior" onClick={()=>setQuoteOffset(current=>current-1)}><span aria-hidden="true">‹</span></button><button type="button" className="quiet" aria-label="Próxima frase" title="Próxima frase" onClick={()=>setQuoteOffset(current=>current+1)}><span aria-hidden="true">›</span></button></div></div>:<div><h1>{{Semana:'Sua semana em perspectiva.',Mês:'Consistência que aparece.',Amigos:'Sua jornada em comunidade.','Visão geral':'Um ano de pequenos passos.',Pomodoro:'Foco em ciclos, no seu ritmo.',Tarefas:'Sua rotina, do seu jeito.',Dia:fmt(day)}[tab]}</h1></div>}{tab==='Hoje'&&<PomodoroPanel {...pomodoroPanelProps} compact/>}</div>
 {tab==='Pomodoro'&&<div className="pomodoro-page"><PomodoroPanel {...pomodoroPanelProps}/><PomodoroStudySummary stats={pomodoroStudyStats} loading={pomodoroStudyLoading} error={pomodoroStudyError}/></div>}
 {tab==='Amigos'&&<FriendsPanel user={user}/>}

 {(tab==='Hoje'||tab==='Dia')&&<>{labelBanner(day)}<div className="today-grid"><section className="card progress-card"><div className="card-label">{day===now?'PROGRESSO DE HOJE':'PROGRESSO DO DIA'}</div><div className="ring" style={{'--value':`${daily||0}%`,'--score':color(daily)}}><div><strong>{pct(daily)}</strong><span>{daily===null?'sem tarefas':'concluído'}</span></div></div><div className="progress-details"><p><b>{completedCount}</b> de <b>{list.length}</b> tarefas concluídas</p>{day===now&&<p className="progress-streak"><Icon name="flame"/><strong>{progressStreak.current}</strong> {progressStreak.current===1?'dia':'dias'} de sequência</p>}</div></section><TodayChecklist tasks={list} nextTasks={scheduled(state,add(now,1))} day={day} now={now} locked={locked} editable={tab==='Hoje'} onToggle={toggle} onEdit={t=>edit(t,true)} onDelete={excludeTask} onReorder={ids=>reorder(day,ids)} onManage={()=>navigate('Tarefas')}/></div>{tab==='Hoje'&&ready&&<ActivityPanel state={state} now={now} save={save} locked={locked} onOpenDay={openDay}/>}<section className="card week-preview"><div className="section-title"><h2>Esta semana</h2><div className="row-actions"><button className="quiet week-toggle" aria-label={weekExpanded?'Recolher resumo da semana':'Expandir resumo da semana'} aria-expanded={weekExpanded} aria-controls="weekly-agenda-preview" onClick={()=>setWeekExpanded(!weekExpanded)}><Icon name={weekExpanded?'chevron-up':'chevron-down'}/></button><button className="quiet" onClick={()=>navigate('Semana')}>Ver semana</button></div></div><div className="weekly-agenda" id="weekly-agenda-preview" hidden={!weekExpanded}>{days(week(day),add(week(day),6)).map(weekCard)}</div></section></>}
 {['Semana','Mês','Visão geral'].includes(tab)&&<><div className="period"><button aria-label="Período anterior" onClick={()=>setAnchor(tab==='Semana'?add(anchor,-7):iso(new Date(year-(tab==='Visão geral'?1:0),date(anchor).getMonth()-(tab==='Mês'?1:0),1,12)))}>‹</button><h2 className={tab==='M\u00eas'?'month-selected':''}>{tab==='Semana'?`${fmt(startWeek)} \u2014 ${fmt(add(startWeek,6))}`:tab==='M\u00eas'?fmt(anchor,{month:'long',year:'numeric'}):year}</h2><button aria-label="Próximo período" onClick={()=>setAnchor(tab==='Semana'?add(anchor,7):iso(new Date(year+(tab==='Visão geral'?1:0),date(anchor).getMonth()+(tab==='Mês'?1:0),1,12)))}>›</button><button className="quiet" onClick={()=>setAnchor(now)}>Atual</button></div>{tab!=='Visão geral'&&<div className="stat-strip"><span>Média {tab==='Semana'?'da semana':'do mês'}</span><strong className={periodAverage===null?'no-data':periodAverage===100?'achievement':''}>{pct(periodAverage)}</strong><small>Dias sem tarefas e datas futuras ficam fora da média.</small></div>}{tab==='Semana'&&<section className="card"><div className="weekly-agenda">{weekDays.map(weekCard)}</div></section>} {tab==='Mês'&&<section className="card"><div className="section-title label-toolbar"><div><h2>Datas importantes</h2><p className="hint">Use cores para localizar suas etiquetas; adicione várias por dia e defina um horário opcional.</p></div><button className="primary" disabled={locked} onClick={()=>editLabel(now>=bounds[0]&&now<=bounds[1]?now:bounds[0])}><Icon name="plus"/> Etiqueta</button></div><div className="calendar">{[1,2,3,4,5,6,0].map(d=><span className="weekday" key={d}>{weekdays[d]}</span>)}{Array.from({length:(date(bounds[0]).getDay()+6)%7},(_,i)=><span key={'blank'+i}/>)}{monthDays.map(calendarCell)}</div><div className="legend">Menor conclusão <span className="gradient"/> Maior conclusão <span>— Sem tarefas</span></div><div className="month-weeks">{Array.from(new Set(monthDays.map(week))).map((w,i)=><div key={w}><span>Semana {i+1}</span><strong className={average(state,monthDays.filter(d=>week(d)===w),now)===100?'achievement':''}>{pct(average(state,monthDays.filter(d=>week(d)===w),now))}</strong></div>)}</div></section>}{tab==='Visão geral'&&<><div className="stat-strip"><span>Melhor mês {best?'até agora':''}</span><strong className={best?'achievement':'no-data'}>{best?fmt(best.s,{month:'long'}):'—'}</strong><small>{best?`${pct(best.value)} de média`:'Seu progresso aparecerá aqui.'}</small></div><div className="months">{monthScores.map(({s,value})=><button className="card month-tile" key={s} onClick={()=>{setAnchor(s);setTab('Mês');}}><span>{fmt(s,{month:'long'})}</span><strong className={value===null?'no-data':''} style={{color:value===100?'var(--gold)':color(value)}}>{pct(value)}</strong><div className="bar"><span style={{width:`${value||0}%`,background:color(value)}}/></div><small>{s>now?'Ainda vem por aí':value===null?'Sem dias com tarefas':'Ver calendário'}</small></button>)}</div></>}</>}
 {tab==='Tarefas'&&<><div className="section-title"><h2>Minhas tarefas</h2><button className="primary" disabled={locked} onClick={()=>edit(null)}><Icon name="plus"/> Nova tarefa</button></div><p className="hint">Alterações e exclusões feitas aqui valem somente para hoje. O histórico e a programação dos outros dias são preservados.</p><div className="task-filters"><button className="quiet" aria-pressed={showArchived} onClick={()=>setShowArchived(!showArchived)}>{showArchived?'Ocultar excluídas':'Mostrar excluídas'} ({state.tasks.filter(t=>t.archivedFrom).length})</button></div><section className="card task-management">{!state.tasks.filter(taskVisibleInManager).length&&<div className="empty"><h3>O primeiro passo é seu</h3><p>Crie uma tarefa, como Inglês, Academia ou Estudar Java.</p></div>}{state.tasks.filter(taskVisibleInManager).map(t=>{const details=taskDetails(t);return <div className="manage-row" key={t.id}><div className="manage-info"><div className="manage-title"><strong>{details.name}</strong>{(details.time||details.endTime)&&<time className="manage-time" dateTime={details.time||undefined}>{formatTaskTime(details.time,details.endTime)}</time>}</div>{details.description&&<p className="manage-description">{details.description}</p>}<small>{details.days.map(d=>weekdays[d]).join(' · ')}{t.onlyOn?.length===1?' · Somente hoje':''}{t.archivedFrom?` · ${t.archivedFrom>now?'Exclusão futura':'Excluída'}`:''}</small></div>{!t.archivedFrom&&<div className="row-actions"><button className="quiet" disabled={locked} onClick={()=>edit(t)}>Editar</button><button className="quiet danger" disabled={locked} onClick={()=>excludeTask(t,true)}>Remover de hoje</button></div>}</div>;})}</section><section className="card backup"><h2>Seus dados, com você</h2><p>{user?'Suas tarefas e etiquetas ficam na sua conta e sincronizam entre os dispositivos. Para levar sua rotina antiga para a nuvem, importe o arquivo de backup exportado da versão local. A importação substitui a rotina desta conta.':'Os dados ficam somente neste navegador. Computador e celular têm históricos separados. Exporte um backup antes de limpar o navegador ou trocar de aparelho.'}</p><div className="row-actions"><button className="quiet" onClick={backup}>Exportar backup</button>{user&&<button className="quiet" disabled={locked} onClick={importPrevious}>Importar rotina antiga deste navegador</button>}<label className="button quiet">Importar backup<input className="file" disabled={busy||!ready} type="file" accept=".json,application/json" onChange={restore}/></label></div></section></>}
 <footer>Minha rotina · {user?'Sua conta na nuvem':'Dados locais'} · Horário de São Paulo</footer></main>{transitionTab&&<div className="tab-transition" aria-hidden="true"><span>{transitionTab}</span></div>}{showLaunch&&<div className="launch-transition" aria-hidden="true">ROTINA</div>}
 <TaskNotifications tasks={scheduled(state,now)} labels={labelsForDay(state,now)} day={now} visible={tab==='Hoje'} userId={user?.id} permission={notificationPermission} onPermissionChange={setNotificationPermission}/>
 {labelOpen&&<LabelManager key={labelDate} date={labelDate} onDateChange={setLabelDate} dayLabel={fmt(labelDate,{day:'numeric',month:'long',year:'numeric'})} labels={labelsForDay(state,labelDate)} locked={locked} onAdd={addLabel} onUpdate={updateLabel} onRemove={removeLabel} onClose={()=>setLabelOpen(false)}/>}
 {editing&&<div className="overlay"><section className="modal" role="dialog" aria-modal="true" aria-labelledby="form-title"><form onSubmit={submit}><h2 id="form-title">{editing==='new'?'Nova tarefa':'Editar tarefa'}</h2><label className="field">Nome da tarefa<input autoFocus maxLength={100} required value={name} onChange={e=>setName(e.target.value)} placeholder="Ex.: Estudar inglês"/></label><TaskIconPicker name={name} value={taskIcon} onChange={setTaskIcon}/><TaskTimeRangeFields start={time} end={endTime} onChange={(start,end)=>{setTime(start);setEndTime(end);}}/><label className="field">Descrição <span className="optional">(opcional)</span><textarea maxLength={1000} rows={4} value={description} onChange={e=>setDescription(e.target.value)} placeholder="Ex.: Estudar 20 minutos, revisar vocabulário e ouvir um áudio."/><span className="field-count">{description.length}/1000</span></label>{!editingForToday&&<fieldset><legend>Dias da semana</legend><div className="day-options">{[1,2,3,4,5,6,0].map(d=><button type="button" key={d} aria-pressed={chosen.includes(d)} className={chosen.includes(d)?'chosen':''} onClick={()=>setChosen(chosen.includes(d)?chosen.filter(x=>x!==d):[...chosen,d])}>{weekdays[d]}</button>)}</div></fieldset>}<p className="hint">{editingFromTasks?'Esta alteração vale somente para hoje. A programação dos outros dias e o histórico não serão alterados.':editing==='new'?'Começa hoje. Escolha ao menos um dia.':editingForToday?'Esta edição vale para hoje; o histórico anterior foi preservado.':'Nome e detalhes valem a partir de hoje; os dias agendados alterados entram em vigor amanhã. Histórico anterior preservado.'}</p><div className="row-actions"><button type="button" className="quiet" onClick={()=>{setEditing(null);setEditingFromTasks(false);}}>Cancelar</button><button className="primary" disabled={!chosen.length||!name.trim()||locked}>Salvar tarefa</button></div></form></section></div>}</div>;
}
createRoot(document.getElementById('root')).render(<><AccountGate>{user=><App key={user?.id||'local'} user={user}/>}</AccountGate><Analytics /></>);
if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(error=>console.error('Não foi possível registrar o service worker:',error)));


import './motion.css';

import './checklist.css';

import './labels.css';

import './redesign.css';
