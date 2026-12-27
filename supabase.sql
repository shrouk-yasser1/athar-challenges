-- أثر: إعداد قاعدة البيانات وقواعد الحماية
-- يُنسخ الملف كاملًا إلى Supabase ← SQL Editor ثم Run. تشغيله مرة أخرى آمن ولا يمسح شيئًا.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ───────── الجداول ─────────

-- توحيد الحروف وحذف التشكيل حتى يجد البحث «الملك» و«المُلك»
create or replace function public.normalize_arabic(value text)
returns text language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(
    translate(
      regexp_replace(lower(coalesce(value, '')), '[\u064B-\u065F\u0670\u0640]', '', 'g'),
      'أإآٱىة', 'اااايه'),
    '\s+', ' ', 'g'));
$$;

create table if not exists public.items (
  id text primary key,
  type text not null check (type in ('wird', 'challenge')),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  details text not null default '' check (char_length(details) <= 3000),
  body text not null default '' check (char_length(body) <= 10000),
  link text not null default '' check (link = '' or link ~ '^https://.+'),
  source text not null default '' check (char_length(source) <= 500),
  start_date date not null,
  end_date date not null,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search_text text generated always as
    (public.normalize_arabic(title || ' ' || details || ' ' || source)) stored,
  check (end_date >= start_date and end_date - start_date < 180),
  check (
    (type = 'wird' and id = 'wird-' || lpad(extract(year from start_date)::text, 4, '0')
      || '-' || lpad(extract(month from start_date)::text, 2, '0')
      || '-' || lpad(extract(day from start_date)::text, 2, '0')
      and end_date = start_date)
    or (type = 'challenge' and id ~ '^c[0-9]{3,}$')
  )
);
create index if not exists items_end_date on public.items (end_date desc, id desc);
create index if not exists items_start_date on public.items (start_date desc, id desc);

-- إتمام واحد لكل زائر في كل عنصر: المفتاح يجمع رقم العنصر و uid الزائر
create table if not exists public.completions (
  item_id text not null references public.items (id),
  user_id uuid not null,
  completed_at timestamptz not null default now(),
  primary key (item_id, user_id)
);

create table if not exists public.counters (
  item_id text primary key references public.items (id),
  total integer not null check (total >= 1)
);

-- حساب الإدارة: جدول داخلي لا يصل إليه الموقع
create table if not exists private.admins (
  user_id uuid primary key
);

-- ───────── دوال مساعدة ─────────

create or replace function public.cairo_today()
returns date language sql stable set search_path = '' as $$
  select (now() at time zone 'Africa/Cairo')::date;
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.admins a where a.user_id = auth.uid());
$$;

-- رقم العنصر ونوعه وتاريخ إنشائه لا تتغير بعد الإضافة
create or replace function private.protect_item()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.id <> old.id or new.type <> old.type then
      raise exception 'id and type cannot change';
    end if;
    new.created_at := old.created_at;
  else
    new.created_at := now();
  end if;
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists protect_item on public.items;
create trigger protect_item before insert or update on public.items
  for each row execute function private.protect_item();

-- ───────── تسجيل الإتمام ─────────
-- الطريق الوحيد لتسجيل إتمام أو زيادة عدّاد. الإتمام والزيادة يُحفظان معًا أو لا يُحفظ أي منهما.
create or replace function public.complete_item(p_item_id text)
returns json language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_total integer;
  v_new boolean;
begin
  if v_user is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is not true then
    raise exception 'visitors_only' using errcode = '42501';
  end if;

  perform 1 from public.items i
    where i.id = p_item_id and not i.hidden and i.start_date <= public.cairo_today();
  if not found then
    raise exception 'item_not_open' using errcode = 'P0001';
  end if;

  insert into public.completions (item_id, user_id)
    values (p_item_id, v_user)
    on conflict do nothing;
  v_new := found;

  if v_new then
    insert into public.counters as c (item_id, total) values (p_item_id, 1)
      on conflict (item_id) do update set total = c.total + 1
      returning c.total into v_total;
  else
    select c.total into v_total from public.counters c where c.item_id = p_item_id;
  end if;

  return json_build_object('counted', v_new, 'total', v_total);
end;
$$;

-- ───────── الصلاحيات: كل شيء مرفوض إلا المذكور هنا ─────────

alter table public.items enable row level security;
alter table public.completions enable row level security;
alter table public.counters enable row level security;
alter table private.admins enable row level security;

revoke all on public.items, public.completions, public.counters from public, anon, authenticated;
revoke all on private.admins from public, anon, authenticated;

grant usage on schema public to anon, authenticated;
grant select on public.items, public.counters to anon, authenticated;
grant insert (id, type, title, details, body, link, source, start_date, end_date, hidden),
      update (title, details, body, link, source, start_date, end_date, hidden)
  on public.items to authenticated;

revoke all on function public.complete_item(text), public.is_admin(),
  public.cairo_today(), public.normalize_arabic(text) from public, anon, authenticated;
grant execute on function public.complete_item(text) to authenticated;
grant execute on function public.is_admin(), public.cairo_today(), public.normalize_arabic(text)
  to anon, authenticated;

-- الزائر يرى الظاهر الذي بدأ موعده بتوقيت القاهرة، والإدارة ترى الكل
drop policy if exists "read items" on public.items;
create policy "read items" on public.items for select to anon, authenticated
  using ((not hidden and start_date <= (select public.cairo_today())) or (select public.is_admin()));

drop policy if exists "admin adds items" on public.items;
create policy "admin adds items" on public.items for insert to authenticated
  with check ((select public.is_admin()));

drop policy if exists "admin edits items" on public.items;
create policy "admin edits items" on public.items for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "read counters" on public.counters;
create policy "read counters" on public.counters for select to anon, authenticated
  using (true);

-- لا توجد صلاحية حذف لأي أحد، ولا صلاحية مباشرة على الإتمامات،
-- ولا تعديل مباشر للعدّادات، حتى لحساب الإدارة.

notify pgrst, 'reload schema';
