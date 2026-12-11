-- Execute in the Supabase SQL Editor. Adds push storage without changing existing data.
begin;

create table if not exists public.push_subscriptions (
 user_id uuid not null references auth.users(id) on delete cascade,
 endpoint text not null unique check(endpoint like 'https://%'),
 p256dh text not null check(length(p256dh)>0),
 auth text not null check(length(auth)>0),
 user_agent text not null default '',
 created_at timestamptz not null default now(),
 last_seen_at timestamptz not null default now()
);

alter table public.push_subscriptions enable row level security;
revoke all on table public.push_subscriptions from public,anon,authenticated;
grant select,insert,update,delete on table public.push_subscriptions to authenticated;

do $$
begin
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='push_subscriptions' and policyname='Read own push subscriptions') then
  create policy "Read own push subscriptions" on public.push_subscriptions for select to authenticated using ((select auth.uid())=user_id);
 end if;
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='push_subscriptions' and policyname='Insert own push subscriptions') then
  create policy "Insert own push subscriptions" on public.push_subscriptions for insert to authenticated with check ((select auth.uid())=user_id);
 end if;
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='push_subscriptions' and policyname='Update own push subscriptions') then
  create policy "Update own push subscriptions" on public.push_subscriptions for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
 end if;
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='push_subscriptions' and policyname='Delete own push subscriptions') then
  create policy "Delete own push subscriptions" on public.push_subscriptions for delete to authenticated using ((select auth.uid())=user_id);
 end if;
end
$$;

create index if not exists push_subscriptions_user_id_idx on public.push_subscriptions(user_id);

create table if not exists public.notification_preferences (
 user_id uuid primary key references auth.users(id) on delete cascade,
 lead_time_minutes integer not null default 15 check(lead_time_minutes in (5,10,15,30)),
 important_labels_enabled boolean not null default true,
 time_zone text not null default 'America/Sao_Paulo',
 updated_at timestamptz not null default now()
);

alter table public.notification_preferences enable row level security;
revoke all on table public.notification_preferences from public,anon,authenticated;
grant select,insert,update on table public.notification_preferences to authenticated;

do $$
begin
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='notification_preferences' and policyname='Read own notification preferences') then
  create policy "Read own notification preferences" on public.notification_preferences for select to authenticated using ((select auth.uid())=user_id);
 end if;
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='notification_preferences' and policyname='Insert own notification preferences') then
  create policy "Insert own notification preferences" on public.notification_preferences for insert to authenticated with check ((select auth.uid())=user_id);
 end if;
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='notification_preferences' and policyname='Update own notification preferences') then
  create policy "Update own notification preferences" on public.notification_preferences for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
 end if;
end
$$;

create table if not exists public.notification_log (
 user_id uuid not null references auth.users(id) on delete cascade,
 dedupe_key text not null check(length(dedupe_key) between 1 and 300),
 sent_at timestamptz not null default now(),
 primary key(user_id,dedupe_key)
);

alter table public.notification_log enable row level security;
revoke all on table public.notification_log from public,anon,authenticated;
grant all on table public.notification_log to service_role;

notify pgrst, 'reload schema';
commit;
