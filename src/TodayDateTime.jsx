import React,{useEffect,useState} from 'react';
import {date} from './model';

const timeFormatter=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'});

export function TodayDateTime({day}){
 const [currentTime,setCurrentTime]=useState(()=>new Date());
 useEffect(()=>{
  const timer=window.setInterval(()=>setCurrentTime(new Date()),1000);
  return()=>window.clearInterval(timer);
 },[]);
 const currentDate=date(day);
 const weekday=currentDate.toLocaleDateString('pt-BR',{weekday:'long'});
 const capitalizedWeekday=weekday.charAt(0).toLocaleUpperCase('pt-BR')+weekday.slice(1);
 const readableDate=currentDate.toLocaleDateString('pt-BR',{day:'numeric',month:'long'});
 return <div className="today-datetime">
  <div>
   <h1>{capitalizedWeekday}</h1>
   <div className="today-date-line"><span>{readableDate}</span><time dateTime={currentTime.toISOString()}>{timeFormatter.format(currentTime)}</time></div>
  </div>
 </div>;
}
