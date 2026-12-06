-- Stasa Magacin: šema baze za Shop Novi Sad (Supabase / Postgres).
-- Ovo je ono što je primenjeno na projekat stasa-magacin (migracije shop_ns_schema + ns_save_item_client_id).

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin','ns')),
  name text not null default ''
);

create table public.ns_items (
  id uuid primary key default gen_random_uuid(),
  product_ref text unique,              -- id proizvoda u Stašinom programu (npr. p123), null za artikle koje je dodala Danijela
  name text not null check (length(trim(name)) > 0),
  sku text not null default '',
  cat text not null default '',
  qty integer not null default 0 check (qty >= 0),
  price numeric(12,2) not null default 0 check (price >= 0),  -- prodajna cena (din.)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);

create table public.ns_log (
  id bigint generated always as identity primary key,
  op_id uuid unique,
  item_id uuid references public.ns_items(id) on delete set null,
  name text not null,
  kind text not null check (kind in ('adjust','set','new','delete','move_in','move_out','price','edit')),
  qty_from integer,
  qty_to integer,
  price numeric(12,2),
  note text not null default '',
  at timestamptz not null default now(),
  by_user uuid references auth.users(id),
  by_name text not null default ''
);
create index ns_log_at_idx on public.ns_log (at desc);
create index ns_log_item_idx on public.ns_log (item_id);

create function public.my_role() returns text
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where user_id = auth.uid()
$$;
revoke execute on function public.my_role() from public, anon;
grant execute on function public.my_role() to authenticated;

alter table public.profiles enable row level security;
alter table public.ns_items enable row level security;
alter table public.ns_log enable row level security;

create policy "own profile" on public.profiles for select to authenticated
  using (user_id = (select auth.uid()));
create policy "team reads items" on public.ns_items for select to authenticated
  using ((select public.my_role()) in ('admin','ns'));
create policy "team reads log" on public.ns_log for select to authenticated
  using ((select public.my_role()) in ('admin','ns'));

create function public._ns_guard() returns text
language plpgsql stable security definer set search_path = '' as $$
declare r text; n text;
begin
  select role, name into r, n from public.profiles where user_id = auth.uid();
  if r is null or r not in ('admin','ns') then
    raise exception 'Nalog nema pristup Shop NS' using errcode = '42501';
  end if;
  return coalesce(nullif(n,''), r);
end $$;
revoke execute on function public._ns_guard() from public, anon, authenticated;

create function public.ns_adjust(p_item uuid, p_delta integer, p_op uuid, p_kind text default 'adjust', p_note text default '')
returns public.ns_items
language plpgsql security definer set search_path = '' as $$
declare who text; it public.ns_items; old_qty integer;
begin
  who := public._ns_guard();
  if p_kind not in ('adjust','move_in','move_out') then raise exception 'Nepoznata vrsta promene'; end if;
  if p_op is not null and exists (select 1 from public.ns_log where op_id = p_op) then
    select * into it from public.ns_items where id = p_item; return it;
  end if;
  select qty into old_qty from public.ns_items where id = p_item for update;
  if not found then raise exception 'Artikal ne postoji' using errcode = 'P0002'; end if;
  update public.ns_items set qty = greatest(0, qty + p_delta), updated_at = now(), updated_by = auth.uid()
    where id = p_item returning * into it;
  insert into public.ns_log (op_id, item_id, name, kind, qty_from, qty_to, price, note, by_user, by_name)
    values (p_op, it.id, it.name, p_kind, old_qty, it.qty, it.price, coalesce(p_note,''), auth.uid(), who);
  return it;
end $$;

create function public.ns_set(p_item uuid, p_qty integer, p_op uuid, p_note text default '')
returns public.ns_items
language plpgsql security definer set search_path = '' as $$
declare who text; it public.ns_items; old_qty integer;
begin
  who := public._ns_guard();
  if p_qty < 0 then raise exception 'Količina ne može biti negativna'; end if;
  if p_op is not null and exists (select 1 from public.ns_log where op_id = p_op) then
    select * into it from public.ns_items where id = p_item; return it;
  end if;
  select qty into old_qty from public.ns_items where id = p_item for update;
  if not found then raise exception 'Artikal ne postoji' using errcode = 'P0002'; end if;
  update public.ns_items set qty = p_qty, updated_at = now(), updated_by = auth.uid()
    where id = p_item returning * into it;
  if old_qty <> p_qty then
    insert into public.ns_log (op_id, item_id, name, kind, qty_from, qty_to, price, note, by_user, by_name)
      values (p_op, it.id, it.name, 'set', old_qty, p_qty, it.price, coalesce(p_note,''), auth.uid(), who);
  end if;
  return it;
end $$;

