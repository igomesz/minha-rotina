import React,{useState} from 'react';
import {Icon} from './Icon';
import {TASK_ICON_OPTIONS,taskIconFor} from './task-icons';

export function TaskIconPicker({name,value,onChange}){
 const [open,setOpen]=useState(false);
 const automaticIcon=taskIconFor(name);
 const selectedIcon=value||automaticIcon;
 const selectedOption=TASK_ICON_OPTIONS.find(option=>option.id===selectedIcon);
 function select(icon){
  onChange(icon);
  setOpen(false);
 }
 return <fieldset className="task-icon-picker">
  <legend>Ícone da tarefa</legend>
  <button type="button" className="task-icon-trigger" aria-expanded={open} aria-controls={open?'task-icon-options':undefined} onClick={()=>setOpen(!open)}>
   <Icon name={selectedIcon}/>
   <span>{value?`Escolhido: ${selectedOption?.label||'Ícone'}`:`Automático: ${selectedOption?.label||'Rotina'}`}</span>
   <Icon name={open?'chevron-up':'chevron-down'}/>
  </button>
  {open&&<div className="task-icon-options" id="task-icon-options" role="group" aria-label="Opções de ícone">
   <button type="button" className="task-icon-option" aria-pressed={!value} onClick={()=>select('')}>
    <Icon name={automaticIcon}/>
    <span>Automático</span>
   </button>
   {TASK_ICON_OPTIONS.map(option=><button type="button" className="task-icon-option" key={option.id} aria-label={option.label} title={option.label} aria-pressed={value===option.id} onClick={()=>select(option.id)}>
    <Icon name={option.id}/>
    <span>{option.label}</span>
   </button>)}
  </div>}
 </fieldset>;
}
