export function formatStudyTime(minutes){
 if(!Number.isSafeInteger(minutes)||minutes<0)throw new RangeError('O tempo de estudo deve ser um total de minutos não negativo.');
 const hours=Math.floor(minutes/60),remainingMinutes=minutes%60;
 if(hours===0)return `${remainingMinutes} min`;
 if(remainingMinutes===0)return `${hours} h`;
 return `${hours} h ${remainingMinutes} min`;
}
