alter table public.stories
  add column if not exists story_format text not null default 'article'
    check (story_format in ('article', 'journey')),
  add column if not exists journey_type text,
  add column if not exists journey_first_moment_type text not null default 'happened'
    check (journey_first_moment_type in ('happened', 'did', 'won', 'lesson', 'setback', 'note')),
  add column if not exists is_journey_live boolean not null default false;

create table if not exists public.story_moments (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references public.stories(id) on delete cascade,
  user_id uuid not null references public.profiles(id),
  moment_type text not null check (moment_type in ('happened', 'did', 'won', 'lesson', 'setback', 'note')),
  happened_at text,
  title text,
  body text not null check (char_length(btrim(body)) > 0),
  created_at timestamptz not null default now()
);

create index if not exists story_moments_story_created_idx
  on public.story_moments (story_id, created_at);

alter table public.story_moments enable row level security;
revoke all on table public.story_moments from anon, authenticated;
grant select on table public.story_moments to anon, authenticated;
grant insert, update, delete on table public.story_moments to authenticated;
grant all on table public.story_moments to service_role;

create policy "Anyone can read moments for visible stories"
  on public.story_moments for select to anon, authenticated
  using (exists (
    select 1 from public.stories
    where stories.id = story_moments.story_id
      and stories.deleted_at is null
  ));

create policy "Journey owners can add moments"
  on public.story_moments for insert to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.stories
      where stories.id = story_moments.story_id
        and stories.user_id = auth.uid()
        and stories.story_format = 'journey'
        and stories.deleted_at is null
    )
  );

create policy "Journey owners can update moments"
  on public.story_moments for update to authenticated
  using (
    auth.uid() = user_id
    and exists (
      select 1 from public.stories
      where stories.id = story_moments.story_id
        and stories.user_id = auth.uid()
        and stories.story_format = 'journey'
        and stories.deleted_at is null
    )
  )
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.stories
      where stories.id = story_moments.story_id
        and stories.user_id = auth.uid()
        and stories.story_format = 'journey'
        and stories.deleted_at is null
    )
  );

create policy "Journey owners can delete moments"
  on public.story_moments for delete to authenticated
  using (
    auth.uid() = user_id
    and exists (
      select 1 from public.stories
      where stories.id = story_moments.story_id
        and stories.user_id = auth.uid()
        and stories.story_format = 'journey'
        and stories.deleted_at is null
    )
  );
