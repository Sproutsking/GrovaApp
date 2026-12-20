-- Poll creation, voting, and private aggregate results for post cards.
alter table public.posts
  add column if not exists poll_data jsonb;

alter table public.posts
  drop constraint if exists posts_poll_data_check;

alter table public.posts
  add constraint posts_poll_data_check
  check (
    poll_data is null
    or (
      jsonb_typeof(poll_data) = 'object'
      and poll_data->>'version' = '1'
      and jsonb_typeof(poll_data->'question') = 'string'
      and length(trim(poll_data->>'question')) between 1 and 180
      and jsonb_typeof(poll_data->'options') = 'array'
      and case
        when jsonb_typeof(poll_data->'options') = 'array'
        then jsonb_array_length(poll_data->'options') between 2 and 6
        else false
      end
      and poll_data ? 'ends_at'
      and (
        poll_data->'ends_at' = 'null'::jsonb
        or jsonb_typeof(poll_data->'ends_at') = 'string'
      )
    )
  );

alter table public.drafts
  add column if not exists post_poll_data jsonb;

create table if not exists public.post_poll_votes (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  option_index integer not null check (option_index >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create index if not exists post_poll_votes_post_option_idx
  on public.post_poll_votes (post_id, option_index);

alter table public.post_poll_votes enable row level security;
revoke all on table public.post_poll_votes from anon, authenticated;

create or replace function public.get_post_poll_results(p_post_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  poll_row record;
  option_results jsonb;
  vote_total integer;
  selected_option integer;
begin
  select user_id, audience, deleted_at, poll_data
    into poll_row
    from public.posts
   where id = p_post_id;

  if not found then
    raise exception 'Poll not found or you do not have access to it'
      using errcode = '42501';
  end if;

  if poll_row.deleted_at is not null
     or poll_row.poll_data is null
     or not public.post_audience_allows_read(poll_row.user_id, poll_row.audience) then
    raise exception 'Poll not found or you do not have access to it'
      using errcode = '42501';
  end if;

  select
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'index', option_counts.option_index,
          'text', option_counts.option_text,
          'votes', option_counts.votes
        )
        order by option_counts.option_index
      ),
      '[]'::jsonb
    ),
    coalesce(sum(option_counts.votes), 0)::integer
    into option_results, vote_total
    from (
      select
        options.ordinality::integer - 1 as option_index,
        options.option_text,
        count(votes.user_id)::integer as votes
        from jsonb_array_elements_text(poll_row.poll_data->'options')
          with ordinality as options(option_text, ordinality)
        left join public.post_poll_votes votes
          on votes.post_id = p_post_id
         and votes.option_index = options.ordinality::integer - 1
       group by options.ordinality, options.option_text
    ) option_counts;

  if auth.uid() is not null then
    select option_index
      into selected_option
      from public.post_poll_votes
     where post_id = p_post_id
       and user_id = auth.uid();
  end if;

  return jsonb_build_object(
    'question', poll_row.poll_data->>'question',
    'options', option_results,
    'totalVotes', vote_total,
    'selectedOption', selected_option,
    'endsAt', poll_row.poll_data->'ends_at'
  );
end;
$$;

alter function public.get_post_poll_results(uuid) owner to postgres;
revoke all on function public.get_post_poll_results(uuid) from public;
grant execute on function public.get_post_poll_results(uuid) to anon, authenticated;

create or replace function public.vote_on_post_poll(p_post_id uuid, p_option_index integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  poll_data jsonb;
begin
  if auth.uid() is null then
    raise exception 'Sign in to vote in this poll'
      using errcode = '42501';
  end if;

  perform public.get_post_poll_results(p_post_id);

  select posts.poll_data
    into poll_data
    from public.posts
   where posts.id = p_post_id;

  if p_option_index is null
     or p_option_index < 0
     or p_option_index >= jsonb_array_length(poll_data->'options') then
    raise exception 'Choose a valid poll option'
      using errcode = '22023';
  end if;

  if poll_data->>'ends_at' is not null
     and poll_data->>'ends_at' <> 'null'
     and (poll_data->>'ends_at')::timestamptz <= now() then
    raise exception 'This poll has ended'
      using errcode = '22023';
  end if;

  insert into public.post_poll_votes (post_id, user_id, option_index)
  values (p_post_id, auth.uid(), p_option_index)
  on conflict (post_id, user_id)
  do update set
    option_index = excluded.option_index,
    updated_at = now();

  return public.get_post_poll_results(p_post_id);
end;
$$;

alter function public.vote_on_post_poll(uuid, integer) owner to postgres;
revoke all on function public.vote_on_post_poll(uuid, integer) from public;
grant execute on function public.vote_on_post_poll(uuid, integer) to authenticated;
