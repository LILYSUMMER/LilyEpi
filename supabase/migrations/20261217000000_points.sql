-- 포인트, 실패 기록, 자료실
-- 포인트는 활동으로만 쌓입니다. 팔거나 현금으로 바꾸지 않습니다.

create table public.points (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  delta int not null check (delta <> 0),
  reason text not null check (reason in ('mission', 'log', 'buy', 'admin')),
  ref text not null,
  created_at timestamptz not null default now(),
  unique (user_id, reason, ref)
);

create table public.failure_logs (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  wanted text not null check (length(wanted) between 2 and 500),
  got text not null check (length(got) between 2 and 500),
  tool text not null check (length(tool) between 1 and 100),
  tries int not null check (tries between 1 and 200),
  changed text not null check (length(changed) between 2 and 500),
  share_ok boolean not null default false,
  created_at timestamptz not null default now()
);
create index failure_logs_user_idx on public.failure_logs (user_id, created_at desc);

create table public.materials (
  id text primary key,
  title text not null,
  price int not null check (price > 0),
  file_path text not null,
  active boolean not null default false
);
insert into public.materials (id, title, price, file_path, active)
values ('shots30', '바로 쓰는 컷 문장 30개', 300, 'shots30.pdf', true);

alter table public.points enable row level security;
alter table public.failure_logs enable row level security;
alter table public.materials enable row level security;
create policy "own points" on public.points for select to authenticated using (user_id = (select auth.uid()));
create policy "own logs" on public.failure_logs for select to authenticated using (user_id = (select auth.uid()));
create policy "active materials" on public.materials for select to authenticated using (active);

revoke all on public.points, public.failure_logs, public.materials from anon, authenticated;
grant select on public.points, public.failure_logs, public.materials to authenticated;
grant all on public.points, public.failure_logs, public.materials to service_role;

-- 미션 하루 완료: 날마다 한 번만 50P
create function public.complete_day(p_day int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'LOGIN_REQUIRED'; end if;
  if p_day is null or p_day not between 1 and 7 then raise exception 'BAD_DAY'; end if;
  insert into public.points (user_id, delta, reason, ref) values (auth.uid(), 50, 'mission', p_day::text)
  on conflict do nothing;
end $$;

-- 실패 기록: 하루 10개까지, 포인트는 한국 날짜로 하루 한 번만 100P
create function public.add_log(p_wanted text, p_got text, p_tool text, p_tries int, p_changed text, p_share boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid(); v_rows int;
begin
  if v_user is null then raise exception 'LOGIN_REQUIRED'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 0));
  if (select count(*) from public.failure_logs f where f.user_id = v_user and f.created_at > now() - interval '1 day') >= 10 then raise exception 'TOO_MANY'; end if;
  insert into public.failure_logs (user_id, wanted, got, tool, tries, changed, share_ok)
  values (v_user, trim(p_wanted), trim(p_got), trim(p_tool), p_tries, trim(p_changed), coalesce(p_share, false));
  insert into public.points (user_id, delta, reason, ref)
  values (v_user, 100, 'log', to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM-DD')) on conflict do nothing;
  get diagnostics v_rows = row_count;
  return v_rows > 0;
end $$;

-- 자료 받기: 같은 자료는 한 번만 차감, 동시에 눌러도 잔액보다 많이 쓸 수 없음
create function public.buy_material(p_id text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid(); v_price int;
begin
  if v_user is null then raise exception 'LOGIN_REQUIRED'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 0));
  if exists (select 1 from public.points p where p.user_id = v_user and p.reason = 'buy' and p.ref = p_id) then return; end if;
  select m.price into v_price from public.materials m where m.id = p_id and m.active;
  if v_price is null then raise exception 'NOT_FOR_SALE'; end if;
  if (select coalesce(sum(p.delta), 0) from public.points p where p.user_id = v_user) < v_price then raise exception 'NOT_ENOUGH'; end if;
  insert into public.points (user_id, delta, reason, ref) values (v_user, -v_price, 'buy', p_id);
end $$;

revoke all on function public.complete_day(int), public.add_log(text, text, text, int, text, boolean), public.buy_material(text) from public, anon;
grant execute on function public.complete_day(int), public.add_log(text, text, text, int, text, boolean), public.buy_material(text) to authenticated;

-- 파일은 비공개 보관함에 두고, 포인트로 받은 사람만 열 수 있습니다.
insert into storage.buckets (id, name, public) values ('materials', 'materials', false) on conflict (id) do nothing;
create policy "bought materials" on storage.objects for select to authenticated using (
  bucket_id = 'materials' and exists (
    select 1 from public.points p join public.materials m on m.id = p.ref
    where p.user_id = (select auth.uid()) and p.reason = 'buy' and m.file_path = storage.objects.name
  )
);
