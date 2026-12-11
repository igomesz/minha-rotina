function dateInTimeZone(timestamp,timeZone){
 const parts=new Intl.DateTimeFormat('en-CA',{
  timeZone,
  year:'numeric',
  month:'2-digit',
  day:'2-digit'
 }).formatToParts(new Date(timestamp));
 const values=Object.fromEntries(parts.map(part=>[part.type,part.value]));
 return `${values.year}-${values.month}-${values.day}`;
}

function timePartsInTimeZone(timestamp,timeZone){
 const parts=new Intl.DateTimeFormat('en-GB',{
  timeZone,
  hour:'2-digit',
  minute:'2-digit',
  second:'2-digit',
  hourCycle:'h23'
 }).formatToParts(new Date(timestamp));
 const values=Object.fromEntries(parts.map(part=>[part.type,part.value]));
 return {hour:Number(values.hour),minute:Number(values.minute),second:Number(values.second)};
}

function minutesUntil(time,timeParts){
 return Number(time.slice(0,2))*60+Number(time.slice(3,5))
  -(timeParts.hour*60+timeParts.minute+timeParts.second/60);
}

function labelsForDay(payload,day){
 const labels=payload?.labels?.[day];
 if(typeof labels==='string')return labels.trim()?[{id:'legacy',text:labels,time:''}]:[];
 return Array.isArray(labels)?labels:[];
}

function scheduledTasks(payload,day){
 const weekday=new Date(`${day}T12:00:00Z`).getUTCDay();
 const overrides=payload?.dayOverrides?.[day]||{};
 const tasks=[];
 for(const task of payload?.tasks||[]){
  if(task.onlyOn&&!task.onlyOn.includes(day))continue;
  if(task.archivedFrom&&day>=task.archivedFrom)continue;
  const override=overrides[task.id];
  if(override?.deleted)continue;
  const version=override||task.versions?.filter(item=>item.from<=day).at(-1);
  if(!version?.days?.includes(weekday))continue;
  if(payload?.done?.[`${day}:${task.id}`]===true)continue;
  tasks.push({id:task.id,name:version.name,description:version.description||'',time:version.time||'',endTime:version.endTime||''});
 }
 return tasks;
}

function taskReminder(task,day,timeParts,leadTimeMinutes,toleranceMinutes){
 if(!task.time)return null;
 const remaining=minutesUntil(task.time,timeParts);
 if(remaining<=0||remaining>leadTimeMinutes||remaining<leadTimeMinutes-toleranceMinutes)return null;
 return {
  key:`task:${task.id}:${day}:lead`,
  title:`Em ${Math.ceil(remaining)} min: ${task.name}`,
  body:task.description||`Começa às ${task.time}.`,
  tag:`tarefa-${task.id}-${day}`
 };
}

function timedLabelReminder(label,day,timeParts,leadTimeMinutes,toleranceMinutes){
 if(!label.time)return null;
 const remaining=minutesUntil(label.time,timeParts);
 if(remaining<=0||remaining>leadTimeMinutes||remaining<leadTimeMinutes-toleranceMinutes)return null;
 return {
  key:`label:${label.id}:${day}:lead`,
  title:`Em ${Math.ceil(remaining)} min: ${label.text}`,
  body:`Etiqueta marcada para ${label.time}.`,
  tag:`etiqueta-${label.id}-${day}`
 };
}

export function getDueRoutineReminders(payload,timestamp,preferences={}){
 const timeZone=preferences.time_zone||'America/Sao_Paulo';
 const leadTimeMinutes=[5,10,15,30].includes(preferences.lead_time_minutes)?preferences.lead_time_minutes:15;
 const toleranceMinutes=10;
 const day=dateInTimeZone(timestamp,timeZone);
 const timeParts=timePartsInTimeZone(timestamp,timeZone);
 const reminders=[];
 for(const task of scheduledTasks(payload,day)){
  const reminder=taskReminder(task,day,timeParts,leadTimeMinutes,toleranceMinutes);
  if(reminder)reminders.push(reminder);
 }
 if(preferences.important_labels_enabled===false)return reminders;
 const labels=labelsForDay(payload,day);
 for(const label of labels){
  const reminder=timedLabelReminder(label,day,timeParts,leadTimeMinutes,toleranceMinutes);
  if(reminder)reminders.push(reminder);
 }
 const minuteOfDay=timeParts.hour*60+timeParts.minute;
 const untimedLabels=labels.filter(label=>!label.time);
 if(untimedLabels.length&&minuteOfDay<=10){
  reminders.push({
   key:`label:daily:${day}`,
   title:'Importante hoje',
   body:`Hoje: ${untimedLabels.map(label=>label.text).join(' · ')}`,
   tag:`etiquetas-${day}`
  });
 }
 return reminders;
}
