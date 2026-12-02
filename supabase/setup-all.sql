-- My Recipe Book – full database setup for a NEW Supabase project.
-- Paste this whole file into Supabase → SQL Editor → Run. Safe to run more than once.
-- Generated from supabase/migrations/0001..0003 (keep those as the source of truth).

-- ===================== 0001_init.sql =====================
-- My Recipe Book – Supabase schema
-- Run this once in the Supabase SQL editor (or with `supabase db push`).
--
-- Security model: the app talks to Supabase only from the Next.js server, using the
-- service-role key. Row Level Security is enabled on every table with NO policies,
-- so the public anon key cannot read or write anything.

create extension if not exists "pgcrypto";

-- ---------- tables ----------

create table if not exists public.recipes (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) > 0),
  description text not null default '',
  image_url text,
  preparation_time integer check (preparation_time is null or preparation_time >= 0),
  cooking_time integer check (cooking_time is null or cooking_time >= 0),
  servings integer check (servings is null or servings > 0),
  notes text not null default '',
  is_favorite boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists recipes_created_at_idx on public.recipes (created_at desc);
create index if not exists recipes_favorite_idx on public.recipes (is_favorite) where is_favorite;

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) > 0),
  group_name text not null,
  icon text not null default 'utensils',
  is_default boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (group_name, name)
);

-- Many-to-many: one recipe row, linked to any number of categories. The composite
-- primary key makes duplicate links impossible.
create table if not exists public.recipe_categories (
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  primary key (recipe_id, category_id)
);
create index if not exists recipe_categories_category_idx on public.recipe_categories (category_id);

create table if not exists public.ingredients (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  name text not null,
  quantity text not null default '',
  unit text not null default '',
  sort_order integer not null default 0
);
create index if not exists ingredients_recipe_idx on public.ingredients (recipe_id, sort_order);

create table if not exists public.preparation_steps (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  description text not null,
  sort_order integer not null default 0
);
create index if not exists steps_recipe_idx on public.preparation_steps (recipe_id, sort_order);

create or replace view public.categories_with_count
with (security_invoker = true) as
  select c.*, (select count(*) from public.recipe_categories rc where rc.category_id = c.id)::int as recipe_count
  from public.categories c;

-- ---------- row level security (no policies = no access for anon/authenticated) ----------

alter table public.recipes enable row level security;
alter table public.categories enable row level security;
alter table public.recipe_categories enable row level security;
alter table public.ingredients enable row level security;
alter table public.preparation_steps enable row level security;

-- ---------- atomic save ----------

-- Creates or updates a recipe together with its categories, ingredients and steps in one transaction.
create or replace function public.save_recipe(
  p_id uuid,
  p_data jsonb,
  p_is_new boolean,
  p_created_at timestamptz default null
) returns uuid
language plpgsql
set search_path = public
as $$
begin
  if p_is_new then
    insert into recipes (id, title, description, image_url, preparation_time, cooking_time, servings,
                         notes, is_favorite, created_at, updated_at)
    values (p_id, p_data->>'title', coalesce(p_data->>'description', ''), p_data->>'imageUrl',
            (p_data->>'preparationTime')::int, (p_data->>'cookingTime')::int, (p_data->>'servings')::int,
            coalesce(p_data->>'notes', ''), coalesce((p_data->>'isFavorite')::boolean, false),
            coalesce(p_created_at, now()), now());
  else
    update recipes set
      title = p_data->>'title',
      description = coalesce(p_data->>'description', ''),
      image_url = p_data->>'imageUrl',
      preparation_time = (p_data->>'preparationTime')::int,
      cooking_time = (p_data->>'cookingTime')::int,
      servings = (p_data->>'servings')::int,
      notes = coalesce(p_data->>'notes', ''),
      is_favorite = coalesce((p_data->>'isFavorite')::boolean, false),
      updated_at = now()
    where id = p_id;
    if not found then
      raise exception 'recipe_not_found';
    end if;
  end if;

  delete from recipe_categories where recipe_id = p_id;
  delete from ingredients where recipe_id = p_id;
  delete from preparation_steps where recipe_id = p_id;

  insert into recipe_categories (recipe_id, category_id)
  select distinct p_id, c.id
  from jsonb_array_elements_text(coalesce(p_data->'categoryIds', '[]'::jsonb)) as x(cid)
  join categories c on c.id::text = x.cid
  on conflict do nothing;

  insert into ingredients (recipe_id, name, quantity, unit, sort_order)
  select p_id, e->>'name', coalesce(e->>'quantity', ''), coalesce(e->>'unit', ''), (ord - 1)::int
  from jsonb_array_elements(coalesce(p_data->'ingredients', '[]'::jsonb)) with ordinality as t(e, ord);

  insert into preparation_steps (recipe_id, description, sort_order)
  select p_id, e->>'description', (ord - 1)::int
  from jsonb_array_elements(coalesce(p_data->'steps', '[]'::jsonb)) with ordinality as t(e, ord);

  return p_id;
