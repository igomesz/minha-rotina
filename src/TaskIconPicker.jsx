import React from 'react';
import {Icon} from './Icon';
import {TASK_ICON_OPTIONS,taskIconFor} from './task-icons';

export function TaskIconPicker({name,value,onChange}){
 const automaticIcon=taskIconFor(name);
 return <fieldset className="task-icon-picker">
  <legend>Ícone da tarefa</legend>
  <div className="task-icon-options">
   <button type="button" className="task-icon-option" aria-pressed={!value} onClick={()=>onChange('')}>
    <Icon name={automaticIcon}/>
    <span>Automático</span>
   </button>
   {TASK_ICON_OPTIONS.map(option=><button type="button" className="task-icon-option" key={option.id} aria-label={option.label} title={option.label} aria-pressed={value===option.id} onClick={()=>onChange(option.id)}>
    <Icon name={option.id}/>
    <span>{option.label}</span>
   </button>)}
  </div>
 </fieldset>;
}
