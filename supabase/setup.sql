-- Execute no SQL Editor do seu projeto Supabase.
-- Pode ser executado novamente para adicionar atualizações; não apaga os dados existentes.
begin;
create table if not exists public.routine_state (
 user_id uuid primary key references auth.users(id) on delete cascade,
 payload jsonb not null default '{"version":1,"tasks":[],"done":{},"labels":{}}'::jsonb,
 revision bigint not null default 0 check(revision>=0),
 updated_at timestamptz not null default now(),
 constraint valid_routine_payload check (
   jsonb_typeof(payload)='object' and payload->>'version'='1'
   and jsonb_typeof(payload->'tasks')='array' and jsonb_typeof(payload->'done')='object'
   and (not (payload ? 'labels') or jsonb_typeof(payload->'labels')='object')
   and octet_length(payload::text)<=5000000
 )
);
alter table public.routine_state enable row level security;
revoke all on public.routine_state from anon, authenticated;
grant select on public.routine_state to authenticated;
drop policy if exists "Read only my routine" on public.routine_state;
create policy "Read only my routine" on public.routine_state for select to authenticated using ((select auth.uid())=user_id);

create or replace function public.save_my_routine(p_payload jsonb,p_expected_revision bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare caller uuid:=auth.uid(); current_revision bigint; saved public.routine_state;
begin
 if caller is null then raise exception 'Login required' using errcode='42501'; end if;
 if p_expected_revision is null or p_expected_revision<0 then raise exception 'Invalid revision' using errcode='22023'; end if;
 if p_payload is null or jsonb_typeof(p_payload)<>'object'
   or (p_payload->>'version') is distinct from '1'
   or jsonb_typeof(p_payload->'tasks') is distinct from 'array'
   or jsonb_typeof(p_payload->'done') is distinct from 'object'
   or ((p_payload ? 'labels') and jsonb_typeof(p_payload->'labels') is distinct from 'object')
   or octet_length(p_payload::text)>5000000 then
   raise exception 'Invalid routine payload' using errcode='22023';
 end if;
 insert into public.routine_state(user_id) values(caller) on conflict(user_id) do nothing;
 select revision into current_revision from public.routine_state where user_id=caller for update;
 if current_revision<>p_expected_revision then raise exception 'Routine changed on another device' using errcode='40001'; end if;
 update public.routine_state set payload=p_payload,revision=revision+1,updated_at=now() where user_id=caller returning * into saved;
 return jsonb_build_object('payload',saved.payload,'revision',saved.revision);
end;
$$;
revoke all on function public.save_my_routine(jsonb,bigint) from public,anon;
grant execute on function public.save_my_routine(jsonb,bigint) to authenticated;

create table if not exists public.pomodoro_focus_sessions (
 user_id uuid not null references auth.users(id) on delete cascade,
 session_id text not null check(length(session_id) between 1 and 100),
 duration_seconds integer not null check(duration_seconds between 60 and 10800),
 completed_at timestamptz not null,
 primary key(user_id,session_id)
);
alter table public.pomodoro_focus_sessions enable row level security;
revoke all on table public.pomodoro_focus_sessions from public,anon,authenticated;
create index if not exists pomodoro_focus_sessions_user_completed_idx
 on public.pomodoro_focus_sessions(user_id,completed_at);

create or replace function public.record_my_pomodoro_focus(
 p_session_id text,p_duration_seconds integer,p_completed_at timestamptz
)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
 caller uuid:=auth.uid();
 inserted_rows integer;
begin
 if caller is null then raise exception 'Login required' using errcode='42501'; end if;
 if p_session_id is null or length(p_session_id)<1 or length(p_session_id)>100
   or p_duration_seconds is null or p_duration_seconds<60 or p_duration_seconds>10800
   or p_completed_at is null or p_completed_at>now()+interval '5 minutes' then
   raise exception 'Invalid Pomodoro focus session' using errcode='22023';
 end if;
 insert into public.pomodoro_focus_sessions(user_id,session_id,duration_seconds,completed_at)
 values(caller,p_session_id,p_duration_seconds,p_completed_at)
 on conflict(user_id,session_id) do nothing;
 get diagnostics inserted_rows=row_count;
 return inserted_rows=1;
end;
$$;
revoke all on function public.record_my_pomodoro_focus(text,integer,timestamptz) from public,anon;
grant execute on function public.record_my_pomodoro_focus(text,integer,timestamptz) to authenticated;

create or replace function public.read_my_pomodoro_stats()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
 caller uuid:=auth.uid();
 local_day date:=(now() at time zone 'America/Sao_Paulo')::date;
 today_start timestamptz;
 today_end timestamptz;
 week_start timestamptz;
 week_end timestamptz;
 month_start timestamptz;
 month_end timestamptz;
 today_seconds bigint;
 week_seconds bigint;
 month_seconds bigint;
 all_time_seconds bigint;
begin
 if caller is null then raise exception 'Login required' using errcode='42501'; end if;
 today_start:=local_day::timestamp at time zone 'America/Sao_Paulo';
 today_end:=(local_day+1)::timestamp at time zone 'America/Sao_Paulo';
 week_start:=(local_day-(extract(isodow from local_day)::integer-1))::timestamp at time zone 'America/Sao_Paulo';
 week_end:=(local_day-(extract(isodow from local_day)::integer-1)+7)::timestamp at time zone 'America/Sao_Paulo';
 month_start:=date_trunc('month',local_day::timestamp)::timestamp at time zone 'America/Sao_Paulo';
 month_end:=(date_trunc('month',local_day::timestamp)+interval '1 month')::timestamp at time zone 'America/Sao_Paulo';
 select
  coalesce(sum(duration_seconds) filter(where completed_at>=today_start and completed_at<today_end),0),
  coalesce(sum(duration_seconds) filter(where completed_at>=week_start and completed_at<week_end),0),
  coalesce(sum(duration_seconds) filter(where completed_at>=month_start and completed_at<month_end),0),
  coalesce(sum(duration_seconds),0)
 into today_seconds,week_seconds,month_seconds,all_time_seconds
 from public.pomodoro_focus_sessions where user_id=caller;
 return jsonb_build_object(
  'today_seconds',today_seconds,
  'week_seconds',week_seconds,
  'month_seconds',month_seconds,
  'all_time_seconds',all_time_seconds
 );
end;
$$;
revoke all on function public.read_my_pomodoro_stats() from public,anon;
grant execute on function public.read_my_pomodoro_stats() to authenticated;

create schema if not exists minha_rotina_private;
revoke all on schema minha_rotina_private from public,anon,authenticated;

create table if not exists public.friend_profiles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 username text not null unique check(username=lower(username) and username ~ '^[a-z0-9_]{3,24}$'),
 invite_code text not null unique check(invite_code ~ '^[A-F0-9]{32}$'),
 created_at timestamptz not null default now()
);
alter table public.friend_profiles enable row level security;
revoke all on table public.friend_profiles from public,anon,authenticated;

