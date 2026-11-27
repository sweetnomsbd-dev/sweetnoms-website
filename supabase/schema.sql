-- Sweetnoms database setup for Supabase (free tier).
-- Paste this whole file into Supabase > SQL Editor > New query, then press Run.
-- Safe to re-run: it drops and recreates policies and functions.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- tables
create table if not exists public.desserts (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  description  text default '',
  category     text not null default 'Cakes',
  price        numeric(10,2) not null check (price >= 0),
  unit         text not null default 'piece',
  image_url    text,
  emoji        text default '🍰',
  is_available boolean not null default true,
  is_featured  boolean not null default false,
  sort_order   int not null default 0,
  created_at   timestamptz not null default now()
);

create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id             uuid primary key default gen_random_uuid(),
  code           text unique not null,
  customer_name  text not null,
  phone          text not null,
  address        text not null,
  area           text not null,
  district       text not null,
  note           text default '',
  delivery_date  date,
  items          jsonb not null,
  subtotal       numeric(10,2) not null,
  delivery_fee   numeric(10,2) not null,
  total          numeric(10,2) not null,
  status         text not null default 'pending'
                 check (status in ('pending','confirmed','preparing','out_for_delivery','delivered','cancelled')),
  admin_note     text default '',
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists orders_created_idx on public.orders (created_at desc);
create index if not exists orders_phone_idx on public.orders (phone, created_at desc);

-- ---------------------------------------------------------------- helpers
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

drop trigger if exists orders_touch on public.orders;
create trigger orders_touch before update on public.orders
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------- row level security
alter table public.desserts enable row level security;
alter table public.orders   enable row level security;
alter table public.admins   enable row level security;

drop policy if exists "public reads available desserts" on public.desserts;
create policy "public reads available desserts" on public.desserts
  for select to anon, authenticated using (is_available or public.is_admin());

drop policy if exists "admins manage desserts" on public.desserts;
create policy "admins manage desserts" on public.desserts
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Customers never read or write the orders table directly; they go through place_order().
drop policy if exists "admins read orders" on public.orders;
create policy "admins read orders" on public.orders
  for select to authenticated using (public.is_admin());

drop policy if exists "admins update orders" on public.orders;
create policy "admins update orders" on public.orders
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admins delete orders" on public.orders;
create policy "admins delete orders" on public.orders
  for delete to authenticated using (public.is_admin());

drop policy if exists "user sees own admin row" on public.admins;
create policy "user sees own admin row" on public.admins
  for select to authenticated using (user_id = auth.uid());

-- ---------------------------------------------------------------- shop settings (delivery fees)
-- Changed from the admin page (Settings tab). Everyone can read them; only admins can change them.
create table if not exists public.shop_settings (
  id                     int primary key default 1 check (id = 1),
  delivery_inside_dhaka  numeric(10,2) not null default 70  check (delivery_inside_dhaka >= 0),
  delivery_outside_dhaka numeric(10,2) not null default 130 check (delivery_outside_dhaka >= 0),
  updated_at             timestamptz not null default now()
);
insert into public.shop_settings (id) values (1) on conflict (id) do nothing;
alter table public.shop_settings enable row level security;

drop policy if exists "anyone reads shop settings" on public.shop_settings;
create policy "anyone reads shop settings" on public.shop_settings
  for select to anon, authenticated using (true);

