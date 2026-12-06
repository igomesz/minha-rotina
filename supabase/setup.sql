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
commit;