create function public.ns_save_item(p_id uuid, p_product_ref text, p_name text, p_sku text, p_cat text, p_price numeric, p_qty integer, p_op uuid)
returns public.ns_items
language plpgsql security definer set search_path = '' as $$
declare who text; r text; it public.ns_items; old public.ns_items; existing uuid;
begin
  who := public._ns_guard();
  r := public.my_role();
  if coalesce(trim(p_name),'') = '' then raise exception 'Naziv je obavezan'; end if;
  if p_op is not null and exists (select 1 from public.ns_log where op_id = p_op) then
    select * into it from public.ns_items where id = coalesce(p_id, (select item_id from public.ns_log where op_id = p_op)); return it;
  end if;
  if p_product_ref is not null then
    select id into existing from public.ns_items where product_ref = p_product_ref;
    if existing is not null then p_id := existing; end if;
  end if;
  if p_id is not null then
    select * into old from public.ns_items where id = p_id for update;
  end if;
  if old.id is null then
    insert into public.ns_items (id, product_ref, name, sku, cat, price, qty, updated_by)
      values (coalesce(p_id, gen_random_uuid()), p_product_ref, trim(p_name), coalesce(p_sku,''), coalesce(p_cat,''),
              greatest(0, coalesce(p_price,0)), greatest(0, coalesce(p_qty,0)), auth.uid())
      returning * into it;
    insert into public.ns_log (op_id, item_id, name, kind, qty_from, qty_to, price, by_user, by_name)
      values (p_op, it.id, it.name, 'new', null, it.qty, it.price, auth.uid(), who);
  else
    update public.ns_items set
        name = trim(p_name), sku = coalesce(p_sku,''), cat = coalesce(p_cat,''),
        price = case when r = 'admin' then greatest(0, coalesce(p_price, old.price)) else old.price end,
        product_ref = coalesce(old.product_ref, p_product_ref),
        updated_at = now(), updated_by = auth.uid()
      where id = old.id returning * into it;
    if it.price <> old.price then
      insert into public.ns_log (op_id, item_id, name, kind, qty_from, qty_to, price, note, by_user, by_name)
        values (p_op, it.id, it.name, 'price', it.qty, it.qty, it.price, 'Cena ' || old.price || ' → ' || it.price, auth.uid(), who);
    elsif it.name <> old.name or it.sku <> old.sku or it.cat <> old.cat then
      insert into public.ns_log (op_id, item_id, name, kind, qty_from, qty_to, price, by_user, by_name)
        values (p_op, it.id, it.name, 'edit', it.qty, it.qty, it.price, auth.uid(), who);
    end if;
  end if;
  return it;
end $$;

create function public.ns_delete_item(p_id uuid, p_op uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare who text; old public.ns_items;
begin
  who := public._ns_guard();
  if public.my_role() <> 'admin' then raise exception 'Samo Staša može da briše artikle' using errcode = '42501'; end if;
  if p_op is not null and exists (select 1 from public.ns_log where op_id = p_op) then return; end if;
  select * into old from public.ns_items where id = p_id;
  if not found then return; end if;
  insert into public.ns_log (op_id, item_id, name, kind, qty_from, qty_to, price, by_user, by_name)
    values (p_op, null, old.name, 'delete', old.qty, 0, old.price, auth.uid(), who);
  delete from public.ns_items where id = p_id;
end $$;

revoke execute on function public.ns_adjust(uuid,integer,uuid,text,text) from public, anon;
revoke execute on function public.ns_set(uuid,integer,uuid,text) from public, anon;
revoke execute on function public.ns_save_item(uuid,text,text,text,text,numeric,integer,uuid) from public, anon;
revoke execute on function public.ns_delete_item(uuid,uuid) from public, anon;
grant execute on function public.ns_adjust(uuid,integer,uuid,text,text) to authenticated;
grant execute on function public.ns_set(uuid,integer,uuid,text) to authenticated;
grant execute on function public.ns_save_item(uuid,text,text,text,text,numeric,integer,uuid) to authenticated;
grant execute on function public.ns_delete_item(uuid,uuid) to authenticated;

alter publication supabase_realtime add table public.ns_items, public.ns_log;

-- ===== Uvoz sa sajta stasa.rs (migracija site_sync) =====
-- Uloga 'site' = nalog sajt@magacin.local, koji koristi sajt/stasa-sync.php. Sme samo da pozove site_push.
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('admin','ns','site'));

create table public.site_products (
  wc_id integer primary key, parent_id integer, name text not null, sku text not null default '',
  cat text not null default '', status text not null default '', managed boolean not null default false,
  qty integer, stock_status text not null default '', price numeric(12,2), regular_price numeric(12,2),
  seen_at timestamptz not null default now()
);
create table public.site_runs (
  id bigint generated always as identity primary key, at timestamptz not null default now(),
  products integer not null, managed integer not null, source text not null default ''
);
alter table public.site_products enable row level security;
alter table public.site_runs enable row level security;
create policy "admin reads site products" on public.site_products for select to authenticated using ((select public.my_role()) = 'admin');
create policy "admin reads site runs" on public.site_runs for select to authenticated using ((select public.my_role()) = 'admin');
-- site_push(p_rows jsonb, p_source text): zamenjuje ceo spisak u jednoj transakciji i upisuje red u site_runs.
-- Pun tekst funkcije: migracija site_sync u Supabase projektu.
