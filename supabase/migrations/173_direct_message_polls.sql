create table if not exists public.direct_message_poll_votes (
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  option_index integer not null check (option_index between 0 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

create index if not exists direct_message_poll_votes_message_idx
  on public.direct_message_poll_votes (message_id);

alter table public.direct_message_poll_votes enable row level security;

drop policy if exists direct_message_poll_votes_participant_read
  on public.direct_message_poll_votes;
create policy direct_message_poll_votes_participant_read
  on public.direct_message_poll_votes
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.messages message
      join public.conversations conversation
        on conversation.id = message.conversation_id
      where message.id = message_id
        and auth.uid() in (conversation.user1_id, conversation.user2_id)
    )
  );

revoke all on public.direct_message_poll_votes from anon, authenticated;
grant select on public.direct_message_poll_votes to authenticated;

create or replace function public.get_direct_message_poll_results(p_message_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  poll_content text;
  poll_data jsonb;
  option_results jsonb;
  total_vote_count integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select message.content
    into poll_content
    from public.messages message
    join public.conversations conversation
      on conversation.id = message.conversation_id
   where message.id = p_message_id
     and auth.uid() in (conversation.user1_id, conversation.user2_id);

  if not found then
    raise exception 'Poll not found or conversation access denied';
  end if;
  if left(poll_content, length('__GROVA_DM_POLL_V1__:')) <> '__GROVA_DM_POLL_V1__:' then
    raise exception 'Message is not a poll';
  end if;

  poll_data := substring(poll_content from length('__GROVA_DM_POLL_V1__:') + 1)::jsonb;
  if poll_data->>'version' is distinct from '1'
     or jsonb_typeof(poll_data->'question') is distinct from 'string'
     or coalesce(length(trim(poll_data->>'question')), 0) not between 1 and 120
     or jsonb_typeof(poll_data->'options') is distinct from 'array' then
    raise exception 'Poll data is invalid';
  end if;
  if jsonb_array_length(poll_data->'options') not between 2 and 6 then
    raise exception 'Poll must have between 2 and 6 options';
  end if;
  if exists (
    select 1
      from jsonb_array_elements(poll_data->'options') as options(option_value)
     where jsonb_typeof(option_value) is distinct from 'string'
        or coalesce(length(trim(option_value #>> '{}')), 0) not between 1 and 80
  ) then
    raise exception 'Poll options are invalid';
  end if;

  select count(*)::integer
    into total_vote_count
    from public.direct_message_poll_votes vote
   where vote.message_id = p_message_id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'index', choice.ordinality - 1,
        'text', choice.option_text,
        'votes', coalesce(option_count.vote_count, 0),
        'selected', exists (
          select 1
            from public.direct_message_poll_votes own_vote
           where own_vote.message_id = p_message_id
             and own_vote.user_id = auth.uid()
             and own_vote.option_index = choice.ordinality - 1
        )
      )
      order by choice.ordinality
    ),
    '[]'::jsonb
  )
    into option_results
    from jsonb_array_elements_text(poll_data->'options') with ordinality
      as choice(option_text, ordinality)
    left join (
      select option_index, count(*)::integer as vote_count
        from public.direct_message_poll_votes
       where message_id = p_message_id
       group by option_index
    ) option_count
      on option_count.option_index = choice.ordinality - 1;

  return jsonb_build_object(
    'totalVotes', total_vote_count,
    'selectedOption', (
      select option_index
        from public.direct_message_poll_votes
       where message_id = p_message_id
         and user_id = auth.uid()
    ),
    'options', option_results
  );
end;
$$;

create or replace function public.vote_direct_message_poll(
  p_message_id uuid,
  p_option_index integer
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  poll_results jsonb;
  option_count integer;
begin
  poll_results := public.get_direct_message_poll_results(p_message_id);
  option_count := jsonb_array_length(poll_results->'options');

  if p_option_index is null or p_option_index < 0 or p_option_index >= option_count then
    raise exception 'Poll option is invalid';
  end if;

  insert into public.direct_message_poll_votes (message_id, user_id, option_index)
  values (p_message_id, auth.uid(), p_option_index)
  on conflict (message_id, user_id)
  do update set
    option_index = excluded.option_index,
    updated_at = now();

  return public.get_direct_message_poll_results(p_message_id);
end;
$$;

revoke all on function public.get_direct_message_poll_results(uuid) from public;
grant execute on function public.get_direct_message_poll_results(uuid) to authenticated;
revoke all on function public.vote_direct_message_poll(uuid, integer) from public;
grant execute on function public.vote_direct_message_poll(uuid, integer) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1
         from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = 'direct_message_poll_votes'
     ) then
    alter publication supabase_realtime
      add table public.direct_message_poll_votes;
  end if;
end;
$$;
