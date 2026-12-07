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

function reminderFor(kind,id,name,time,day,timestamp,details=''){
 const remaining=minutesUntil(day,time,timestamp);
 if(remaining<=0||remaining>15)return null;
 const minutes=Math.ceil(remaining);
 return {
  key:`${kind}:${id}:${time}`,
  title:`Em ${minutes} min: ${name}`,
  body:details||`Começa às ${time}.`
 };
}

export function getTimedTaskReminders(tasks,labels,day,timestamp=Date.now()){
 const reminders=[];
 for(const task of tasks){
  if(!task.time||task.done)continue;
  const reminder=reminderFor('tarefa',task.id,task.name,task.time,day,timestamp,task.description||`Começa às ${task.time}.`);
  if(reminder)reminders.push(reminder);
 }
 for(const label of labels){
  if(!label.time)continue;
  const reminder=reminderFor('etiqueta',label.id,label.text,label.time,day,timestamp,`Etiqueta marcada para ${label.time}.`);
  if(reminder)reminders.push(reminder);
 }
 return reminders;
}

export function getUntimedLabelReminder(labels){
 const names=labels.filter(label=>!label.time).map(label=>label.text);
 if(!names.length)return null;
 return {title:'Importante hoje',body:`Hoje: ${names.join(' · ')}`};
}