end;
$$;

revoke all on function public.save_recipe(uuid, jsonb, boolean, timestamptz) from public, anon, authenticated;

-- ---------- default categories ----------

-- "where not exists" instead of "on conflict": 0003 replaces the (group_name, name) unique constraint,
-- and this file must stay safe to re-run after that.
insert into public.categories (name, group_name, icon, is_default, sort_order)
select v.name, v.group_name, v.icon, true, v.sort_order
from (values
  ('סלטים', 'shabbat', 'salad', 0),
  ('מנות עיקריות', 'shabbat', 'drumstick', 1),
  ('תוספות', 'shabbat', 'wheat', 2),
  ('מנה אחרונה', 'shabbat', 'cake', 3),
  ('ארוחת בוקר', 'weekday', 'coffee', 4),
  ('ארוחת צהריים', 'weekday', 'soup', 5),
  ('ארוחת ערב', 'weekday', 'moon', 6)
) as v(name, group_name, icon, sort_order)
where not exists (select 1 from public.categories c where c.group_name = v.group_name and c.name = v.name);

-- ---------- image storage ----------

-- Public-read bucket: image URLs are unguessable UUIDs; uploads happen only from the server.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recipe-images', 'recipe-images', true, 10485760, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

-- ===================== 0002_source_url.sql =====================
-- My Recipe Book – adds the "source" link for recipes imported from a web page.
-- Run after 0001_init.sql (safe to run more than once).

alter table public.recipes add column if not exists source_url text;

create or replace function public.save_recipe(
  p_id uuid,
  p_data jsonb,
  p_is_new boolean,
  p_created_at timestamptz default null
) returns uuid
language plpgsql
set search_path = public
as $$
begin
  if p_is_new then
    insert into recipes (id, title, description, image_url, preparation_time, cooking_time, servings,
                         notes, source_url, is_favorite, created_at, updated_at)
    values (p_id, p_data->>'title', coalesce(p_data->>'description', ''), p_data->>'imageUrl',
            (p_data->>'preparationTime')::int, (p_data->>'cookingTime')::int, (p_data->>'servings')::int,
            coalesce(p_data->>'notes', ''), nullif(p_data->>'sourceUrl', ''),
            coalesce((p_data->>'isFavorite')::boolean, false),
            coalesce(p_created_at, now()), now());
  else
    update recipes set
      title = p_data->>'title',
      description = coalesce(p_data->>'description', ''),
      image_url = p_data->>'imageUrl',
      preparation_time = (p_data->>'preparationTime')::int,
      cooking_time = (p_data->>'cookingTime')::int,
      servings = (p_data->>'servings')::int,
      notes = coalesce(p_data->>'notes', ''),
      source_url = nullif(p_data->>'sourceUrl', ''),
      is_favorite = coalesce((p_data->>'isFavorite')::boolean, false),
      updated_at = now()
    where id = p_id;
    if not found then
      raise exception 'recipe_not_found';
    end if;
  end if;

  delete from recipe_categories where recipe_id = p_id;
  delete from ingredients where recipe_id = p_id;
  delete from preparation_steps where recipe_id = p_id;

  insert into recipe_categories (recipe_id, category_id)
  select distinct p_id, c.id
  from jsonb_array_elements_text(coalesce(p_data->'categoryIds', '[]'::jsonb)) as x(cid)
  join categories c on c.id::text = x.cid
  on conflict do nothing;

  insert into ingredients (recipe_id, name, quantity, unit, sort_order)
  select p_id, e->>'name', coalesce(e->>'quantity', ''), coalesce(e->>'unit', ''), (ord - 1)::int
  from jsonb_array_elements(coalesce(p_data->'ingredients', '[]'::jsonb)) with ordinality as t(e, ord);

  insert into preparation_steps (recipe_id, description, sort_order)
  select p_id, e->>'description', (ord - 1)::int
  from jsonb_array_elements(coalesce(p_data->'steps', '[]'::jsonb)) with ordinality as t(e, ord);

  return p_id;
end;
$$;

revoke all on function public.save_recipe(uuid, jsonb, boolean, timestamptz) from public, anon, authenticated;

-- ===================== 0003_accounts.sql =====================
-- My Recipe Book – accounts, "המתכונים שלי" vs "מתכונים כלליים", per-user favorites.
-- Run after 0002_source_url.sql (safe to run more than once).
--
-- Login is handled by the app itself (scrypt password hashes + server-side sessions), so Supabase
-- is used only as the database. As before, all tables have RLS on with no policies: only the
-- server (service-role key) can read or write.

