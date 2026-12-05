create table if not exists public.gallery_layouts (
  category text primary key check (
    category in ('cewe', 'cowo', 'together', 'video', 'bonus', 'bromo', 'random', 'film', 'sigma')
  ),
  item_order jsonb not null default '[]'::jsonb check (jsonb_typeof(item_order) = 'array'),
  updated_at timestamptz not null default now()
);

create table if not exists public.gallery_layout_editors (
  email text primary key check (email = lower(email))
);

alter table public.gallery_layouts enable row level security;
alter table public.gallery_layout_editors enable row level security;

create or replace function public.is_gallery_layout_editor()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.gallery_layout_editors
    where email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

revoke all on function public.is_gallery_layout_editor() from public;
grant execute on function public.is_gallery_layout_editor() to authenticated;

drop policy if exists "Anyone can read gallery layouts" on public.gallery_layouts;
create policy "Anyone can read gallery layouts"
  on public.gallery_layouts
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Approved editors can insert gallery layouts" on public.gallery_layouts;
create policy "Approved editors can insert gallery layouts"
  on public.gallery_layouts
  for insert
  to authenticated
  with check (public.is_gallery_layout_editor());

drop policy if exists "Approved editors can update gallery layouts" on public.gallery_layouts;
create policy "Approved editors can update gallery layouts"
  on public.gallery_layouts
  for update
  to authenticated
  using (public.is_gallery_layout_editor())
  with check (public.is_gallery_layout_editor());

drop policy if exists "Editors can read their own allowlist entry" on public.gallery_layout_editors;
create policy "Editors can read their own allowlist entry"
  on public.gallery_layout_editors
  for select
  to authenticated
  using (email = lower(coalesce(auth.jwt() ->> 'email', '')));

grant select on public.gallery_layouts to anon, authenticated;
grant insert, update on public.gallery_layouts to authenticated;
grant select on public.gallery_layout_editors to authenticated;
grant select, insert, delete on public.gallery_layout_editors to service_role;
