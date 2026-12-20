-- 175: Allow private (owner-only) post and draft audiences.
alter table public.posts
  drop constraint if exists posts_audience_check;

alter table public.posts
  add constraint posts_audience_check
  check (audience in ('public', 'followers', 'verified', 'private'));

alter table public.drafts
  drop constraint if exists drafts_post_audience_check;

alter table public.drafts
  add constraint drafts_post_audience_check
  check (post_audience in ('public', 'followers', 'verified', 'private'));
