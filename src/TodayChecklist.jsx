import React,{useRef,useState} from 'react';
import {add,date,estimateSleepMinutes,formatTaskTime} from './model';
import{Icon}from'./Icon';
import{taskIconFor}from'./task-icons';

function formatSleep(minutes){
 if(minutes===null||!Number.isFinite(minutes)||minutes<0)return null;
 const hours=Number((minutes/60).toFixed(1));
 return `${hours.toLocaleString('pt-BR')}h`;
}

function ActionIcon({name}){
 return name==='edit'?<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg>:<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="m19 6-1 14H6L5 6"/><path d="M10 11v5M14 11v5"/></svg>;
}

function moveTask(order,taskId,targetId){
 const from=order.indexOf(taskId),to=order.indexOf(targetId);
 if(from<0||to<0||from===to)return order;
 const next=order.slice();
 next.splice(to,0,next.splice(from,1)[0]);
 return next;
}

export function TodayChecklist({tasks,nextTasks,day,now,locked,editable,onToggle,onEdit,onDelete,onReorder,onManage}){
 const dragged=useRef(null);
 const onReorderRef=useRef(onReorder);
 const [dragOver,setDragOver]=useState(null);
 const [dragging,setDragging]=useState(null);
 const [dragOrder,setDragOrder]=useState(null);
 const [compact,setCompact]=useState(false);
 const canReorder=editable&&day===now&&!locked;
 onReorderRef.current=onReorder;
 const sleepMinutes=day===now?estimateSleepMinutes(tasks,nextTasks):null;
 const sleep=sleepMinutes===null?null:formatSleep(sleepMinutes);
 const completedCount=tasks.filter(task=>task.done).length;
 const remainingCount=tasks.length-completedCount;
 const taskSummary=tasks.length?(editable&&day===now?remainingCount?`Faltam ${remainingCount} ${remainingCount===1?'tarefa':'tarefas'}`:'Tudo concluído':`${completedCount} de ${tasks.length} concluídas`):'';
 const nextDay=['domingo','segunda','terça','quarta','quinta','sexta','sábado'][date(add(day,1)).getDay()];
 const orderedTasks=dragOrder?dragOrder.map(id=>tasks.find(task=>task.id===id)).filter(Boolean):tasks;

 function startNativeDrag(event,taskId){
  if(!canReorder||!event.dataTransfer||event.target.closest('button:not(.task-drag-handle),input,a')){event.preventDefault();return;}
  const order=tasks.map(task=>task.id);
  dragged.current={id:taskId,pointerId:null,pointerType:'native',order,initialOrder:order.slice(),active:true,timer:null};
  event.dataTransfer.effectAllowed='move';
  event.dataTransfer.setData('text/plain',taskId);
  setDragging(taskId);
 }

 function dragOverTask(event,taskId){
  if(dragged.current?.pointerType!=='native')return;
  event.preventDefault();
  event.dataTransfer.dropEffect='move';
  setDragOver(taskId);
 }

 function dropOnTask(event,taskId){
  const drag=dragged.current;
  if(drag?.pointerType!=='native')return;
  event.preventDefault();
  const order=moveTask(drag.order,drag.id,taskId);
  dragged.current=null;
  setDragging(null);
  setDragOver(null);
  if(order.some((id,index)=>id!==drag.initialOrder[index]))onReorderRef.current(order);
 }

 function finishNativeDrag(){
  if(dragged.current?.pointerType!=='native')return;
  dragged.current=null;
  setDragging(null);
  setDragOver(null);
 }

 return <section className={`card task-card${compact?' compact-mode':''}`}>
  <div className="section-title"><div><h2>{editable?'Tarefas de hoje':'Tarefas do dia'}</h2>{taskSummary&&<p className={`task-subtitle ${editable&&day===now?remainingCount?'is-pending':'is-complete':'is-history'}`}>{taskSummary}</p>}</div>{editable?<div className="task-heading-actions"><button type="button" className="quiet compact-mode-toggle" aria-label={compact?'Desativar modo compacto':'Ativar modo compacto'} title={compact?'Desativar modo compacto':'Ativar modo compacto'} aria-pressed={compact} onClick={()=>setCompact(value=>!value)}><Icon name="grid-2x2"/></button><div className="task-add-column"><button className="primary task-add" disabled={locked} onClick={()=>onEdit(null)}><Icon name="plus"/> Nova tarefa</button><div id="task-notifications"/></div></div>:<span className="pill">{day.slice(8,10)}/{day.slice(5,7)}</span>}</div>
  {editable&&sleep!==null&&<div className="task-highlights"><span className="sleep-badge" title="Intervalo entre o fim da última tarefa de hoje e o início da primeira de amanhã"><Icon name="moon"/>Descanso estimado: <strong>{sleep}</strong> até {nextDay}</span></div>}
  {!tasks.length?<div className="empty"><span><Icon name="sun"/></span><h3>Sem tarefas hoje</h3><p>Adicione sua primeira tarefa.</p><button className="quiet" onClick={onManage}>Ver tarefas</button></div>:<div className="task-list" role="list">
   {canReorder&&tasks.length>1&&<p className="task-reorder-hint">Arraste uma tarefa para reordenar.</p>}
   {orderedTasks.map(task=><div className={`task ${task.done?'done':''} ${dragOver===task.id?'drag-over':''} ${dragging===task.id?'is-dragging':''}`} key={task.id} data-task-id={task.id} role="listitem" draggable={canReorder&&tasks.length>1} onDragStart={event=>startNativeDrag(event,task.id)} onDragOver={event=>dragOverTask(event,task.id)} onDrop={event=>dropOnTask(event,task.id)} onDragEnd={finishNativeDrag}>
   <label className="task-main"><input type="checkbox" aria-label={`${task.name}: ${task.done?'concluída':'pendente'}`} checked={task.done} disabled={day>now||locked} onChange={()=>onToggle(day,task.id)}/><span className="task-routine-icon" aria-hidden="true"><Icon name={taskIconFor(task.name,task.icon)}/></span><span className="task-copy"><span className="task-title-line"><strong className="task-name">{task.name}</strong>{(task.time||task.endTime)&&<time className="task-time" dateTime={task.time||undefined}>{formatTaskTime(task.time,task.endTime)}</time>}</span>{task.description&&<span className="task-description">{task.description}</span>}<small>{task.done?'Concluída':'Toque para concluir'}</small></span></label>
   {editable&&<div className="task-actions"><button type="button" className="quiet task-icon-button task-action" aria-label={`Editar ${task.name}`} title={`Editar ${task.name}`} disabled={locked} onClick={()=>onEdit(task)}><ActionIcon name="edit"/></button><button type="button" className="quiet task-icon-button task-action danger" aria-label={`Excluir ${task.name}`} title={`Excluir ${task.name}`} disabled={locked} onClick={()=>onDelete(task)}><ActionIcon name="delete"/></button></div>}
   </div>)}
  </div>}
  {day>now&&<p className="hint">As marcações ficam disponíveis na data da tarefa.</p>}
 </section>;
}
