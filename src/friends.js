const usernamePattern=/^[a-z0-9_]{3,24}$/;
const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function object(value,message){
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error(message);
 return value;
}

function member(value){
 const item=object(value,'Lista de amigos inválida no servidor.');
 if(typeof item.user_id!=='string'||!uuidPattern.test(item.user_id)||typeof item.username!=='string'||!usernamePattern.test(item.username))throw Error('Lista de amigos inválida no servidor.');
 return {user_id:item.user_id,username:item.username};
}

function request(value){
 const item=member(value);
 if(typeof value.requested_at!=='string')throw Error('Solicitação de amizade inválida no servidor.');
 return {...item,requested_at:value.requested_at};
}

function parseFriendData(value){
 const data=object(value,'Dados de amigos inválidos no servidor.');
 if(typeof data.username!=='string'||!usernamePattern.test(data.username)||typeof data.invite_code!=='string'||!/^[A-F0-9]{32}$/.test(data.invite_code)||!Array.isArray(data.friends)||!Array.isArray(data.incoming)||!Array.isArray(data.outgoing))throw Error('Dados de amigos inválidos no servidor.');
 return {
  username:data.username,
  invite_code:data.invite_code,
  friends:data.friends.map(member),
  incoming:data.incoming.map(request),
  outgoing:data.outgoing.map(request)
 };
}

function percentage(value){
 return value===null||typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=100;
}

function parseFriendStats(value){
 const data=object(value,'Estatísticas de amizade inválidas no servidor.');
 const study=object(data.study_seconds,'Tempo de estudo inválido no servidor.');
 if(!percentage(data.day_completion)||!percentage(data.week_completion)||!percentage(data.month_completion)||!Number.isSafeInteger(data.current_streak)||data.current_streak<0||!Number.isSafeInteger(data.best_streak)||data.best_streak<data.current_streak||!['today','week','month','all_time'].every(key=>Number.isSafeInteger(study[key])&&study[key]>=0)||!Array.isArray(data.monthly_overview)||data.monthly_overview.length<28||data.monthly_overview.length>31)throw Error('Estatísticas de amizade inválidas no servidor.');
 const monthlyOverview=data.monthly_overview.map(day=>{
  const item=object(day,'Resumo mensal inválido no servidor.');
  if(typeof item.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(item.date)||!percentage(item.completion))throw Error('Resumo mensal inválido no servidor.');
  return {date:item.date,completion:item.completion};
 });
 return {
  day_completion:data.day_completion,
  week_completion:data.week_completion,
  month_completion:data.month_completion,
  current_streak:data.current_streak,
  best_streak:data.best_streak,
  study_seconds:{today:study.today,week:study.week,month:study.month,all_time:study.all_time},
  monthly_overview:monthlyOverview
 };
}

async function rpc(client,name,args){
 const {data,error}=await client.rpc(name,args);
 if(error)throw error;
 return data;
}

export function createFriendsStore(client){
 return {
  async read(){
   return parseFriendData(await rpc(client,'get_my_friend_data'));
  },
  async setUsername(username){
   const data=await rpc(client,'set_my_friend_username',{p_username:username});
   if(typeof data!=='string'||!usernamePattern.test(data))throw Error('Não foi possível confirmar seu nome de usuário.');
   return data;
  },
  async sendRequest(identifier){
   const normalized=identifier.trim().replace(/^@/,'');
   const data=await rpc(client,'send_friend_request',{p_identifier:normalized});
   if(!['sent','outgoing','incoming','friends','not_found'].includes(data))throw Error('Não foi possível confirmar a solicitação de amizade.');
   return data;
  },
  async acceptRequest(userId){
   return rpc(client,'accept_friend_request',{p_user_id:userId});
  },
  async declineRequest(userId){
   return rpc(client,'decline_friend_request',{p_user_id:userId});
  },
  async removeFriend(userId){
   return rpc(client,'remove_friend',{p_user_id:userId});
  },
  async readStats(userId,month){
   return parseFriendStats(await rpc(client,'read_friend_stats',{p_friend_id:userId,p_month:month}));
  }
 };
}
