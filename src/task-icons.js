export const TASK_ICON_OPTIONS = [
  {id:'list-checks',label:'Rotina'},
  {id:'dumbbell',label:'Academia'},
  {id:'boxing-glove',label:'Luta'},
  {id:'languages',label:'Idiomas'},
  {id:'book-open',label:'Estudo'},
  {id:'code-2',label:'Código'},
  {id:'book-open-check',label:'Leitura'},
  {id:'droplet',label:'Água'},
  {id:'moon',label:'Sono'},
  {id:'hands-praying',label:'Oração'},
  {id:'person-running',label:'Corrida'}
];

const taskIconIds=new Set(TASK_ICON_OPTIONS.map(option=>option.id));

export function isTaskIcon(icon){
  return taskIconIds.has(icon);
}

export function taskIconFor(name,preferredIcon=''){
  if(isTaskIcon(preferredIcon))return preferredIcon;
  const normalized=(typeof name==='string'?name:'')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g,'')
    .toLowerCase();
  if(/\b(?:muay\s*thai|luta|boxe|artes?\s+marciais)\b/.test(normalized))return 'boxing-glove';
  if(/\b(?:correr|corrida|running)\b/.test(normalized))return 'person-running';
  if(/\b(?:academia|treino|musculacao|exercicio|gym)\b/.test(normalized))return 'dumbbell';
  if(/\b(?:ingles|idioma|lingua|linguas|language)\b/.test(normalized))return 'languages';
  if(/\b(?:java|programar|programacao|codigo|code)\b/.test(normalized))return 'code-2';
  if(/\b(?:ler|leitura|livro|livros|reading)\b/.test(normalized))return 'book-open-check';
  if(/\b(?:orar|oracao|rezar|reza|prece|missa|culto)\b/.test(normalized))return 'hands-praying';
  if(/\b(?:estudar|estudo|curso|faculdade|revisar|revisao)\b/.test(normalized))return 'book-open';
  if(/\b(?:agua|hidratacao)\b/.test(normalized))return 'droplet';
  if(/\b(?:dormir|sono|descanso)\b/.test(normalized))return 'moon';
  return 'list-checks';
}
