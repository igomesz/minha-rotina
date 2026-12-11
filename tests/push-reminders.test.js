import test from 'node:test';
import assert from 'node:assert/strict';
import {getDueRoutineReminders} from '../supabase/functions/push-notifications/reminders.js';
import {getTimedTaskReminders} from '../src/task-reminders.js';

const mondayPayload={
 tasks:[
  {id:'english',versions:[{from:'2026-01-01',name:'Inglês',description:'Revisar vocabulário.',days:[1],time:'08:00',endTime:'08:50'}]},
  {id:'done',versions:[{from:'2026-01-01',name:'Concluída',days:[1],time:'08:00'}]},
  {id:'tuesday',versions:[{from:'2026-01-01',name:'Terça',days:[2],time:'08:00'}]},
  {id:'archived',archivedFrom:'2026-12-07',versions:[{from:'2026-01-01',name:'Arquivada',days:[1],time:'08:00'}]}
 ],
 done:{'2026-12-07:done':true},
 labels:{
  '2026-12-07':[
   {id:'meeting',text:'Reunião',time:'08:00'},
   {id:'water',text:'Pausa para água',time:''},
   {id:'legacy',text:'Outra importante',time:''}
  ]
 }
};

function at(value){return Date.parse(value);}

test('notifica tarefas de hoje não concluídas usando horário local e texto existente',()=>{
 const reminders=getDueRoutineReminders(mondayPayload,at('2026-12-07T07:45:00-03:00'));
 assert.deepEqual(reminders,[
  {key:'task:english:2026-12-07:lead',title:'Em 15 min: Inglês',body:'Revisar vocabulário.',tag:'tarefa-english-2026-12-07'},
  {key:'label:meeting:2026-12-07:lead',title:'Em 15 min: Reunião',body:'Etiqueta marcada para 08:00.',tag:'etiqueta-meeting-2026-12-07'}
 ]);
});

test('compartilha chave de deduplicação e tag entre lembrete local e push',()=>{
 const timestamp=at('2026-12-07T07:45:00-03:00');
 const server=getDueRoutineReminders(mondayPayload,timestamp);
 const local=getTimedTaskReminders(
  [{id:'english',name:'Inglês',description:'Revisar vocabulário.',time:'08:00'}],
  [{id:'meeting',text:'Reunião',time:'08:00'}],
  '2026-12-07',
  timestamp
 );
 assert.deepEqual(local.map(({dedupeKey:key,tag})=>({key,tag})),server.map(({key,tag})=>({key,tag})));
});

test('respeita versões, substituições e exclusões específicas do dia',()=>{
 const payload={
  tasks:[
   {id:'versioned',versions:[
    {from:'2026-01-01',name:'Nome antigo',days:[1],time:'08:00'},
    {from:'2026-12-07',name:'Nome de hoje',days:[1],time:'08:00'},
    {from:'2026-12-08',name:'Nome futuro',days:[1],time:'08:00'}
   ]},
   {id:'override',versions:[{from:'2026-01-01',name:'Nome padrão',description:'Padrão',days:[1],time:'08:00'}]},
   {id:'deleted',versions:[{from:'2026-01-01',name:'Removida',days:[1],time:'08:00'}]},
   {id:'one-day',onlyOn:['2026-12-07'],versions:[{from:'2026-01-01',name:'Só hoje',days:[1],time:'08:00'}]}
  ],
  dayOverrides:{
   '2026-12-07':{
    override:{name:'Substituída hoje',description:'Descrição atualizada.',days:[1],time:'08:00'},
    deleted:{deleted:true}
   }
  }
 };
 assert.deepEqual(getDueRoutineReminders(payload,at('2026-12-07T07:45:00-03:00')).map(({title,body})=>({title,body})),[
  {title:'Em 15 min: Nome de hoje',body:'Começa às 08:00.'},
  {title:'Em 15 min: Substituída hoje',body:'Descrição atualizada.'},
  {title:'Em 15 min: Só hoje',body:'Começa às 08:00.'}
 ]);
});

test('aplica horário de antecedência configurado e tolera cron atrasado por até dez minutos',()=>{
 const early=at('2026-12-07T07:51:00-03:00');
 assert.deepEqual(getDueRoutineReminders(mondayPayload,early).map(item=>item.key),[
  'task:english:2026-12-07:lead','label:meeting:2026-12-07:lead'
 ]);
 assert.deepEqual(getDueRoutineReminders(mondayPayload,early,{lead_time_minutes:5}).map(item=>item.key),[]);
 assert.equal(getDueRoutineReminders(mondayPayload,at('2026-12-07T07:54:00-03:00'))[0].title,'Em 6 min: Inglês');
 assert.deepEqual(getDueRoutineReminders(mondayPayload,at('2026-12-07T07:56:00-03:00')),[]);
});

test('só avisa etiquetas sem horário à meia-noite, agrupando seus nomes e respeitando a preferência',()=>{
 const midnight=at('2026-12-08T00:01:00-03:00');
 const payload={tasks:[],done:{},labels:{'2026-12-08':[
  {id:'water',text:'Pausa para água',time:''},
  {id:'reading',text:'Leitura',time:''},
  {id:'meeting',text:'Reunião',time:'08:00'}
 ]}};
 assert.deepEqual(getDueRoutineReminders(payload,midnight),[
  {key:'label:daily:2026-12-08',title:'Importante hoje',body:'Hoje: Pausa para água · Leitura',tag:'etiquetas-2026-12-08'}
 ]);
 assert.deepEqual(getDueRoutineReminders(payload,midnight,{important_labels_enabled:false}),[]);
 assert.deepEqual(getDueRoutineReminders(payload,at('2026-12-08T00:11:00-03:00')),[]);
});

test('interpreta a programação e as horas no fuso configurado pelo usuário',()=>{
 const timestamp=at('2026-12-07T12:45:00Z');
 const payload={tasks:[{id:'english',versions:[{from:'2026-01-01',name:'Inglês',days:[1],time:'08:00'}]}],done:{},labels:{}};
 assert.equal(getDueRoutineReminders(payload,timestamp,{time_zone:'America/New_York'})[0].title,'Em 15 min: Inglês');
});
