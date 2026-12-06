import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {add,empty,today,week} from '../src/model.js';
import {pomodoroDay} from '../src/pomodoro-history.js';
import {createCloudStore} from '../src/cloud-store.js';

async function databaseWithUsers(){
 const db=new PGlite();
 await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key,email text unique); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to anon,authenticated; grant execute on function auth.uid() to anon,authenticated; insert into auth.users values('11111111-1111-4111-8111-111111111111','ana@example.com'),('22222222-2222-4222-8222-222222222222','bia@example.com'),('33333333-3333-4333-8333-333333333333','caio@example.com');`);
 await db.exec(await readFile(new URL('../supabase/setup.sql',import.meta.url),'utf8'));
 return db;
}

test('Postgres: contas isoladas, acesso anônimo negado e conflitos sem sobrescrever',async()=>{
 const db=await databaseWithUsers();
 try{
  await db.exec(`set role authenticated; set request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';`);
  const a={...empty(),tasks:[{id:'a',versions:[{from:'2026-11-23',name:'Estudar',days:[1],time:'08:30'}]}],order:{'2026-11-23':['a']},labels:{'2026-11-23':[{id:'tag-1',text:'Só da conta A'},{id:'tag-2',text:'Consulta',time:'09:45'}]}};
  const first=await db.query('select public.save_my_routine($1::jsonb,0) as saved',[JSON.stringify(a)]);
  assert.equal(first.rows[0].saved.revision,1);
  assert.deepEqual((await db.query('select payload from public.routine_state')).rows[0].payload.labels['2026-11-23'],a.labels['2026-11-23']);
  assert.equal((await db.query('select payload from public.routine_state')).rows[0].payload.tasks[0].versions[0].time,'08:30');
  assert.deepEqual((await db.query('select payload from public.routine_state')).rows[0].payload.order['2026-11-23'],['a']);
  assert.equal((await db.query("select public.record_my_pomodoro_focus('focus-a',1500,now()) as inserted")).rows[0].inserted,true);
  assert.equal((await db.query("select public.record_my_pomodoro_focus('focus-a',1500,now()) as inserted")).rows[0].inserted,false);
  assert.deepEqual((await db.query('select public.read_my_pomodoro_stats() as stats')).rows[0].stats,{
   today_seconds:1500,week_seconds:1500,month_seconds:1500,all_time_seconds:1500
  });
  const today=pomodoroDay(Date.now()),weekStart=week(today),monthStart=`${today.slice(0,7)}-01`;
  const extraSessions=[
   {id:'week-extra',day:today>weekStart?add(today,-1):today,seconds:600},
   {id:'month-extra',day:today>monthStart?add(today,-1):today,seconds:900},
   {id:'older-week',day:add(weekStart,-1),seconds:1200},
   {id:'older-month',day:add(monthStart,-1),seconds:1800}
  ];
  for(const session of extraSessions){
   const completedAt=session.day===today?new Date(Date.now()-60000).toISOString():`${session.day}T12:00:00-03:00`;
   await db.query('select public.record_my_pomodoro_focus($1,$2,$3::timestamptz)',[session.id,session.seconds,completedAt]);
  }
  const activity=[{day:today,seconds:1500},...extraSessions];
  const expectedStats={
   today_seconds:activity.filter(item=>item.day===today).reduce((sum,item)=>sum+item.seconds,0),
   week_seconds:activity.filter(item=>item.day>=weekStart&&item.day<add(weekStart,7)).reduce((sum,item)=>sum+item.seconds,0),
   month_seconds:activity.filter(item=>item.day.slice(0,7)===today.slice(0,7)).reduce((sum,item)=>sum+item.seconds,0),
   all_time_seconds:activity.reduce((sum,item)=>sum+item.seconds,0)
  };
  assert.deepEqual((await db.query('select public.read_my_pomodoro_stats() as stats')).rows[0].stats,expectedStats);
  await assert.rejects(()=>db.query('select * from public.pomodoro_focus_sessions'),e=>e.code==='42501');
  await assert.rejects(()=>db.query("select public.record_my_pomodoro_focus('invalid',59,now())"),e=>e.code==='22023');
  await assert.rejects(()=>db.query('select public.save_my_routine($1::jsonb,0)',[JSON.stringify(empty())]),e=>e.code==='40001');
  assert.deepEqual((await db.query('select payload from public.routine_state')).rows[0].payload,a);
  await db.exec(`set request.jwt.claim.sub='22222222-2222-4222-8222-222222222222';`);
  assert.equal((await db.query('select * from public.routine_state')).rows.length,0);
  assert.deepEqual((await db.query('select public.read_my_pomodoro_stats() as stats')).rows[0].stats,{
   today_seconds:0,week_seconds:0,month_seconds:0,all_time_seconds:0
  });
  assert.equal((await db.query("select public.record_my_pomodoro_focus('focus-b',600,now()) as inserted")).rows[0].inserted,true);
  assert.deepEqual((await db.query('select public.read_my_pomodoro_stats() as stats')).rows[0].stats,{
   today_seconds:600,week_seconds:600,month_seconds:600,all_time_seconds:600
  });
  await assert.rejects(()=>db.query('update public.routine_state set revision=999'),e=>e.code==='42501');
  await assert.rejects(()=>db.query('select public.save_my_routine($1::jsonb,0)',[JSON.stringify({version:1})]),e=>e.code==='22023');
  await db.query('select public.save_my_routine($1::jsonb,0)',[JSON.stringify(empty())]);
  assert.equal((await db.query('select * from public.routine_state')).rows.length,1);
  await db.exec(`reset role; set role anon; set request.jwt.claim.sub='';`);
  await assert.rejects(()=>db.query('select * from public.routine_state'),e=>e.code==='42501');
  await assert.rejects(()=>db.query('select public.save_my_routine($1::jsonb,0)',[JSON.stringify(empty())]),e=>e.code==='42501');
  await assert.rejects(()=>db.query('select public.read_my_pomodoro_stats()'),e=>e.code==='42501');
  await assert.rejects(()=>db.query("select public.record_my_pomodoro_focus('focus-anon',600,now())"),e=>e.code==='42501');
  await assert.rejects(()=>db.query('select public.get_my_friend_data()'),e=>e.code==='42501');
  await assert.rejects(()=>db.query("select public.send_friend_request('ana@example.com')"),e=>e.code==='42501');
  await db.exec('reset role');
  assert.equal((await db.query('select count(*)::integer as n from public.routine_state')).rows[0].n,2);
 }finally{await db.close();}
});

