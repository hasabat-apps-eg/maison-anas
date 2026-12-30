-- ============================================================
-- Maison ANAS — مخطط قاعدة البيانات وقواعد الأمان
-- نفس مشروع حساباتك (qdckpxjpfcfmneafyads) لكن في schema مستقل: maison
-- مفيش أي لمس لجداول التطبيق التاني (public).
-- ============================================================

create schema if not exists maison;
grant usage on schema maison to anon, authenticated;

-- ---------- الأدمن ----------
create table if not exists maison.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  created_at timestamptz not null default now()
);

create or replace function maison.is_admin() returns boolean
language sql stable security definer set search_path = maison, pg_temp as $$
  select exists (select 1 from maison.admins a where a.user_id = auth.uid());
$$;
grant execute on function maison.is_admin() to anon, authenticated;

-- ---------- المنتجات ----------
create table if not exists maison.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null default 'unisex'
    check (category in ('men','women','unisex','oud','room')),
  price numeric(10,2) check (price is null or price >= 0),
  old_price numeric(10,2) check (old_price is null or old_price >= 0),
  tagline text not null default '',
  description text not null default '',
  notes_top text not null default '',
  notes_heart text not null default '',
  notes_base text not null default '',
  is_hidden boolean not null default false,
  is_sold_out boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists products_category_idx on maison.products(category);

create table if not exists maison.product_sizes (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references maison.products(id) on delete cascade,
  label text not null,
  price numeric(10,2) not null check (price >= 0),
  old_price numeric(10,2) check (old_price is null or old_price >= 0),
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists product_sizes_product_idx on maison.product_sizes(product_id);

create table if not exists maison.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references maison.products(id) on delete cascade,
  path text not null,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists product_images_product_idx on maison.product_images(product_id);

-- ---------- الطلبات ----------
create table if not exists maison.orders (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  customer_name text not null,
  phone text not null,
  address text not null,
  note text not null default '',
  payment_method text not null check (payment_method in ('cod','transfer')),
  total numeric(10,2) not null default 0,
  status text not null default 'new' check (status in ('new','confirmed','shipped','delivered','cancelled')),
  pushed_at timestamptz,
  opened_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists maison.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references maison.orders(id) on delete cascade,
  product_id uuid references maison.products(id) on delete set null,
  product_name text not null,
  size_label text not null default '',
  price numeric(10,2) not null,
  qty int not null check (qty > 0 and qty <= 20)
);
create index if not exists order_items_order_idx on maison.order_items(order_id);

-- ---------- الإعدادات ----------
create table if not exists maison.settings (
  key text primary key,
  value text not null default '',
  updated_at timestamptz not null default now()
);

-- ---------- إشعارات الويب ----------
create table if not exists maison.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  ua text not null default '',
  created_at timestamptz not null default now()
);

-- ---------- RLS ----------
alter table maison.admins             enable row level security;
alter table maison.products           enable row level security;
alter table maison.product_sizes      enable row level security;
alter table maison.product_images     enable row level security;
alter table maison.orders             enable row level security;
alter table maison.order_items        enable row level security;
alter table maison.settings           enable row level security;
alter table maison.push_subscriptions enable row level security;

drop policy if exists admins_read_self on maison.admins;
create policy admins_read_self on maison.admins for select to authenticated using (user_id = auth.uid());

-- المنتجات: الزائر يقرأ المعروض بس
drop policy if exists products_public_read on maison.products;
create policy products_public_read on maison.products for select to anon, authenticated using (is_hidden = false);

drop policy if exists products_admin_read on maison.products;
create policy products_admin_read on maison.products for select to authenticated using (maison.is_admin());

drop policy if exists products_admin_insert on maison.products;
create policy products_admin_insert on maison.products for insert to authenticated with check (maison.is_admin());

drop policy if exists products_admin_update on maison.products;
create policy products_admin_update on maison.products for update to authenticated using (maison.is_admin()) with check (maison.is_admin());

drop policy if exists products_admin_delete on maison.products;
create policy products_admin_delete on maison.products for delete to authenticated using (maison.is_admin());

-- المقاسات
drop policy if exists sizes_public_read on maison.product_sizes;
create policy sizes_public_read on maison.product_sizes for select to anon, authenticated
  using (maison.is_admin() or exists (
    select 1 from maison.products p where p.id = product_id and p.is_hidden = false
  ));

