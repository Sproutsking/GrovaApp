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
      and case
        when not (poll_data ? 'vote_cost_ep') then true
        when jsonb_typeof(poll_data->'vote_cost_ep') = 'number' then
          (poll_data->>'vote_cost_ep')::numeric between 0 and 100000
          and trunc((poll_data->>'vote_cost_ep')::numeric) = (poll_data->>'vote_cost_ep')::numeric
        else false
      end
    )
  );

create or replace function public.get_post_poll_results(p_post_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  poll_row record;
  option_results jsonb;
  vote_total integer;
  selected_option integer;
  vote_cost numeric;
  fee_pct numeric := 0;
  fee_amount numeric := 0;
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

  vote_cost := coalesce((poll_row.poll_data->>'vote_cost_ep')::numeric, 0);
  if vote_cost > 0 then
    select protocol_fee_pct
      into fee_pct
      from public.ep_treasury_config
     order by created_at
     limit 1;
    if not found then
      raise exception 'EP treasury configuration is missing';
    end if;
    fee_amount := round(vote_cost * fee_pct / 100, 4);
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
    'endsAt', poll_row.poll_data->'ends_at',
    'voteCostEP', vote_cost,
    'protocolFeePct', fee_pct,
    'voteFeeEP', fee_amount,
    'totalCostEP', vote_cost + fee_amount,
    'isCreator', coalesce(auth.uid() = poll_row.user_id, false)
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
  poll_row record;
  voter_balance numeric;
  creator_balance numeric;
  voter_balance_after numeric;
  creator_balance_after numeric;
  vote_cost numeric;
  fee_pct numeric;
  fee_amount numeric;
  total_charge numeric;
begin
  if auth.uid() is null then
    raise exception 'Sign in to vote in this poll'
      using errcode = '42501';
  end if;

  perform public.get_post_poll_results(p_post_id);

  select user_id, deleted_at, poll_data
    into poll_row
    from public.posts
   where id = p_post_id
   for share;

  if not found or poll_row.deleted_at is not null or poll_row.poll_data is null then
    raise exception 'Poll not found or you do not have access to it'
      using errcode = '42501';
  end if;

  if p_option_index is null
     or p_option_index < 0
     or p_option_index >= jsonb_array_length(poll_row.poll_data->'options') then
    raise exception 'Choose a valid poll option'
      using errcode = '22023';
  end if;

  if poll_row.poll_data->>'ends_at' is not null
     and poll_row.poll_data->>'ends_at' <> 'null'
     and (poll_row.poll_data->>'ends_at')::timestamptz <= now() then
    raise exception 'This poll has ended'
      using errcode = '22023';
  end if;

  insert into public.post_poll_votes (post_id, user_id, option_index)
  values (p_post_id, auth.uid(), p_option_index)
  on conflict (post_id, user_id) do nothing;

  if not found then
    update public.post_poll_votes
       set option_index = p_option_index,
           updated_at = now()
     where post_id = p_post_id
       and user_id = auth.uid();
    return public.get_post_poll_results(p_post_id);
  end if;

  vote_cost := coalesce((poll_row.poll_data->>'vote_cost_ep')::numeric, 0);
  if vote_cost > 0 and auth.uid() <> poll_row.user_id then
    select protocol_fee_pct
      into fee_pct
      from public.ep_treasury_config
     order by created_at
     limit 1;
    if not found then
      raise exception 'EP treasury configuration is missing';
    end if;

    fee_amount := round(vote_cost * fee_pct / 100, 4);
    total_charge := vote_cost + fee_amount;

    insert into public.wallets (user_id, xev_tokens, engagement_points, paywave_balance)
    values
      (auth.uid(), 0, 0, 0),
      (poll_row.user_id, 0, 0, 0)
    on conflict (user_id) do nothing;

    perform user_id
      from public.wallets
     where user_id in (auth.uid(), poll_row.user_id)
     order by user_id
     for update;

    select coalesce(engagement_points, 0)
      into voter_balance
      from public.wallets
     where user_id = auth.uid();

    if voter_balance < total_charge then
      raise exception 'Insufficient EP. You have % EP; % EP is required including the Xeevia protocol fee.',
        voter_balance, total_charge
        using errcode = '22023';
    end if;

    update public.wallets
       set engagement_points = coalesce(engagement_points, 0) - total_charge,
           updated_at = now()
     where user_id = auth.uid()
     returning engagement_points into voter_balance_after;

    update public.wallets
       set engagement_points = coalesce(engagement_points, 0) + vote_cost,
           updated_at = now()
     where user_id = poll_row.user_id
     returning engagement_points into creator_balance_after;

    insert into public.ep_transactions (user_id, amount, balance_after, type, reason, metadata)
    values (
      auth.uid(),
      -total_charge,
      voter_balance_after,
      'spend',
      'Paid post poll vote',
      jsonb_build_object(
        'post_id', p_post_id,
        'option_index', p_option_index,
        'creator_id', poll_row.user_id,
        'vote_cost_ep', vote_cost,
        'protocol_fee_ep', fee_amount
      )
    );

    insert into public.ep_transactions (user_id, amount, balance_after, type, reason, metadata)
    values (
      poll_row.user_id,
      vote_cost,
      creator_balance_after,
      'bonus_grant',
      'Post poll vote earnings',
      jsonb_build_object(
        'post_id', p_post_id,
        'option_index', p_option_index,
        'voter_id', auth.uid(),
        'protocol_fee_ep', fee_amount
      )
    );

    if fee_amount > 0 then
      perform public.credit_platform_treasury_fee(
        fee_amount,
        'Post poll commission',
        jsonb_build_object(
          'source_category', 'commission',
          'source', 'post_poll_vote',
          'post_id', p_post_id,
          'voter_id', auth.uid(),
          'creator_id', poll_row.user_id,
          'vote_cost_ep', vote_cost,
          'protocol_fee_pct', fee_pct
        ),
        auth.uid()
      );
    end if;
  end if;

  return public.get_post_poll_results(p_post_id);
end;
$$;

alter function public.vote_on_post_poll(uuid, integer) owner to postgres;
revoke all on function public.vote_on_post_poll(uuid, integer) from public;
grant execute on function public.vote_on_post_poll(uuid, integer) to authenticated;
