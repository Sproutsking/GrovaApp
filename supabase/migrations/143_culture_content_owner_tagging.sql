create or replace function public.can_tag_own_culture_content(
  p_content_type text,
  p_content_id uuid,
  p_category_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select auth.uid() is not null
    and exists (
      select 1
      from public.culture_categories category
      where category.id = p_category_id
        and category.is_active = true
    )
    and case p_content_type
      when 'post' then exists (
        select 1 from public.posts content
        where content.id = p_content_id
          and content.user_id = auth.uid()
          and content.deleted_at is null
      )
      when 'reel' then exists (
        select 1 from public.reels content
        where content.id = p_content_id
          and content.user_id = auth.uid()
          and content.deleted_at is null
      )
      when 'story' then exists (
        select 1 from public.stories content
        where content.id = p_content_id
          and content.user_id = auth.uid()
          and content.deleted_at is null
      )
      else false
    end;
$$;

alter function public.can_tag_own_culture_content(text, uuid, uuid) owner to postgres;
revoke all on function public.can_tag_own_culture_content(text, uuid, uuid) from public, anon, authenticated;
grant execute on function public.can_tag_own_culture_content(text, uuid, uuid) to authenticated;

drop policy if exists culture_content_owner_insert on public.culture_content;
create policy culture_content_owner_insert on public.culture_content
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and public.can_tag_own_culture_content(content_type, content_id, category_id)
  );