create table if not exists public.friend_links (
 user_a uuid not null references auth.users(id) on delete cascade,
 user_b uuid not null references auth.users(id) on delete cascade,
 requested_by uuid not null references auth.users(id) on delete cascade,
 status text not null default 'pending' check(status in ('pending','accepted','declined')),
 requested_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 primary key(user_a,user_b),
 check(user_a<user_b),
 check(requested_by=user_a or requested_by=user_b)
);
alter table public.friend_links enable row level security;
revoke all on table public.friend_links from public,anon,authenticated;
create index if not exists friend_links_user_a_status_idx on public.friend_links(user_a,status);
create index if not exists friend_links_user_b_status_idx on public.friend_links(user_b,status);

create or replace function minha_rotina_private.ensure_friend_profile(p_user_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
 if p_user_id is null then raise exception 'User required' using errcode='22023'; end if;
 insert into public.friend_profiles(user_id,username,invite_code)
 values(
  p_user_id,
  'rotina_'||substr(replace(p_user_id::text,'-',''),1,16),
  upper(replace(gen_random_uuid()::text,'-',''))
 )
 on conflict(user_id) do nothing;
end;
$$;
revoke all on function minha_rotina_private.ensure_friend_profile(uuid) from public,anon,authenticated;

create or replace function public.create_friend_profile_on_signup()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
 perform minha_rotina_private.ensure_friend_profile(new.id);
 return new;
end;
$$;
revoke all on function public.create_friend_profile_on_signup() from public,anon,authenticated;
drop trigger if exists create_friend_profile_after_signup on auth.users;
create trigger create_friend_profile_after_signup
 after insert on auth.users
 for each row execute function public.create_friend_profile_on_signup();

create or replace function public.get_my_friend_data()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare caller uuid:=auth.uid(); result jsonb;
begin
 if caller is null then raise exception 'Login required' using errcode='42501'; end if;
 perform minha_rotina_private.ensure_friend_profile(caller);
 select jsonb_build_object(
  'username',profile.username,
  'invite_code',profile.invite_code,
  'friends',coalesce((
   select jsonb_agg(jsonb_build_object('user_id',peer.user_id,'username',peer.username) order by peer.username)
   from public.friend_links link
   join public.friend_profiles peer on peer.user_id=case when link.user_a=caller then link.user_b else link.user_a end
   where link.status='accepted' and caller in (link.user_a,link.user_b)
  ),'[]'::jsonb),
  'incoming',coalesce((
   select jsonb_agg(jsonb_build_object('user_id',peer.user_id,'username',peer.username,'requested_at',link.requested_at) order by link.requested_at)
   from public.friend_links link
   join public.friend_profiles peer on peer.user_id=link.requested_by
   where link.status='pending' and link.requested_by<>caller and caller in (link.user_a,link.user_b)
  ),'[]'::jsonb),
  'outgoing',coalesce((
   select jsonb_agg(jsonb_build_object('user_id',peer.user_id,'username',peer.username,'requested_at',link.requested_at) order by link.requested_at)
   from public.friend_links link
   join public.friend_profiles peer on peer.user_id=case when link.user_a=caller then link.user_b else link.user_a end
   where link.status='pending' and link.requested_by=caller
  ),'[]'::jsonb)
 ) into result
 from public.friend_profiles profile where profile.user_id=caller;
 return result;
end;
$$;
revoke all on function public.get_my_friend_data() from public,anon;
grant execute on function public.get_my_friend_data() to authenticated;

create or replace function public.set_my_friend_username(p_username text)
returns text language plpgsql security definer set search_path = '' as $$
declare caller uuid:=auth.uid(); normalized text:=lower(btrim(p_username));
begin
 if caller is null then raise exception 'Login required' using errcode='42501'; end if;
 if normalized is null or normalized !~ '^[a-z0-9_]{3,24}$' then
  raise exception 'Invalid username' using errcode='22023';
 end if;
 perform minha_rotina_private.ensure_friend_profile(caller);
 update public.friend_profiles set username=normalized where user_id=caller;
 return normalized;
end;
$$;
revoke all on function public.set_my_friend_username(text) from public,anon;
grant execute on function public.set_my_friend_username(text) to authenticated;

create or replace function public.send_friend_request(p_identifier text)
returns text language plpgsql security definer set search_path = '' as $$
declare
 caller uuid:=auth.uid();
 normalized text:=lower(btrim(p_identifier));
 target uuid;
 user_a_id uuid;
 user_b_id uuid;
 inserted boolean;
 current_status text;
 current_requester uuid;
begin
 if caller is null then raise exception 'Login required' using errcode='42501'; end if;
 if normalized is null or length(normalized)<3 or length(normalized)>254 then
  raise exception 'Invalid friend identifier' using errcode='22023';
 end if;
 perform minha_rotina_private.ensure_friend_profile(caller);
 select user_id into target
 from public.friend_profiles
 where username=normalized or invite_code=upper(normalized);
 if target is null then
  select id into target from auth.users where lower(email)=normalized;
 end if;
 if target is null then return 'not_found'; end if;
 if target=caller then raise exception 'Cannot add yourself' using errcode='22023'; end if;
 perform minha_rotina_private.ensure_friend_profile(target);
 user_a_id:=least(caller,target);
 user_b_id:=greatest(caller,target);
 insert into public.friend_links(user_a,user_b,requested_by,status)
 values(user_a_id,user_b_id,caller,'pending')
 on conflict(user_a,user_b) do update
  set requested_by=excluded.requested_by,status='pending',requested_at=now(),updated_at=now()
  where public.friend_links.status='declined'
 returning true into inserted;
 if coalesce(inserted,false) then return 'sent'; end if;
 select status,requested_by into current_status,current_requester
 from public.friend_links where user_a=user_a_id and user_b=user_b_id;
 if current_status='accepted' then return 'friends'; end if;
 if current_requester=caller then return 'outgoing'; end if;
 return 'incoming';
end;
$$;
revoke all on function public.send_friend_request(text) from public,anon;
grant execute on function public.send_friend_request(text) to authenticated;

create or replace function public.accept_friend_request(p_user_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare caller uuid:=auth.uid(); changed integer;
begin
 if caller is null then raise exception 'Login required' using errcode='42501'; end if;
 if p_user_id is null or p_user_id=caller then raise exception 'Invalid friend request' using errcode='22023'; end if;
 update public.friend_links set status='accepted',updated_at=now()
 where user_a=least(caller,p_user_id) and user_b=greatest(caller,p_user_id)
  and status='pending' and requested_by=p_user_id;
 get diagnostics changed=row_count;
 return changed=1;
end;
$$;
revoke all on function public.accept_friend_request(uuid) from public,anon;
grant execute on function public.accept_friend_request(uuid) to authenticated;

create or replace function public.decline_friend_request(p_user_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare caller uuid:=auth.uid(); changed integer;
begin
 if caller is null then raise exception 'Login required' using errcode='42501'; end if;
 if p_user_id is null or p_user_id=caller then raise exception 'Invalid friend request' using errcode='22023'; end if;
 update public.friend_links set status='declined',updated_at=now()
 where user_a=least(caller,p_user_id) and user_b=greatest(caller,p_user_id)
  and status='pending' and requested_by=p_user_id;
 get diagnostics changed=row_count;
 return changed=1;
end;
$$;
revoke all on function public.decline_friend_request(uuid) from public,anon;
grant execute on function public.decline_friend_request(uuid) to authenticated;

create or replace function public.remove_friend(p_user_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare caller uuid:=auth.uid(); changed integer;
begin
 if caller is null then raise exception 'Login required' using errcode='42501'; end if;
 if p_user_id is null or p_user_id=caller then raise exception 'Invalid friend' using errcode='22023'; end if;
 delete from public.friend_links
 where user_a=least(caller,p_user_id) and user_b=greatest(caller,p_user_id) and status='accepted';
 get diagnostics changed=row_count;
 return changed=1;
end;
$$;
revoke all on function public.remove_friend(uuid) from public,anon;
grant execute on function public.remove_friend(uuid) to authenticated;

create or replace function minha_rotina_private.routine_day_completion(p_payload jsonb,p_day date)
returns numeric language plpgsql stable security definer set search_path = '' as $$
declare scheduled_count integer; completed_count integer;
begin
 select count(*)::integer,
  count(*) filter(where p_payload->'done'->>(p_day::text||':'||(task.value->>'id'))='true')::integer
 into scheduled_count,completed_count
 from jsonb_array_elements(coalesce(p_payload->'tasks','[]'::jsonb)) as task(value)
 cross join lateral (
  select version.value
  from jsonb_array_elements(task.value->'versions') as version(value)
  where (version.value->>'from')::date<=p_day
  order by (version.value->>'from')::date desc
  limit 1
 ) as active
 where (task.value->>'archivedFrom' is null or (task.value->>'archivedFrom')::date>p_day)
  and coalesce(active.value->'days' @> jsonb_build_array(extract(dow from p_day)::integer),false);
 if scheduled_count=0 then return null; end if;
 return completed_count::numeric*100/scheduled_count;
end;
$$;
revoke all on function minha_rotina_private.routine_day_completion(jsonb,date) from public,anon,authenticated;

create or replace function public.read_friend_stats(p_friend_id uuid,p_month date default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 caller uuid:=auth.uid();
 local_today date:=(now() at time zone 'America/Sao_Paulo')::date;
 month_start date;
 month_end date;
 week_start date;
 routine_payload jsonb;
 first_task_day date;
 day_score numeric;
 week_total numeric:=0;
 week_count integer:=0;
 month_total numeric:=0;
 month_count integer:=0;
 cursor_day date;
 current_run integer:=0;
 current_streak integer:=0;
 best_streak integer:=0;
 today_seconds bigint:=0;
 week_seconds bigint:=0;
 month_seconds bigint:=0;
 all_time_seconds bigint:=0;
 monthly_overview jsonb:='[]'::jsonb;
begin
 if caller is null then raise exception 'Login required' using errcode='42501'; end if;
 if p_friend_id is null or p_friend_id=caller then raise exception 'Invalid friend' using errcode='22023'; end if;
 if not exists(
  select 1 from public.friend_links
  where user_a=least(caller,p_friend_id) and user_b=greatest(caller,p_friend_id) and status='accepted'
 ) then raise exception 'Friendship required' using errcode='42501'; end if;
 month_start:=date_trunc('month',coalesce(p_month,local_today)::timestamp)::date;
 month_end:=(month_start+interval '1 month')::date;
 week_start:=(local_today-(extract(isodow from local_today)::integer-1));
 select payload into routine_payload from public.routine_state where user_id=p_friend_id;
 if not found then routine_payload:='{"tasks":[],"done":{}}'::jsonb; end if;

 day_score:=minha_rotina_private.routine_day_completion(routine_payload,local_today);
 for cursor_day in select generate_series(week_start::timestamp,local_today::timestamp,interval '1 day')::date loop
  day_score:=minha_rotina_private.routine_day_completion(routine_payload,cursor_day);
  if day_score is not null then week_total:=week_total+day_score;week_count:=week_count+1;end if;
 end loop;
 day_score:=minha_rotina_private.routine_day_completion(routine_payload,local_today);

 for cursor_day in select generate_series(month_start::timestamp,(month_end-1)::timestamp,interval '1 day')::date loop
  day_score:=case when cursor_day<=local_today then minha_rotina_private.routine_day_completion(routine_payload,cursor_day) else null end;
  monthly_overview:=monthly_overview||jsonb_build_array(jsonb_build_object('date',cursor_day,'completion',day_score));
  if day_score is not null then month_total:=month_total+day_score;month_count:=month_count+1;end if;
 end loop;

 select min((version.value->>'from')::date) into first_task_day
 from jsonb_array_elements(coalesce(routine_payload->'tasks','[]'::jsonb)) as task(value)
 cross join lateral jsonb_array_elements(task.value->'versions') as version(value);
 if first_task_day is not null then
  first_task_day:=greatest(first_task_day,(local_today-interval '10 years')::date);
  for cursor_day in select generate_series(first_task_day,local_today,interval '1 day')::date loop
   day_score:=minha_rotina_private.routine_day_completion(routine_payload,cursor_day);
   if day_score is null then continue; end if;
   if day_score=100 then current_run:=current_run+1;best_streak:=greatest(best_streak,current_run);
   else current_run:=0;end if;
  end loop;
  current_streak:=current_run;
 end if;

 select
  coalesce(sum(duration_seconds) filter(where completed_at>=local_today::timestamp at time zone 'America/Sao_Paulo' and completed_at<(local_today+1)::timestamp at time zone 'America/Sao_Paulo'),0),
  coalesce(sum(duration_seconds) filter(where completed_at>=week_start::timestamp at time zone 'America/Sao_Paulo' and completed_at<(week_start+7)::timestamp at time zone 'America/Sao_Paulo'),0),
  coalesce(sum(duration_seconds) filter(where completed_at>=month_start::timestamp at time zone 'America/Sao_Paulo' and completed_at<month_end::timestamp at time zone 'America/Sao_Paulo'),0),
  coalesce(sum(duration_seconds),0)
 into today_seconds,week_seconds,month_seconds,all_time_seconds
 from public.pomodoro_focus_sessions where user_id=p_friend_id;

 return jsonb_build_object(
  'day_completion',minha_rotina_private.routine_day_completion(routine_payload,local_today),
  'week_completion',case when week_count=0 then null else week_total/week_count end,
  'month_completion',case when month_count=0 then null else month_total/month_count end,
  'current_streak',current_streak,
  'best_streak',best_streak,
  'study_seconds',jsonb_build_object(
   'today',today_seconds,'week',week_seconds,'month',month_seconds,'all_time',all_time_seconds
  ),
  'monthly_overview',monthly_overview
 );
end;
$$;
revoke all on function public.read_friend_stats(uuid,date) from public,anon;
grant execute on function public.read_friend_stats(uuid,date) to authenticated;
-- Atualiza o esquema REST para que as funções RPC recém-criadas apareçam no app.
notify pgrst, 'reload schema';
commit;
