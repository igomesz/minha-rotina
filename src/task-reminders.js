function minutesUntil(day,time,timestamp){
 const parts=new Intl.DateTimeFormat('en-CA',{
  timeZone:'America/Sao_Paulo',
  year:'numeric',
  month:'2-digit',
  day:'2-digit',
  hour:'2-digit',
  minute:'2-digit',
  second:'2-digit',
  hourCycle:'h23'
 }).formatToParts(new Date(timestamp));
 const values=Object.fromEntries(parts.map(part=>[part.type,part.value]));
 const current=Date.UTC(Number(values.year),Number(values.month)-1,Number(values.day),Number(values.hour),Number(values.minute),Number(values.second));
 const target=Date.UTC(Number(day.slice(0,4)),Number(day.slice(5,7))-1,Number(day.slice(8,10)),Number(time.slice(0,2)),Number(time.slice(3,5)));
 return (target-current)/60000;
}

function reminderFor(kind,id,name,time,day,timestamp,leadTimeMinutes,details=''){
 const remaining=minutesUntil(day,time,timestamp);
 if(remaining<=0||remaining>leadTimeMinutes)return null;
 const minutes=Math.ceil(remaining);
 return {
  key:`${kind}:${id}:${time}`,
  dedupeKey:`${kind==='tarefa'?'task':'label'}:${id}:${day}:lead`,
  title:`Em ${minutes} min: ${name}`,
  body:details||`Começa às ${time}.`,
  tag:`${kind}-${id}-${day}`
 };
}

export function getTimedTaskReminders(tasks,labels,day,timestamp=Date.now(),leadTimeMinutes=15,importantLabelsEnabled=true){
 const reminders=[];
 for(const task of tasks){
  if(!task.time||task.done)continue;
  const reminder=reminderFor('tarefa',task.id,task.name,task.time,day,timestamp,leadTimeMinutes,task.description||`Começa às ${task.time}.`);
  if(reminder)reminders.push(reminder);
 }
 if(!importantLabelsEnabled)return reminders;
 for(const label of labels){
  if(!label.time)continue;
  const remaining=minutesUntil(day,label.time,timestamp);
  if(remaining<=0||remaining>leadTimeMinutes)continue;
  const reminder={
   key:`etiqueta:${label.id}:${label.time}`,
   dedupeKey:`label:${label.id}:${day}:lead`,
   title:`Em ${Math.ceil(remaining)} min: ${label.text}`,
   body:`Etiqueta marcada para ${label.time}.`,
   tag:`etiqueta-${label.id}-${day}`
  };
  if(reminder)reminders.push(reminder);
 }
 return reminders;
}

export function getUntimedLabelReminder(labels,importantLabelsEnabled=true,day=''){
 if(!importantLabelsEnabled)return null;
 const names=labels.filter(label=>!label.time).map(label=>label.text);
 if(!names.length)return null;
 return {
  title:'Importante hoje',
  body:`Hoje: ${names.join(' · ')}`,
  ...(day?{dedupeKey:`label:daily:${day}`,tag:`etiquetas-${day}`}:{})
 };
}