test('Postgres: amizades compartilham somente estatísticas e permitem pedidos por identificador',async()=>{
 const db=await databaseWithUsers(),alice='11111111-1111-4111-8111-111111111111',bia='22222222-2222-4222-8222-222222222222',caio='33333333-3333-4333-8333-333333333333',day=today(),month=`${today().slice(0,7)}-01`,daysInMonth=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),0)).getUTCDate();
 try{
  await db.query("insert into auth.users values('44444444-4444-4444-8444-444444444444','duda@example.com')");
  assert.equal((await db.query("select username from public.friend_profiles where user_id='44444444-4444-4444-8444-444444444444'")).rows[0].username,'rotina_4444444444444444');
  await db.exec(await readFile(new URL('../supabase/setup.sql',import.meta.url),'utf8'));
  await db.exec(`set role authenticated; set request.jwt.claim.sub='${alice}';`);
  const profile=(await db.query('select public.get_my_friend_data() as data')).rows[0].data;
  assert.match(profile.username,/^rotina_/);
  assert.match(profile.invite_code,/^[A-F0-9]{32}$/);
  assert.equal((await db.query("select public.set_my_friend_username('ana_rota') as username")).rows[0].username,'ana_rota');
  const routine={...empty(),tasks:[{id:'secret-task',versions:[{from:day,name:'TAREFA_SUPER_SECRETA',days:[0,1,2,3,4,5,6]}]}],done:{[`${day}:secret-task`]:true}};
  await db.query('select public.save_my_routine($1::jsonb,0)',[JSON.stringify(routine)]);
  assert.equal((await db.query("select public.record_my_pomodoro_focus('alice-focus',1500,now()) as inserted")).rows[0].inserted,true);
  await assert.rejects(()=>db.query('select * from public.friend_profiles'),error=>error.code==='42501');
  await db.exec(`set request.jwt.claim.sub='${bia}';`);
  await db.query("select public.set_my_friend_username('bia_rota')");
  assert.equal((await db.query("select public.send_friend_request('ana_rota') as status")).rows[0].status,'sent');
  let biaData=(await db.query('select public.get_my_friend_data() as data')).rows[0].data;
  assert.equal(biaData.outgoing.length,1);
  await db.exec(`set request.jwt.claim.sub='${alice}';`);
  let aliceData=(await db.query('select public.get_my_friend_data() as data')).rows[0].data;
  assert.equal(aliceData.incoming[0].username,'bia_rota');
  assert.equal((await db.query('select public.decline_friend_request($1::uuid) as declined',[bia])).rows[0].declined,true);
  await db.exec(`set request.jwt.claim.sub='${bia}';`);
  assert.equal((await db.query('select public.send_friend_request($1) as status',[profile.invite_code])).rows[0].status,'sent');
  await db.exec(`set request.jwt.claim.sub='${alice}';`);
  assert.equal((await db.query('select public.accept_friend_request($1::uuid) as accepted',[bia])).rows[0].accepted,true);
  await db.exec(`set request.jwt.claim.sub='${bia}';`);
  biaData=(await db.query('select public.get_my_friend_data() as data')).rows[0].data;
  assert.deepEqual(biaData.friends.map(friend=>friend.username),['ana_rota']);
  assert.equal(JSON.stringify(biaData).includes('@example.com'),false);
  const stats=(await db.query('select public.read_friend_stats($1::uuid,$2::date) as stats',[alice,month])).rows[0].stats;
  assert.equal(stats.day_completion,100);
  assert.equal(stats.week_completion,100);
  assert.equal(stats.month_completion,100);
  assert.equal(stats.current_streak,1);
  assert.equal(stats.best_streak,1);
  assert.equal(stats.study_seconds.today,1500);
  assert.equal(stats.study_seconds.all_time,1500);
  assert.equal(stats.monthly_overview.length,daysInMonth);
  assert.equal(stats.monthly_overview.find(item=>item.date===day).completion,100);
  assert.equal(JSON.stringify(stats).includes('TAREFA_SUPER_SECRETA'),false);
  assert.equal((await db.query('select payload from public.routine_state')).rows.length,0);
  await assert.rejects(()=>db.query('select * from public.friend_links'),error=>error.code==='42501');
  await db.exec(`set request.jwt.claim.sub='${caio}';`);
  await assert.rejects(()=>db.query('select public.read_friend_stats($1::uuid,$2::date)',[alice,month]),error=>error.code==='42501');
  assert.equal((await db.query("select public.send_friend_request('bia@example.com') as status")).rows[0].status,'sent');
  await db.exec(`set request.jwt.claim.sub='${bia}';`);
  let incoming=(await db.query('select public.get_my_friend_data() as data')).rows[0].data.incoming;
  assert.equal(incoming[0].username,'rotina_3333333333334333');
  assert.equal((await db.query('select public.accept_friend_request($1::uuid) as accepted',[caio])).rows[0].accepted,true);
  assert.equal((await db.query('select public.remove_friend($1::uuid) as removed',[alice])).rows[0].removed,true);
  await assert.rejects(()=>db.query('select public.read_friend_stats($1::uuid,$2::date)',[alice,month]),error=>error.code==='42501');
 }finally{await db.close();}
});

test('cliente envia revisão esperada, propaga conflito e rejeita backup inválido',async()=>{
 let calls=0;
 const client={rpc:async(name,args)=>{calls++;assert.equal(name,'save_my_routine');assert.equal(args.p_expected_revision,4);return {error:{code:'40001'}};}};
 const store=createCloudStore(client,'user-a');
 await assert.rejects(()=>store.write(empty(),4),e=>e.code==='40001');
 await assert.rejects(()=>store.write({version:999},4));
 assert.equal(calls,1);
});
