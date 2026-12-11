import test from 'node:test';
import assert from 'node:assert/strict';
import {getTimedTaskReminders,getUntimedLabelReminder} from '../src/task-reminders.js';

const day='2026-11-23';
const at=(time,second=0)=>Date.parse(`2026-11-23T${time}:${String(second).padStart(2,'0')}-03:00`);

test('avisa tarefa e etiqueta pelo nome nos 15 minutos anteriores',()=>{
 const tasks=[
  {id:'english',name:'Inglês',time:'13:00'},
  {id:'done-task',name:'Já feita',time:'13:00',done:true},
  {id:'later-task',name:'Mais tarde',time:'13:16'}
 ];
 const labels=[
  {id:'study',text:'Estudar',time:'13:00'},
  {id:'later-label',text:'Mais tarde',time:'13:16'}
 ];

 assert.deepEqual(getTimedTaskReminders(tasks,labels,day,at('12:45')),[
  {key:'tarefa:english:13:00',dedupeKey:'task:english:2026-11-23:lead',title:'Em 15 min: Inglês',body:'Começa às 13:00.',tag:'tarefa-english-2026-11-23'},
  {key:'etiqueta:study:13:00',dedupeKey:'label:study:2026-11-23:lead',title:'Em 15 min: Estudar',body:'Etiqueta marcada para 13:00.',tag:'etiqueta-study-2026-11-23'}
 ]);
});

test('usa o horário de antecedência selecionado para tarefas e etiquetas',()=>{
 const tasks=[{id:'english',name:'Inglês',time:'13:00'}];
 const labels=[{id:'study',text:'Estudar',time:'13:00'}];
 assert.deepEqual(getTimedTaskReminders(tasks,labels,day,at('12:45'),10),[]);
 assert.deepEqual(getTimedTaskReminders(tasks,labels,day,at('12:50'),10).map(item=>item.title),[
  'Em 10 min: Inglês','Em 10 min: Estudar'
 ]);
 assert.deepEqual(getTimedTaskReminders(tasks,labels,day,at('12:30'),30).map(item=>item.title),[
  'Em 30 min: Inglês','Em 30 min: Estudar'
 ]);
});

test('arredonda minutos restantes para cima e ignora itens que já começaram',()=>{
 const tasks=[{id:'english',name:'Inglês',time:'13:00'}];
 assert.equal(getTimedTaskReminders(tasks,[],day,at('12:45',30))[0].title,'Em 15 min: Inglês');
 assert.deepEqual(getTimedTaskReminders(tasks,[],day,at('13:00')),[]);
});

test('lembrete diário de etiquetas lista os nomes sem horário',()=>{
 assert.deepEqual(getUntimedLabelReminder([
  {text:'Leitura'},
  {text:'Oração'},
  {text:'Inglês',time:'13:00'}
 ]),{title:'Importante hoje',body:'Hoje: Leitura · Oração'});
 assert.equal(getUntimedLabelReminder([{text:'Inglês',time:'13:00'}]),null);
 assert.deepEqual(getUntimedLabelReminder([{text:'Leitura'}],true,day),{
  title:'Importante hoje',
  body:'Hoje: Leitura',
  dedupeKey:'label:daily:2026-11-23',
  tag:'etiquetas-2026-11-23'
 });
});