drop policy if exists "admins update shop settings" on public.shop_settings;
create policy "admins update shop settings" on public.shop_settings
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------- guest checkout
-- Prices and totals are computed here from the desserts table, so a customer
-- cannot change what they pay by editing the page.
-- Delivery fees come from shop_settings, set in the admin page.
create or replace function public.place_order(
  p_name text, p_phone text, p_address text, p_area text, p_district text,
  p_note text, p_delivery_date date, p_items jsonb
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_phone text;
  v_item jsonb;
  v_d public.desserts%rowtype;
  v_qty int;
  v_items jsonb := '[]'::jsonb;
  v_subtotal numeric := 0;
  v_fee numeric;
  v_code text;
  v_recent int;
begin
  p_name := btrim(coalesce(p_name, ''));
  p_address := btrim(coalesce(p_address, ''));
  p_area := btrim(coalesce(p_area, ''));
  p_district := btrim(coalesce(p_district, ''));
  p_note := left(btrim(coalesce(p_note, '')), 500);

  if length(p_name) < 2 or length(p_name) > 80 then raise exception 'Please enter your name.'; end if;
  if length(p_address) < 5 or length(p_address) > 300 then raise exception 'Please enter your full address.'; end if;
  if length(p_area) < 2 or length(p_area) > 80 then raise exception 'Please enter your area or thana.'; end if;
  if length(p_district) < 2 or length(p_district) > 40 then raise exception 'Please choose your district.'; end if;

  -- Bangladeshi mobile: accept +8801XXXXXXXXX / 8801… / 01…, store as 01XXXXXXXXX
  v_phone := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  if v_phone like '880%' then v_phone := substr(v_phone, 3); end if;
  if v_phone !~ '^01[3-9][0-9]{8}$' then raise exception 'Please enter a valid Bangladeshi mobile number (01XXXXXXXXX).'; end if;

  if p_delivery_date is not null and p_delivery_date < (now() at time zone 'Asia/Dhaka')::date then
    raise exception 'Delivery date cannot be in the past.';
  end if;

  -- simple spam guard: at most 5 orders per phone per hour
  select count(*) into v_recent from public.orders
   where phone = v_phone and created_at > now() - interval '1 hour';
  if v_recent >= 5 then raise exception 'Too many orders from this number. Please call us instead.'; end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Your box is empty.';
  end if;
  if jsonb_array_length(p_items) > 30 then raise exception 'Too many different items.'; end if;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item->>'qty')::int;
    if v_qty is null or v_qty < 1 or v_qty > 50 then raise exception 'Invalid quantity.'; end if;
    select * into v_d from public.desserts where id = (v_item->>'id')::uuid and is_available;
    if not found then raise exception 'One of the desserts in your box is no longer available. Please refresh.'; end if;
    v_items := v_items || jsonb_build_object(
      'id', v_d.id, 'name', v_d.name, 'unit', v_d.unit,
      'price', v_d.price, 'qty', v_qty, 'line_total', v_d.price * v_qty);
    v_subtotal := v_subtotal + v_d.price * v_qty;
  end loop;

  select case when lower(p_district) = 'dhaka' then delivery_inside_dhaka else delivery_outside_dhaka end
    into v_fee from public.shop_settings where id = 1;
  v_fee := coalesce(v_fee, case when lower(p_district) = 'dhaka' then 70 else 130 end);

  loop
    v_code := 'SN-' || to_char(now() at time zone 'Asia/Dhaka', 'YYMMDD') || '-' ||
              upper(substr(md5(random()::text || clock_timestamp()::text), 1, 4));
    exit when not exists (select 1 from public.orders where code = v_code);
  end loop;

  insert into public.orders (code, customer_name, phone, address, area, district, note,
                             delivery_date, items, subtotal, delivery_fee, total)
  values (v_code, p_name, v_phone, p_address, p_area, p_district, p_note,
          p_delivery_date, v_items, v_subtotal, v_fee, v_subtotal + v_fee);

  return jsonb_build_object('code', v_code, 'subtotal', v_subtotal,
                            'delivery_fee', v_fee, 'total', v_subtotal + v_fee);
end $$;

revoke all on function public.place_order(text,text,text,text,text,text,date,jsonb) from public;
grant execute on function public.place_order(text,text,text,text,text,text,date,jsonb) to anon, authenticated;

-- ---------------------------------------------------------------- image storage
insert into storage.buckets (id, name, public)
values ('dessert-images', 'dessert-images', true)
on conflict (id) do nothing;

drop policy if exists "admins upload dessert images" on storage.objects;
create policy "admins upload dessert images" on storage.objects
  for insert to authenticated with check (bucket_id = 'dessert-images' and public.is_admin());

drop policy if exists "admins change dessert images" on storage.objects;
create policy "admins change dessert images" on storage.objects
  for update to authenticated using (bucket_id = 'dessert-images' and public.is_admin());

drop policy if exists "admins delete dessert images" on storage.objects;
create policy "admins delete dessert images" on storage.objects
  for delete to authenticated using (bucket_id = 'dessert-images' and public.is_admin());

-- ---------------------------------------------------------------- starter menu (only if empty)
insert into public.desserts (name, description, category, price, unit, emoji, is_featured, sort_order)
select * from (values
  ('Belgian Chocolate Cake', 'Three layers of moist chocolate sponge with dark ganache.', 'Cakes', 1450, '1 lb', '🎂', true, 1),
  ('Red Velvet Cake', 'Soft red velvet with cream cheese frosting.', 'Cakes', 1550, '1 lb', '🍰', true, 2),
  ('New York Cheesecake', 'Baked cheesecake on a buttery biscuit base.', 'Cheesecakes', 380, 'slice', '🧀', false, 3),
  ('Blueberry Cheesecake', 'Creamy cheesecake topped with blueberry compote.', 'Cheesecakes', 420, 'slice', '🫐', true, 4),
  ('Fudge Brownies', 'Dense, gooey brownies with walnuts.', 'Brownies', 650, 'box of 6', '🍫', false, 5),
  ('Assorted Cupcakes', 'Vanilla, chocolate and strawberry cupcakes.', 'Cupcakes', 720, 'box of 6', '🧁', false, 6),
  ('Mishti Doi Cheesecake', 'Our twist on a classic: mishti doi baked into a silky cheesecake.', 'Cheesecakes', 450, 'slice', '🍮', true, 7),
  ('Tiramisu Jar', 'Coffee-soaked ladyfingers with mascarpone cream.', 'Jars', 350, 'jar', '☕', false, 8)
) as seed(name, description, category, price, unit, emoji, is_featured, sort_order)
where not exists (select 1 from public.desserts);

-- ---------------------------------------------------------------- make yourself admin
-- 1. Supabase > Authentication > Users > Add user (email + password, tick "auto confirm").
-- 2. Then run this line with your email:
--    insert into public.admins (user_id) select id from auth.users where email = 'you@example.com';

