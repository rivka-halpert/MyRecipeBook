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
