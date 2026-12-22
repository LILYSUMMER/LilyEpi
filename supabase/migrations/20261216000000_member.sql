-- AI 영상 노트: 상품, 주문, 저장한 해결법
-- 금액은 항상 서버(이 파일)에서 정합니다. 브라우저가 보낸 금액은 쓰지 않습니다.

create table public.products (
  id text primary key,
  name text not null,
  price int not null check (price >= 100),
  intro_price int check (intro_price >= 100),
  intro_limit int not null default 0,
  active boolean not null default false
);

insert into public.products (id, name, price, intro_price, intro_limit, active)
values ('review', 'AI 영상 진단 1편', 50000, 30000, 5, true);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete restrict,
  product_id text not null references public.products (id),
  amount int not null,
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed', 'delivered', 'refunded')),
  email text not null,
  video_url text not null,
  audience text not null,
  question text not null,
  policy_agreed_at timestamptz not null default now(),
  payment_key text unique,
  receipt_url text,
  result_url text,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index orders_user_idx on public.orders (user_id, created_at desc);
create index orders_paid_idx on public.orders (product_id, status);

create table public.saved_notes (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  note_id text not null check (note_id ~ '^[a-z0-9-]{1,40}$'),
  created_at timestamptz not null default now(),
  primary key (user_id, note_id)
);

alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.saved_notes enable row level security;

-- 주문은 본인 것만 읽을 수 있고, 브라우저에서 직접 만들거나 고칠 수 없습니다.
create policy "own orders" on public.orders for select to authenticated using (user_id = (select auth.uid()));
create policy "read own notes" on public.saved_notes for select to authenticated using (user_id = (select auth.uid()));
create policy "add own notes" on public.saved_notes for insert to authenticated with check (user_id = (select auth.uid()));
create policy "delete own notes" on public.saved_notes for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.products, public.orders, public.saved_notes from anon, authenticated;
grant select on public.orders to authenticated;
grant select, insert, delete on public.saved_notes to authenticated;
grant all on public.products, public.orders, public.saved_notes to service_role;

-- 지금 가격: 첫 N명까지 할인가, 그다음부터 정가
create function public.current_price(p_product text)
returns int language sql stable security definer set search_path = '' as $$
  select case
    when p.intro_price is not null and (
      select count(*) from public.orders o
      where o.product_id = p.id and o.status in ('paid', 'delivered')
    ) < p.intro_limit then p.intro_price
    else p.price end
  from public.products p where p.id = p_product and p.active
$$;

create function public.create_order(p_product text, p_email text, p_video_url text, p_audience text, p_question text, p_agree boolean)
returns table (order_id uuid, amount int, order_name text)
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_amount int := public.current_price(p_product);
  v_name text;
  v_id uuid;
begin
  if v_user is null then raise exception 'LOGIN_REQUIRED'; end if;
  if v_amount is null then raise exception 'NOT_FOR_SALE'; end if;
  if p_agree is not true then raise exception 'AGREE_REQUIRED'; end if;
  if coalesce(p_email, '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(p_email) > 100 then raise exception 'BAD_EMAIL'; end if;
  if coalesce(p_video_url, '') !~ '^https?://' or length(p_video_url) > 500 then raise exception 'BAD_URL'; end if;
  if length(trim(coalesce(p_audience, ''))) not between 1 and 300 or length(trim(coalesce(p_question, ''))) not between 1 and 1000 then raise exception 'BAD_TEXT'; end if;
  if (select count(*) from public.orders o where o.user_id = v_user and o.created_at > now() - interval '1 day') >= 20 then raise exception 'TOO_MANY'; end if;

  select p.name into v_name from public.products p where p.id = p_product;
  insert into public.orders as o (user_id, product_id, amount, email, video_url, audience, question)
  values (v_user, p_product, v_amount, p_email, p_video_url, trim(p_audience), trim(p_question))
  returning o.id into v_id;
  return query select v_id, v_amount, v_name;
end $$;

revoke all on function public.current_price(text) from public;
revoke all on function public.create_order(text, text, text, text, text, boolean) from public, anon;
grant execute on function public.current_price(text) to anon, authenticated, service_role;
grant execute on function public.create_order(text, text, text, text, text, boolean) to authenticated;