create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text not null,
  password_hash text not null,
  admin_code_hash text,
  created_at timestamptz not null default now()
);

create table if not exists public.sessions (
  token_hash text primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists sessions_user_idx on public.sessions (user_id);

alter table public.recipes add column if not exists owner_id uuid references public.users(id) on delete cascade;
alter table public.recipes add column if not exists visibility text not null default 'private';
do $$ begin
  alter table public.recipes add constraint recipes_visibility_check check (visibility in ('private', 'general'));
exception when duplicate_object then null; end $$;
create index if not exists recipes_owner_idx on public.recipes (owner_id);
create index if not exists recipes_visibility_idx on public.recipes (visibility);

-- Categories: owner null = shared (defaults / added by an admin); otherwise a user's own.
alter table public.categories add column if not exists owner_id uuid references public.users(id) on delete cascade;
alter table public.categories drop constraint if exists categories_group_name_name_key;
create unique index if not exists categories_owner_group_name_idx
  on public.categories ((coalesce(owner_id::text, '')), group_name, name);

create table if not exists public.favorites (
  user_id uuid not null references public.users(id) on delete cascade,
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, recipe_id)
);

alter table public.users enable row level security;
alter table public.sessions enable row level security;
alter table public.favorites enable row level security;

-- The first account inherits recipes created before accounts existed, with their favorite marks.
create or replace function public.claim_unowned_recipes(p_user uuid) returns integer
language plpgsql
set search_path = public
as $$
declare
  n integer;
begin
  insert into favorites (user_id, recipe_id)
  select p_user, id from recipes where owner_id is null and is_favorite
  on conflict do nothing;
  update recipes set owner_id = p_user where owner_id is null;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.claim_unowned_recipes(uuid) from public, anon, authenticated;

-- save_recipe now also stores the owner (on create) and the visibility.
create or replace function public.save_recipe(
  p_id uuid,
  p_data jsonb,
  p_is_new boolean,
  p_created_at timestamptz default null
) returns uuid
language plpgsql
set search_path = public
as $$
begin
  if p_is_new then
    insert into recipes (id, owner_id, visibility, title, description, image_url, preparation_time, cooking_time,
                         servings, notes, source_url, created_at, updated_at)
    values (p_id, (p_data->>'ownerId')::uuid, coalesce(p_data->>'visibility', 'private'),
            p_data->>'title', coalesce(p_data->>'description', ''), p_data->>'imageUrl',
            (p_data->>'preparationTime')::int, (p_data->>'cookingTime')::int, (p_data->>'servings')::int,
            coalesce(p_data->>'notes', ''), nullif(p_data->>'sourceUrl', ''),
            coalesce(p_created_at, now()), now());
  else
    update recipes set
      visibility = coalesce(p_data->>'visibility', visibility),
      title = p_data->>'title',
      description = coalesce(p_data->>'description', ''),
      image_url = p_data->>'imageUrl',
      preparation_time = (p_data->>'preparationTime')::int,
      cooking_time = (p_data->>'cookingTime')::int,
      servings = (p_data->>'servings')::int,
      notes = coalesce(p_data->>'notes', ''),
      source_url = nullif(p_data->>'sourceUrl', ''),
      updated_at = now()
    where id = p_id;
    if not found then
      raise exception 'recipe_not_found';
    end if;
  end if;

  delete from recipe_categories where recipe_id = p_id;
  delete from ingredients where recipe_id = p_id;
  delete from preparation_steps where recipe_id = p_id;

  insert into recipe_categories (recipe_id, category_id)
  select distinct p_id, c.id
  from jsonb_array_elements_text(coalesce(p_data->'categoryIds', '[]'::jsonb)) as x(cid)
  join categories c on c.id::text = x.cid
  on conflict do nothing;

  insert into ingredients (recipe_id, name, quantity, unit, sort_order)
  select p_id, e->>'name', coalesce(e->>'quantity', ''), coalesce(e->>'unit', ''), (ord - 1)::int
  from jsonb_array_elements(coalesce(p_data->'ingredients', '[]'::jsonb)) with ordinality as t(e, ord);

  insert into preparation_steps (recipe_id, description, sort_order)
  select p_id, e->>'description', (ord - 1)::int
  from jsonb_array_elements(coalesce(p_data->'steps', '[]'::jsonb)) with ordinality as t(e, ord);

  return p_id;
end;
$$;
revoke all on function public.save_recipe(uuid, jsonb, boolean, timestamptz) from public, anon, authenticated;