drop policy if exists sizes_admin_write on maison.product_sizes;
create policy sizes_admin_write on maison.product_sizes for all to authenticated
  using (maison.is_admin()) with check (maison.is_admin());

-- الصور
drop policy if exists pi_public_read on maison.product_images;
create policy pi_public_read on maison.product_images for select to anon, authenticated
  using (maison.is_admin() or exists (
    select 1 from maison.products p where p.id = product_id and p.is_hidden = false
  ));

drop policy if exists pi_admin_write on maison.product_images;
create policy pi_admin_write on maison.product_images for all to authenticated
  using (maison.is_admin()) with check (maison.is_admin());

-- الطلبات: الزائر ممنوع تمامًا — بيدخل من place_order بس
drop policy if exists orders_admin_read on maison.orders;
create policy orders_admin_read on maison.orders for select to authenticated using (maison.is_admin());

drop policy if exists orders_admin_update on maison.orders;
create policy orders_admin_update on maison.orders for update to authenticated using (maison.is_admin()) with check (maison.is_admin());

drop policy if exists oi_admin_read on maison.order_items;
create policy oi_admin_read on maison.order_items for select to authenticated using (maison.is_admin());

-- الإعدادات: قراءة عامة (أرقام المتجر اللي بتظهر للزوار) وكتابة للأدمن بس
drop policy if exists settings_public_read on maison.settings;
create policy settings_public_read on maison.settings for select to anon, authenticated using (true);

drop policy if exists settings_admin_write on maison.settings;
create policy settings_admin_write on maison.settings for all to authenticated
  using (maison.is_admin()) with check (maison.is_admin());

-- الإشعارات: الأدمن بس
drop policy if exists push_admin_all on maison.push_subscriptions;
create policy push_admin_all on maison.push_subscriptions for all to authenticated
  using (maison.is_admin()) with check (maison.is_admin());

-- ---------- الصلاحيات ----------
grant select on maison.products to anon, authenticated;
grant select on maison.product_images to anon, authenticated;
grant select on maison.product_sizes to anon, authenticated;
grant select on maison.settings to anon, authenticated;

grant select, insert, update, delete on maison.products to authenticated;
grant select, insert, update, delete on maison.product_images to authenticated;
grant select, insert, update, delete on maison.product_sizes to authenticated;
grant select, insert, update, delete on maison.settings to authenticated;
grant select, insert, update, delete on maison.push_subscriptions to authenticated;
grant select on maison.admins to authenticated;
grant select, update on maison.orders to authenticated;
grant select on maison.order_items to authenticated;

revoke insert, update, delete on maison.orders from anon;
revoke insert, update, delete on maison.order_items from anon;
revoke insert, update, delete on maison.products from anon;
revoke insert, update, delete on maison.product_sizes from anon;
revoke insert, update, delete on maison.product_images from anon;

