import test from 'node:test';
import assert from 'node:assert/strict';
import {createFriendsStore} from '../src/friends.js';

const friendId='11111111-1111-4111-8111-111111111111';
const monthDays=Array.from({length:31},(_,index)=>({date:`2026-12-${String(index+1).padStart(2,'0')}`,completion:index===4?75:null}));
const friendData={username:'ana_rota',invite_code:'A'.repeat(32),friends:[{user_id:friendId,username:'bia_rota'}],incoming:[],outgoing:[]};
const friendStats={
 day_completion:100,
 week_completion:80,
 month_completion:75,
 current_streak:2,
 best_streak:5,
 study_seconds:{today:1500,week:3600,month:7200,all_time:18000},
 monthly_overview:monthDays
};

test('cliente de amizades chama apenas RPCs de perfil e estatísticas agregadas',async()=>{
 const calls=[];
 const store=createFriendsStore({rpc:async(name,args)=>{calls.push({name,args});return {data:name==='get_my_friend_data'?friendData:friendStats,error:null};}});
 assert.deepEqual(await store.read(),friendData);
 assert.deepEqual(await store.readStats(friendId,'2026-12-01'),friendStats);
 assert.deepEqual(calls,[
  {name:'get_my_friend_data',args:undefined},
  {name:'read_friend_stats',args:{p_friend_id:friendId,p_month:'2026-12-01'}}
 ]);
 assert.equal(JSON.stringify(calls).includes('routine_state'),false);
});

test('cliente preserva as operações de solicitação e propaga erros do banco',async()=>{
 const calls=[];
 const store=createFriendsStore({rpc:async(name,args)=>{calls.push({name,args});return {data:name==='set_my_friend_username'?'ana_rota':name==='send_friend_request'?'sent':true,error:null};}});
 assert.equal(await store.setUsername('Ana_Rota'),'ana_rota');
 assert.equal(await store.sendRequest('bia@example.com'),'sent');
 assert.equal(await store.sendRequest(' @Bia_Rota '),'sent');
 assert.equal(await store.acceptRequest(friendId),true);
 assert.equal(await store.declineRequest(friendId),true);
 assert.equal(await store.removeFriend(friendId),true);
 assert.deepEqual(calls.map(call=>call.name),['set_my_friend_username','send_friend_request','send_friend_request','accept_friend_request','decline_friend_request','remove_friend']);
 assert.deepEqual(calls[2],{name:'send_friend_request',args:{p_identifier:'Bia_Rota'}});
 const failed=createFriendsStore({rpc:async()=>({data:null,error:{code:'42501'}})});
 await assert.rejects(()=>failed.readStats(friendId,'2026-12-01'),error=>error.code==='42501');
});

test('cliente rejeita estatísticas incompletas ou com percentuais fora do intervalo',async()=>{
 const store=createFriendsStore({rpc:async()=>({data:{...friendStats,day_completion:101},error:null})});
 await assert.rejects(()=>store.readStats(friendId,'2026-12-01'),/Estatísticas de amizade inválidas/);
});
