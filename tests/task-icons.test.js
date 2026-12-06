import test from 'node:test';
import assert from 'node:assert/strict';
import {empty,scheduled,validate} from '../src/model.js';
import {isTaskIcon,taskIconFor} from '../src/task-icons.js';

test('associa ícones a nomes de tarefas em português e usa um padrão',()=>{
 assert.equal(taskIconFor('Academia'),'dumbbell');
 assert.equal(taskIconFor('Treino de muay thai'),'boxing-glove');
 assert.equal(taskIconFor('Luta'),'boxing-glove');
 assert.equal(taskIconFor('Estudar inglês'),'languages');
 assert.equal(taskIconFor('Curso de Java'),'code-2');
 assert.equal(taskIconFor('Leitura diária'),'book-open-check');
 assert.equal(taskIconFor('Beber água'),'droplet');
 assert.equal(taskIconFor('Dormir cedo'),'moon');
 assert.equal(taskIconFor('Rezar'),'hands-praying');
 assert.equal(taskIconFor('Momento de oração'),'hands-praying');
 assert.equal(taskIconFor('Correr'),'person-running');
 assert.equal(taskIconFor('Alongamento'),'list-checks');
});

test('ícone manual prevalece e ícone de tarefa persiste sem quebrar backups antigos',()=>{
 assert.equal(taskIconFor('Academia','moon'),'moon');
 assert.equal(taskIconFor('Academia','invalido'),'dumbbell');
 const task={id:'icon-task',versions:[{from:'2026-12-01',name:'Academia',days:[1,2,3,4,5]}]};
 const old=validate({...empty(),tasks:[task]});
 assert.equal(scheduled(old,'2026-12-07')[0].icon,undefined);
 const withIcon=validate({...empty(),tasks:[{...task,icon:'moon'}]});
 assert.equal(scheduled(withIcon,'2026-12-07')[0].icon,'moon');
 assert.equal(isTaskIcon('moon'),true);
 assert.equal(isTaskIcon('hands-praying'),true);
 assert.equal(taskIconFor('Rezar','book-open'),'book-open');
 assert.throws(()=>validate({...empty(),tasks:[{...task,icon:'not-an-icon'}]}));
});