-- ---------- دالة إنشاء الطلب ----------
create or replace function maison.place_order(
  p_name text,
  p_phone text,
  p_address text,
  p_note text,
  p_payment text,
  p_items jsonb
) returns jsonb
language plpgsql security definer set search_path = maison, pg_temp as $$
declare
  v_total numeric := 0;
  v_code text;
  v_order_id uuid;
  it jsonb;
  v_prod record;
  v_size record;
  v_qty int;
  v_price numeric;
  v_label text;
  v_count int := 0;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'no_items';
  end if;
  if jsonb_array_length(p_items) > 20 then
    raise exception 'too_many_items';
  end if;
  if length(coalesce(btrim(p_name), '')) < 2 or length(p_name) > 80 then
    raise exception 'bad_name';
  end if;
  if length(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')) < 8 then
    raise exception 'bad_phone';
  end if;
  if length(coalesce(btrim(p_address), '')) < 5 or length(p_address) > 400 then
    raise exception 'bad_address';
  end if;
  if coalesce(length(p_note), 0) > 500 then
    raise exception 'bad_note';
  end if;
  if p_payment not in ('cod', 'transfer') then
    raise exception 'bad_payment';
  end if;

  v_code := 'AN-' || to_char(now(), 'YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 5));

  insert into maison.orders (code, customer_name, phone, address, note, payment_method, total)
  values (v_code, btrim(p_name), btrim(p_phone), btrim(p_address), coalesce(p_note, ''), p_payment, 0)
  returning id into v_order_id;

  for it in select * from jsonb_array_elements(p_items) loop
    v_qty := greatest(1, least(20, coalesce((it->>'qty')::int, 1)));
    v_prod := null;
    v_size := null;
    v_label := '';
    begin
      select id, name, price, is_hidden, is_sold_out into v_prod
        from maison.products where id = (it->>'id')::uuid;
    exception when others then
      v_prod := null;
    end;
    if v_prod.id is null or v_prod.is_hidden or v_prod.is_sold_out then
      raise exception 'product_unavailable';
    end if;

    v_price := v_prod.price;

    if coalesce(it->>'size_id', '') <> '' then
      begin
        select label, price into v_size
          from maison.product_sizes
         where id = (it->>'size_id')::uuid and product_id = v_prod.id;
      exception when others then
        v_size := null;
      end;
      if v_size.label is null then
        raise exception 'size_unavailable';
      end if;
      v_price := v_size.price;
      v_label := v_size.label;
    end if;

    if v_price is null then
      raise exception 'price_on_request';
    end if;

    insert into maison.order_items (order_id, product_id, product_name, size_label, price, qty)
    values (v_order_id, v_prod.id, v_prod.name, v_label, v_price, v_qty);
    v_total := v_total + v_price * v_qty;
    v_count := v_count + 1;
  end loop;

  if v_count = 0 then
    raise exception 'no_items';
  end if;

  update maison.orders set total = v_total where id = v_order_id;

  return jsonb_build_object('code', v_code, 'total', v_total);
end $$;

revoke all on function maison.place_order(text, text, text, text, text, jsonb) from public;
grant execute on function maison.place_order(text, text, text, text, text, jsonb) to anon, authenticated;

-- ---------- الصور (Storage bucket مستقل) ----------
insert into storage.buckets (id, name, public)
values ('maison-images', 'maison-images', true)
on conflict (id) do update set public = true;

drop policy if exists maison_img_public_read on storage.objects;
create policy maison_img_public_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'maison-images');

drop policy if exists maison_img_admin_insert on storage.objects;
create policy maison_img_admin_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'maison-images' and maison.is_admin());

drop policy if exists maison_img_admin_update on storage.objects;
create policy maison_img_admin_update on storage.objects for update to authenticated
  using (bucket_id = 'maison-images' and maison.is_admin())
  with check (bucket_id = 'maison-images' and maison.is_admin());

drop policy if exists maison_img_admin_delete on storage.objects;
create policy maison_img_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'maison-images' and maison.is_admin());

-- ---------- الإعدادات الافتراضية ----------
insert into maison.settings (key, value) values
  ('brand_line', 'عطور'),
  ('phone_1', '01129420356'),
  ('phone_2', '01038592588'),
  ('whatsapp', ''),
  ('instapay', ''),
  ('vodafone_cash', ''),
  ('shipping_note', 'التوصيل لكل محافظات مصر'),
  ('category_order', 'men,women,unisex,oud,room')
on conflict (key) do nothing;

create or replace function maison.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

drop trigger if exists products_touch on maison.products;
create trigger products_touch before update on maison.products
  for each row execute function maison.touch_updated_at();

drop trigger if exists settings_touch on maison.settings;
create trigger settings_touch before update on maison.settings
  for each row execute function maison.touch_updated_at();

-- ---------- إشعار ويب عند أي طلب جديد ----------
create extension if not exists pg_net;

create or replace function maison.notify_new_order() returns trigger
language plpgsql security definer set search_path = maison, pg_temp as $$
begin
  perform net.http_post(
    url := 'https://qdckpxjpfcfmneafyads.supabase.co/functions/v1/maison-push',
    headers := jsonb_build_object('Content-Type', 'application/json'),
    body := jsonb_build_object('type', 'INSERT', 'record', to_jsonb(new)),
    timeout_milliseconds := 5000
  );
  return new;
end $$;

drop trigger if exists orders_notify_push on maison.orders;
create trigger orders_notify_push after insert on maison.orders
  for each row execute function maison.notify_new_order();
