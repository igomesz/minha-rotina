import test from 'node:test';
import assert from 'node:assert/strict';
import {createPomodoroStudyStore,emptyPomodoroStudyStats,readLocalPomodoroStudyStats,recordLocalPomodoroFocus} from '../src/pomodoro-study.js';

function storage(){
 const values=new Map();
 return {
  get length(){return values.size;},
  getItem:key=>values.get(key)||null,
  key:index=>Array.from(values.keys())[index]||null,
  setItem:(key,value)=>values.set(key,value)
 };
}

function at(day){
 return Date.parse(`${day}T12:00:00-03:00`);
}

function focus(id,durationSeconds=1500){
 return {id,mode:'focus',durationSeconds};
}

test('salva focos uma vez por usuário e calcula períodos no horário de São Paulo',()=>{
 const local=storage(),now=at('2026-12-05');
 assert.equal(recordLocalPomodoroFocus(local,'user-a',focus('today'),at('2026-12-05')),true);
 assert.equal(recordLocalPomodoroFocus(local,'user-a',focus('today'),at('2026-12-05')),false);
 recordLocalPomodoroFocus(local,'user-a',focus('yesterday',1800),at('2026-12-04'));
 recordLocalPomodoroFocus(local,'user-a',focus('month',900),at('2026-12-01'));
 recordLocalPomodoroFocus(local,'user-a',focus('week',600),at('2026-11-30'));
 recordLocalPomodoroFocus(local,'user-a',focus('old',1200),at('2026-11-29'));
 assert.deepEqual(readLocalPomodoroStudyStats(local,'user-a',now),{
  todaySeconds:1500,weekSeconds:4800,monthSeconds:4200,allTimeSeconds:6000
 });
 assert.deepEqual(readLocalPomodoroStudyStats(local,'user-b',now),emptyPomodoroStudyStats());
 assert.throws(()=>recordLocalPomodoroFocus(local,'user-a',{...focus('break'),mode:'shortBreak'},now));
});

test('cliente cloud registra foco e valida os totais agregados',async()=>{
 const calls=[];
 const client={rpc:async(name,args)=>{
  calls.push({name,args});
  return name==='record_my_pomodoro_focus'?{data:true,error:null}:{data:{today_seconds:1500,week_seconds:3600,month_seconds:5400,all_time_seconds:9000},error:null};
 }};
 const store=createPomodoroStudyStore(client),completedAt=at('2026-12-05');
 assert.equal(await store.record(focus('cloud-focus'),completedAt),true);
 assert.deepEqual(calls[0],{
  name:'record_my_pomodoro_focus',
  args:{p_session_id:'cloud-focus',p_duration_seconds:1500,p_completed_at:new Date(completedAt).toISOString()}
 });
 assert.deepEqual(await store.read(),{todaySeconds:1500,weekSeconds:3600,monthSeconds:5400,allTimeSeconds:9000});
 assert.equal(calls[1].name,'read_my_pomodoro_stats');
});

test('propaga falhas de persistência cloud e rejeita durações inválidas',async()=>{
 const store=createPomodoroStudyStore({rpc:async()=>({data:null,error:{code:'42501'}})});
 await assert.rejects(()=>store.record(focus('bad'),Date.now()),error=>error.code==='42501');
 await assert.rejects(()=>store.record(focus('short',30),Date.now()));
});