-- ================================================================ new-order alerts
-- Sends you a WhatsApp message (free, via CallMeBot) and/or an SMS (paid, through any Bangladeshi
-- SMS gateway with an HTTP API) the moment an order is placed. Fill the settings in
-- the admin page under "Alerts". Secrets stay in the database: customers can't read them.
create extension if not exists pg_net;

create table if not exists public.notify_settings (
  id                 int primary key default 1 check (id = 1),
  sms_url            text default '',
  sms_params         jsonb default '{}'::jsonb,
  sms_to             text default '',
  updated_at         timestamptz default now()
);
alter table public.notify_settings enable row level security;  -- no policies: only the functions below can touch it
insert into public.notify_settings (id) values (1) on conflict (id) do nothing;
alter table public.notify_settings add column if not exists whatsapp_phone  text default '';
alter table public.notify_settings add column if not exists whatsapp_apikey text default '';

create or replace function public.send_admin_alert(p_long text, p_short text)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare s public.notify_settings%rowtype; v_params jsonb;
begin
  select * into s from public.notify_settings where id = 1;
  -- WhatsApp to your own number through CallMeBot (free for personal use)
  if coalesce(s.whatsapp_phone, '') <> '' and coalesce(s.whatsapp_apikey, '') <> '' then
    perform net.http_get(
      url := 'https://api.callmebot.com/whatsapp.php',
      params := jsonb_build_object('phone', s.whatsapp_phone, 'text', p_long, 'apikey', s.whatsapp_apikey));
  end if;
  if coalesce(s.sms_url, '') <> '' and coalesce(s.sms_to, '') <> '' then
    -- replace {to} and {message} inside the gateway's parameters; pg_net URL-encodes them
    select coalesce(jsonb_object_agg(key, replace(replace(value, '{to}', s.sms_to), '{message}', p_short)), '{}'::jsonb)
      into v_params from jsonb_each_text(coalesce(s.sms_params, '{}'::jsonb));
    perform net.http_get(url := s.sms_url, params := v_params);
  end if;
end $$;
revoke all on function public.send_admin_alert(text, text) from public, anon, authenticated;

create or replace function public.notify_new_order()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_items text;
begin
  select string_agg((i->>'qty') || ' x ' || (i->>'name'), ', ') into v_items from jsonb_array_elements(new.items) i;
  perform public.send_admin_alert(
    '🧁 New Sweetnoms order ' || new.code || E'\n' ||
    new.customer_name || ' · ' || new.phone || E'\n' ||
    new.address || ', ' || new.area || ', ' || new.district || E'\n' ||
    v_items || E'\n' ||
    'Total: Tk ' || trim_scale(new.total) || ' (cash)' ||
    case when coalesce(new.delivery_date::text, '') <> '' then E'\nDeliver on: ' || new.delivery_date else '' end ||
    case when coalesce(new.note, '') <> '' then E'\nNote: ' || new.note else '' end,
    -- short plain-English SMS (Bangla/emoji SMS costs more per message)
    'Sweetnoms order ' || new.code || ': ' || left(new.customer_name, 30) || ' ' || new.phone ||
    ', ' || left(new.area, 25) || ', Tk ' || trim_scale(new.total));
  return new;
exception when others then
  return new;  -- an alert problem must never block a customer's order
end $$;

drop trigger if exists orders_notify on public.orders;
create trigger orders_notify after insert on public.orders
  for each row execute function public.notify_new_order();

-- admin page reads/saves settings through these (admins only)
create or replace function public.get_notify_settings()
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.notify_settings%rowtype;
begin
  if not public.is_admin() then raise exception 'Not allowed'; end if;
  select * into s from public.notify_settings where id = 1;
  return jsonb_build_object(
    'whatsapp_phone', s.whatsapp_phone, 'whatsapp_apikey', s.whatsapp_apikey,
    'sms_url', s.sms_url, 'sms_params', s.sms_params, 'sms_to', s.sms_to);
end $$;

create or replace function public.save_notify_settings(p jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Not allowed'; end if;
  update public.notify_settings set
    whatsapp_phone     = btrim(coalesce(p->>'whatsapp_phone', '')),
    whatsapp_apikey    = btrim(coalesce(p->>'whatsapp_apikey', '')),
    sms_url            = btrim(coalesce(p->>'sms_url', '')),
    sms_params         = coalesce(p->'sms_params', '{}'::jsonb),
    sms_to             = btrim(coalesce(p->>'sms_to', '')),
    updated_at         = now()
  where id = 1;
end $$;

create or replace function public.test_notify()
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Not allowed'; end if;
  perform public.send_admin_alert('🧁 Sweetnoms test alert: new-order notifications are working.',
                                  'Sweetnoms test: order alerts are working.');
end $$;

revoke all on function public.get_notify_settings() from public, anon;
revoke all on function public.save_notify_settings(jsonb) from public, anon;
revoke all on function public.test_notify() from public, anon;
grant execute on function public.get_notify_settings() to authenticated;
grant execute on function public.save_notify_settings(jsonb) to authenticated;
grant execute on function public.test_notify() to authenticated;
