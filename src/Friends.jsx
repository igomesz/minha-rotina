import React,{useEffect,useState}from'react';
import{createFriendsStore}from'./friends.js';
import{Icon}from'./Icon';
import{supabase}from'./supabase';
import{today}from'./model.js';
import'./friends.css';

const currentMonth=()=>`${today().slice(0,7)}-01`;
const shiftMonth=(value,amount)=>{
 const [year,month]=value.slice(0,7).split('-').map(Number);
 const shifted=new Date(Date.UTC(year,month-1+amount,1,12));
 return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth()+1).padStart(2,'0')}-01`;
};
const monthLabel=value=>new Date(`${value.slice(0,7)}-01T12:00:00`).toLocaleDateString('pt-BR',{month:'long',year:'numeric'});
const completion=value=>value===null?'—':`${Math.round(value)}%`;
const studyHours=seconds=>`${(seconds/3600).toLocaleString('pt-BR',{maximumFractionDigits:1})} h`;
const errorText=error=>{
 if(error?.code==='23505')return 'Esse nome de usuário já está sendo usado.';
 if(error?.code==='22023'&&/cannot add yourself/i.test(error.message||''))return 'Você não pode enviar uma solicitação para sua própria conta.';
 if(error?.code==='22023')return 'Confira o nome de usuário, o e-mail ou o código informado.';
 if(error?.code==='42501')return 'Entre novamente na sua conta para usar os recursos de amizade.';
 if(error?.code==='PGRST202'||error?.code==='42883')return 'O banco ainda não recebeu a configuração de Amigos. O responsável precisa executar supabase/setup.sql no SQL Editor do Supabase e tentar novamente.';
 return 'Não foi possível concluir. Confira sua conexão e tente novamente.';
};

function MonthlyOverview({days:monthDays,month}){
 const firstWeekday=(new Date(`${month.slice(0,7)}-01T12:00:00`).getDay()+6)%7;
 return <div className="friend-calendar" aria-label={`Resumo de conclusão de ${monthLabel(month)}`}>
  {['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'].map(day=><span className="friend-weekday" key={day}>{day}</span>)}
  {Array.from({length:firstWeekday},(_,index)=><span className="friend-day-empty" key={`empty-${index}`}/>)}
  {monthDays.map(item=>{
   const dayNumber=Number(item.date.slice(-2)),isToday=item.date===today(),value=item.completion;
   return <div className={`friend-day${isToday?' is-today':''}${value===null?' is-empty':''}`} key={item.date} aria-label={`${dayNumber} de ${monthLabel(month)}: ${completion(value)}${isToday?', hoje':''}`} style={{'--friend-completion':`${value??0}%`}}>
    <span>{dayNumber}</span><strong>{completion(value)}</strong>
   </div>;
  })}
 </div>;
}

function FriendProfile({friend,month,onMonthChange,onBack}){
 const [stats,setStats]=useState(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
 useEffect(()=>{
  let active=true;
  setLoading(true);
  setStats(null);
  setError('');
  createFriendsStore(supabase).readStats(friend.user_id,month).then(value=>{
   if(active)setStats(value);
  }).catch(reason=>{
   if(active)setError(errorText(reason));
  }).finally(()=>{
   if(active)setLoading(false);
  });
  return()=>{active=false;};
 },[friend.user_id,month]);

 return <section className="friends-panel">
  <button className="quiet friend-back" type="button" onClick={onBack}><Icon name="chevron-left"/> Voltar aos amigos</button>
  <div className="friend-profile-heading"><span className="friend-avatar"><Icon name="user-round" size={25}/></span><div><p className="eyebrow">PERFIL DE AMIGO</p><h2>@{friend.username}</h2><p>Somente estatísticas. A rotina e os nomes das tarefas são privados.</p></div></div>
  {loading&&<p className="friend-status" role="status">Carregando estatísticas…</p>}
  {error&&<p className="alert" role="alert">{error}</p>}
  {!loading&&stats&&<>
   <section className="friend-stats-section" aria-label="Conclusão">
    <h3>Conclusão</h3>
    <div className="friend-metric-grid">
     {[['Hoje',stats.day_completion],['Esta semana',stats.week_completion],['Mês selecionado',stats.month_completion]].map(([label,value])=><article className="friend-metric" key={label}><span>{label}</span><strong>{completion(value)}</strong><div className="friend-progress" aria-hidden="true"><span style={{width:`${value??0}%`}}/></div></article>)}
    </div>
   </section>
   <section className="friend-stats-section" aria-label="Sequências">
    <h3>Sequências</h3>
    <div className="friend-metric-grid friend-streak-grid">
     <article className="friend-metric"><span>Sequência atual</span><strong>{stats.current_streak} {stats.current_streak===1?'dia':'dias'}</strong></article>
     <article className="friend-metric"><span>Maior sequência</span><strong>{stats.best_streak} {stats.best_streak===1?'dia':'dias'}</strong></article>
    </div>
    <p className="friend-calendar-legend">Dias sem tarefas não interrompem as sequências. O histórico considerado é de até 10 anos.</p>
   </section>
   <section className="friend-stats-section" aria-label="Horas de estudo com Pomodoro">
    <h3>Horas de estudo com Pomodoro</h3>
    <div className="friend-metric-grid friend-study-grid">
     {[['Hoje',stats.study_seconds.today],['Esta semana',stats.study_seconds.week],['Este mês',stats.study_seconds.month],['Total',stats.study_seconds.all_time]].map(([label,value])=><article className="friend-metric" key={label}><span>{label}</span><strong>{studyHours(value)}</strong></article>)}
    </div>
   </section>
   <section className="friend-stats-section friend-month-section">
    <div className="friend-month-heading"><div><p className="eyebrow">VISÃO MENSAL</p><h3>{monthLabel(month)}</h3></div><div className="friend-month-controls"><button className="quiet" type="button" aria-label="Mês anterior" onClick={()=>onMonthChange(shiftMonth(month,-1))}><Icon name="chevron-left"/></button><button className="quiet" type="button" aria-label="Próximo mês" disabled={month>=currentMonth()} onClick={()=>onMonthChange(shiftMonth(month,1))}><Icon name="chevron-right"/></button></div></div>
    <MonthlyOverview days={stats.monthly_overview} month={month}/>
    <p className="friend-calendar-legend">Preenchimento indica conclusão nos dias com tarefas. Dias futuros e sem tarefas ficam sem percentual.</p>
   </section>
  </>}
 </section>;
}

function MyProfileCard({user,username}){
 const [message,setMessage]=useState('');
 async function copy(value,label){
  try{
   await navigator.clipboard.writeText(value);
   setMessage(`${label} copiado.`);
  }catch{
   setMessage(`Não foi possível copiar ${label.toLowerCase()}. Selecione e copie o texto.`);
  }
 }
 return <section className="friend-card friend-own-profile" id="friend-own-profile">
  <div><p className="eyebrow">SEU PERFIL</p><h3>Informações para adicionar você</h3><p className="friend-help">Compartilhe seu usuário ou e-mail com pessoas que você conhece.</p></div>
  <div className="friend-profile-fields">
   <div><span>E-mail da conta</span><strong>{user?.email||'E-mail não disponível'}</strong><button className="quiet" type="button" disabled={!user?.email} onClick={()=>copy(user.email,'E-mail')}>Copiar e-mail</button></div>
   <div><span>Nome de usuário</span><strong>{username?`@${username}`:'Indisponível'}</strong>{username&&<button className="quiet" type="button" onClick={()=>copy(`@${username}`,'Usuário')}>Copiar usuário</button>}</div>
  </div>
  {!username&&<p className="friend-help">O nome de usuário ficará disponível quando a configuração de Amigos do banco for aplicada.</p>}
  {message&&<p className="friend-status" role="status">{message}</p>}
 </section>;
}

export function FriendsPanel({user}){
 const [data,setData]=useState(null),[loading,setLoading]=useState(Boolean(user)),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [username,setUsername]=useState(''),[identifier,setIdentifier]=useState(''),[month,setMonth]=useState(currentMonth),[selectedFriend,setSelectedFriend]=useState(null),[profileOpen,setProfileOpen]=useState(false);
 async function refresh(){
  const next=await createFriendsStore(supabase).read();
  setData(next);
  setUsername(next.username);
  return next;
 }
 async function retryRefresh(){
 setLoading(true);setError('');
 try{await refresh();}
 catch(reason){setError(errorText(reason));}
 finally{setLoading(false);}
 }
 useEffect(()=>{
  let active=true;
  if(!user){setLoading(false);return()=>{active=false;};}
  setLoading(true);
  createFriendsStore(supabase).read().then(next=>{
   if(active){setData(next);setUsername(next.username);setError('');}
  }).catch(reason=>{
   if(active)setError(errorText(reason));
  }).finally(()=>{
   if(active)setLoading(false);
  });
  return()=>{active=false;};
 },[user?.id]);

 async function submit(action,success){
  setBusy(true);setError('');setNotice('');
  try{
   const result=await action();
   if(result===false)throw Error('A solicitação não está mais disponível. Atualize a lista e tente novamente.');
   await refresh();
   setNotice(success);
  }catch(reason){
   setError(reason?.message?.startsWith('A solicitação')?reason.message:errorText(reason));
  }finally{setBusy(false);}
 }
 async function saveUsername(event){
  event.preventDefault();
  await submit(async()=>{
   const saved=await createFriendsStore(supabase).setUsername(username.trim());
   setUsername(saved);
  },'Nome de usuário atualizado.');
 }
 async function sendRequest(event){
  event.preventDefault();setBusy(true);setError('');setNotice('');
  try{
   const result=await createFriendsStore(supabase).sendRequest(identifier.trim());
   await refresh();
   if(result==='not_found'){
    setError('Não encontramos essa conta. Confira o usuário (com ou sem @), o e-mail cadastrado ou o código de convite.');
    return;
   }
   setIdentifier('');
   setNotice({
    sent:'Solicitação de amizade enviada.',
    outgoing:'Você já enviou uma solicitação para essa pessoa.',
    incoming:'Essa pessoa já enviou uma solicitação. Veja os pedidos recebidos.',
    friends:'Vocês já são amigos.'
   }[result]);
  }catch(reason){setError(errorText(reason));}
  finally{setBusy(false);}
 }
 async function copyInviteCode(){
  try{await navigator.clipboard.writeText(data.invite_code);setNotice('Código de convite copiado.');setError('');}
  catch{setError('Não foi possível copiar o código. Selecione e copie o texto manualmente.');}
 }
 async function acceptRequest(friend){
  await submit(()=>createFriendsStore(supabase).acceptRequest(friend.user_id),`Agora você e @${friend.username} são amigos.`);
 }
 async function declineRequest(friend){
  await submit(()=>createFriendsStore(supabase).declineRequest(friend.user_id),'Solicitação recusada.');
 }
 async function removeFriend(friend){
  if(!window.confirm(`Remover @${friend.username} dos seus amigos?`))return;
  if(selectedFriend?.user_id===friend.user_id)setSelectedFriend(null);
  await submit(()=>createFriendsStore(supabase).removeFriend(friend.user_id),'Amigo removido.');
 }
 const profilePanel=profileOpen?<MyProfileCard user={user} username={data?.username}/>:null;

 if(!user)return <section className="friends-panel"><div className="friends-empty"><span className="friend-avatar"><Icon name="users" size={25}/></span><h2>Amigos</h2><p>Para enviar ou receber solicitações, use uma conta conectada. No modo <strong>Dados locais</strong>, sua rotina fica somente neste navegador e não pode encontrar outras pessoas.</p></div></section>;
 if(loading)return <section className="friends-panel"><p className="friend-status" role="status">Carregando seus amigos…</p></section>;
 if(!data)return <section className="friends-panel"><div className="friend-backend-error"><h2>Amigos</h2>{error&&<p className="alert" role="alert">{error}</p>}<div className="friend-shortcuts"><button className="friend-profile-button" type="button" aria-expanded={profileOpen} aria-controls={profileOpen?'friend-own-profile':undefined} onClick={()=>setProfileOpen(open=>!open)}><Icon name="user-round"/>{profileOpen?'Fechar meu perfil':'Ver meu perfil'}</button><button className="friend-profile-button" type="button" onClick={retryRefresh}>Tentar carregar Amigos novamente</button></div>{profilePanel}</div></section>;
 if(selectedFriend)return <FriendProfile friend={selectedFriend} month={month} onMonthChange={setMonth} onBack={()=>setSelectedFriend(null)}/>;

 return <section className="friends-panel">
  <div className="friends-intro"><p className="eyebrow">ROTINA EM BOA COMPANHIA</p><h2>Amigos</h2><p>Compartilhe progresso e conquistas. Tarefas e nomes permanecem privados.</p></div>
  <div className="friend-shortcuts" aria-label="Atalhos de amigos">
   <a href="#friend-add"><Icon name="plus"/>Adicionar amigo</a>
   <a href="#friend-requests"><Icon name="bell"/>Solicitações <span>{data.incoming.length+data.outgoing.length}</span></a>
   <button className="friend-profile-button" type="button" aria-expanded={profileOpen} aria-controls={profileOpen?'friend-own-profile':undefined} onClick={()=>setProfileOpen(open=>!open)}><Icon name="user-round"/>{profileOpen?'Fechar meu perfil':'Ver meu perfil'}</button>
   <a href="#friend-list"><Icon name="users"/>Meus amigos</a>
  </div>
  {profilePanel}
  {error&&<p className="alert" role="alert">{error}</p>}
  {notice&&<p className="notice" role="status">{notice}</p>}
  <section className="friend-card friend-identity" id="friend-profile"><div><p className="eyebrow">SEU PERFIL</p><h3>Seu nome para amizades</h3><p className="friend-help">Compartilhe seu usuário ou código para que outras pessoas encontrem você.</p></div><form className="friend-username-form" onSubmit={saveUsername}><label className="field"><span>Nome de usuário</span><div className="friend-username-input"><span aria-hidden="true">@</span><input autoComplete="off" maxLength={24} minLength={3} pattern="[a-zA-Z0-9_]{3,24}" required value={username} onChange={event=>setUsername(event.target.value)} aria-label="Nome de usuário"/></div></label><button className="primary" type="submit" disabled={busy||username===data?.username}>Salvar nome</button></form><div className="friend-invite"><div><span>Código de convite</span><code>{data?.invite_code}</code></div><button className="quiet" type="button" onClick={copyInviteCode}><Icon name="copy"/> Copiar</button></div></section>
  <section className="friend-card friend-add" id="friend-add">
   <div><p className="eyebrow">ENCONTRE PESSOAS</p><h3>Adicionar amigo</h3><p>Use o nome de usuário, e-mail ou código de convite.</p></div>
   <form onSubmit={sendRequest}><label className="field"><span>Usuário, e-mail ou código de convite</span><input autoComplete="off" maxLength={254} required value={identifier} onChange={event=>setIdentifier(event.target.value)} placeholder="Ex.: @maria, maria@email.com ou código"/></label><p className="friend-help">Você pode digitar o usuário com ou sem @. O e-mail precisa ser o mesmo usado na conta da pessoa.</p><button className="primary" type="submit" disabled={busy||identifier.trim().replace(/^@/,'').length<3}><Icon name="plus"/> Enviar solicitação</button></form>
  </section>
  <section className="friend-list-section" id="friend-requests"><h3>Solicitações <span>{data.incoming.length+data.outgoing.length}</span></h3>
   {!!data.incoming.length&&<div className="friend-request-group"><h4>Recebidas</h4><div className="friend-list">{data.incoming.map(friend=><article className="friend-card friend-row" key={friend.user_id}><span className="friend-avatar"><Icon name="user-round"/></span><strong>@{friend.username}</strong><div className="friend-row-actions"><button className="primary" type="button" disabled={busy} onClick={()=>acceptRequest(friend)}>Aceitar</button><button className="quiet" type="button" disabled={busy} onClick={()=>declineRequest(friend)}>Recusar</button></div></article>)}</div></div>}
   {!!data.outgoing.length&&<div className="friend-request-group"><h4>Enviadas</h4><div className="friend-list">{data.outgoing.map(friend=><article className="friend-card friend-row" key={friend.user_id}><span className="friend-avatar"><Icon name="user-round"/></span><strong>@{friend.username}</strong><span className="friend-pending">Aguardando resposta</span></article>)}</div></div>}
   {!data.incoming.length&&!data.outgoing.length&&<div className="friend-card friend-empty-copy"><p>Nenhuma solicitação por enquanto.</p><small>Pedidos recebidos e enviados aparecerão aqui.</small></div>}
  </section>
  <section className="friend-list-section" id="friend-list"><h3>Meus amigos <span>{data?.friends.length||0}</span></h3>{data?.friends.length?<div className="friend-list">{data.friends.map(friend=><article className="friend-card friend-row" key={friend.user_id}><span className="friend-avatar"><Icon name="user-round"/></span><strong>@{friend.username}</strong><div className="friend-row-actions"><button className="quiet friend-view" type="button" onClick={()=>{setMonth(currentMonth());setSelectedFriend(friend);}}><Icon name="chart"/> Ver perfil e estatísticas</button><button className="quiet friend-remove" type="button" disabled={busy} onClick={()=>removeFriend(friend)}>Remover</button></div></article>)}</div>:<div className="friend-card friend-empty-copy"><p>Você ainda não adicionou amigos.</p><small>Envie uma solicitação para começar a acompanhar estatísticas de forma privada.</small></div>}</section>
 </section>;
}
