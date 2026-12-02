create table if not exists public.xrd_institutions (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9-]{1,99}$'),
  display_name text not null check (char_length(trim(display_name)) between 2 and 180),
  country_code text check (country_code is null or country_code ~ '^[A-Z]{2}$'),
  public_key_jwk jsonb not null check (
    public_key_jwk->>'kty' = 'OKP'
    and public_key_jwk->>'crv' = 'Ed25519'
    and public_key_jwk->>'x' is not null
    and public_key_jwk->>'x' ~ '^[A-Za-z0-9_-]{43}$'
    and not (public_key_jwk ? 'd')
  ),
  status text not null default 'pending' check (status in ('pending', 'active', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.xrd_institutions enable row level security;
revoke all on table public.xrd_institutions from anon, authenticated;
grant select on table public.xrd_institutions to authenticated;

drop policy if exists "XRD owners can find active institutions" on public.xrd_institutions;
create policy "XRD owners can find active institutions"
  on public.xrd_institutions for select to authenticated
  using (status = 'active');

create table if not exists public.xrd_institution_verification_requests (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  record_id uuid not null references public.xrd_records(id) on delete cascade,
  institution_id text not null references public.xrd_institutions(id),
  institution_name text not null,
  requested_fields text[] not null check (
    cardinality(requested_fields) between 1 and 4
    and requested_fields <@ array['credential_title', 'institution', 'start_date', 'completion_date']::text[]
  ),
  consent_version text not null,
  consented_at timestamptz not null default now(),
  status text not null default 'prepared' check (
    status in ('prepared', 'awaiting_institution', 'verified', 'discrepancy', 'indeterminate', 'rejected', 'expired', 'cancelled')
  ),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  expires_at timestamptz not null default (now() + interval '30 days'),
  check (expires_at > created_at)
);

create index if not exists xrd_institution_requests_profile_record_idx
  on public.xrd_institution_verification_requests(profile_id, record_id, created_at desc);
create index if not exists xrd_institution_requests_institution_status_idx
  on public.xrd_institution_verification_requests(institution_id, status, created_at);

alter table public.xrd_institution_verification_requests enable row level security;
revoke all on table public.xrd_institution_verification_requests from anon, authenticated;
grant select on table public.xrd_institution_verification_requests to authenticated;
grant select on table public.xrd_institutions, public.xrd_institution_verification_requests, public.xrd_records to service_role;

drop policy if exists "XRD owners can read their institution requests" on public.xrd_institution_verification_requests;
create policy "XRD owners can read their institution requests"
  on public.xrd_institution_verification_requests for select to authenticated
  using (profile_id = auth.uid());

create table if not exists public.xrd_institution_verification_events (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.xrd_institution_verification_requests(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  event_type text not null check (
    event_type in ('consent_recorded', 'response_validated', 'response_discrepancy', 'response_indeterminate', 'response_rejected', 'request_expired', 'request_cancelled')
  ),
  summary text not null check (char_length(summary) between 1 and 500),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists xrd_institution_events_request_idx
  on public.xrd_institution_verification_events(request_id, created_at);
create index if not exists xrd_institution_events_profile_idx
  on public.xrd_institution_verification_events(profile_id, created_at desc);

alter table public.xrd_institution_verification_events enable row level security;
revoke all on table public.xrd_institution_verification_events from anon, authenticated;
grant select on table public.xrd_institution_verification_events to authenticated;

drop policy if exists "XRD owners can read institution request history" on public.xrd_institution_verification_events;
create policy "XRD owners can read institution request history"
  on public.xrd_institution_verification_events for select to authenticated
  using (profile_id = auth.uid());

create table if not exists public.xrd_institution_verification_responses (
  request_id uuid primary key references public.xrd_institution_verification_requests(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  verified_fields jsonb not null check (jsonb_typeof(verified_fields) = 'object'),
  comparison_status text not null check (comparison_status in ('matched', 'discrepancy', 'indeterminate')),
  signed_response text not null check (char_length(signed_response) between 1 and 16000),
  issuer_issued_at timestamptz not null,
  validated_at timestamptz not null default now()
);

alter table public.xrd_institution_verification_responses enable row level security;
revoke all on table public.xrd_institution_verification_responses from anon, authenticated;
grant select on table public.xrd_institution_verification_responses to authenticated;

drop policy if exists "XRD owners can read institution responses" on public.xrd_institution_verification_responses;
create policy "XRD owners can read institution responses"
  on public.xrd_institution_verification_responses for select to authenticated
  using (profile_id = auth.uid());

create or replace function public.create_xrd_institution_verification_request(
  p_record_id uuid,
  p_institution_id text,
  p_requested_fields text[],
  p_consent_version text,
  p_consent_confirmed boolean
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_profile_id uuid := auth.uid();
  institution_name text;
  new_request_id uuid;
begin
  if current_profile_id is null then
    raise exception 'Sign in before requesting institution verification';
  end if;

  if p_consent_confirmed is distinct from true
    or p_consent_version is distinct from 'education-institution-consent-v1' then
    raise exception 'Explicit, current consent is required';
  end if;

  if p_requested_fields is null
    or cardinality(p_requested_fields) not between 1 and 4
  or array_position(p_requested_fields, null) is not null
    or p_requested_fields <@ array['credential_title', 'institution', 'start_date', 'completion_date']::text[]
    or cardinality(p_requested_fields) <> cardinality(array(select distinct unnest(p_requested_fields))) then
    raise exception 'Choose one or more valid Education fields without duplicates';
  end if;

  select display_name
    into institution_name
    from public.xrd_institutions
    where id = p_institution_id and status = 'active';
  if institution_name is null then
    raise exception 'This institution is not currently connected';
  end if;

  if not exists (
    select 1 from public.xrd_records
    where id = p_record_id
      and profile_id = current_profile_id
      and record_type = 'education'
      and lifecycle_status = 'published'
  ) then
    raise exception 'An Education record owned by you is required';
  end if;

  insert into public.xrd_institution_verification_requests (
    profile_id, record_id, institution_id, institution_name, requested_fields, consent_version
  ) values (
    current_profile_id, p_record_id, p_institution_id, institution_name, p_requested_fields, p_consent_version
  ) returning id into new_request_id;

  insert into public.xrd_institution_verification_events (
    request_id, profile_id, event_type, summary, details
  ) values (
    new_request_id,
    current_profile_id,
    'consent_recorded',
    'Consent recorded. This request is prepared but has not been sent to the institution.',
    jsonb_build_object(
      'requested_fields', p_requested_fields,
      'consent_version', p_consent_version,
      'consented_at', now()
    )
  );

  return new_request_id;
end;
$$;

revoke all on function public.create_xrd_institution_verification_request(uuid, text, text[], text, boolean) from public, anon;
grant execute on function public.create_xrd_institution_verification_request(uuid, text, text[], text, boolean) to authenticated;

create or replace function public.expire_xrd_institution_verification_requests(p_record_id uuid)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_profile_id uuid := auth.uid();
  expired_count integer;
begin
  if current_profile_id is null then
    raise exception 'Sign in to load institution verification history';
  end if;

  if not exists (
    select 1 from public.xrd_records
    where id = p_record_id and profile_id = current_profile_id and record_type = 'education'
  ) then
    raise exception 'An Education record owned by you is required';
  end if;

  with expired_requests as (
    update public.xrd_institution_verification_requests
      set status = 'expired', resolved_at = now()
      where profile_id = current_profile_id
        and record_id = p_record_id
        and status in ('prepared', 'awaiting_institution')
        and expires_at <= now()
      returning id, profile_id
  )
  insert into public.xrd_institution_verification_events (request_id, profile_id, event_type, summary)
    select id, profile_id, 'request_expired', 'The consented institution request expired before a response was received.'
    from expired_requests;

  get diagnostics expired_count = row_count;
  return expired_count;
end;
$$;

revoke all on function public.expire_xrd_institution_verification_requests(uuid) from public, anon;
grant execute on function public.expire_xrd_institution_verification_requests(uuid) to authenticated;

create or replace function public.cancel_xrd_institution_verification_request(p_request_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_profile_id uuid := auth.uid();
begin
  if current_profile_id is null then
    raise exception 'Sign in to cancel an institution request';
  end if;

  update public.xrd_institution_verification_requests
    set status = 'cancelled', resolved_at = now()
    where id = p_request_id
      and profile_id = current_profile_id
      and status = 'prepared'
      and expires_at > now();
  if not found then
    raise exception 'Only your active, unsent institution requests can be cancelled';
  end if;

  insert into public.xrd_institution_verification_events (
    request_id, profile_id, event_type, summary
  ) values (
    p_request_id,
    current_profile_id,
    'request_cancelled',
    'The owner cancelled the prepared request before it was sent to the institution.'
  );
  return true;
end;
$$;

revoke all on function public.cancel_xrd_institution_verification_request(uuid) from public, anon;
grant execute on function public.cancel_xrd_institution_verification_request(uuid) to authenticated;

create or replace function public.complete_xrd_institution_verification_request(
  p_request_id uuid,
  p_verified_fields jsonb,
  p_comparison_status text,
  p_signed_response text,
  p_issuer_issued_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  request_row public.xrd_institution_verification_requests%rowtype;
  evidence_id text;
  completed_status text;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Only the trusted institution response service can complete a request';
  end if;

  if jsonb_typeof(p_verified_fields) is distinct from 'object' then
    raise exception 'The signed institution response fields must be an object';
  end if;

  if p_comparison_status is null
    or p_comparison_status not in ('matched', 'discrepancy', 'indeterminate')
    or p_issuer_issued_at is null
    or char_length(coalesce(p_signed_response, '')) not between 1 and 16000 then
    raise exception 'The signed institution response is invalid';
  end if;

  select * into request_row
    from public.xrd_institution_verification_requests
    where id = p_request_id
    for update;
  if not found or request_row.status not in ('prepared', 'awaiting_institution') then
    raise exception 'The institution request is unavailable or has already been completed';
  end if;
  if request_row.expires_at <= now() then
    raise exception 'The institution request has expired';
  end if;
  if exists (
    select 1 from jsonb_each(p_verified_fields) as response_field(field_name, field_value)
    where not (response_field.field_name = any(request_row.requested_fields))
      or jsonb_typeof(response_field.field_value) is distinct from 'string'
      or char_length(trim(response_field.field_value #>> '{}')) not between 1 and 500
  ) or (
    select count(*) from jsonb_object_keys(p_verified_fields)
  ) <> cardinality(request_row.requested_fields) then
    raise exception 'The response fields do not match the consented scope';
  end if;

  completed_status := case
    when p_comparison_status = 'matched' then 'verified'
    when p_comparison_status = 'discrepancy' then 'discrepancy'
    else 'indeterminate'
  end;
  evidence_id := 'xrd-institution-' || request_row.id::text;

  insert into public.xrd_institution_verification_responses (
    request_id, profile_id, verified_fields, comparison_status, signed_response, issuer_issued_at
  ) values (
    request_row.id, request_row.profile_id, p_verified_fields, p_comparison_status, p_signed_response, p_issuer_issued_at
  );

  update public.xrd_institution_verification_requests
    set status = completed_status, resolved_at = now()
    where id = request_row.id;

  insert into public.evidence_items (
    id, provider, profile_id, evidence_type, entity_type, title, summary, source, verified, confidence, metadata
  ) values (
    evidence_id,
    request_row.institution_id,
    request_row.profile_id,
    'institutional_verification',
    'xrd_record',
    'Institution response — ' || request_row.institution_name,
    'Signed institutional response; status: ' || completed_status || '.',
    'institution',
    true,
    'high',
    jsonb_build_object(
      'visibility', 'PRIVATE',
      'institution', request_row.institution_name,
      'request_id', request_row.id,
      'comparison_status', p_comparison_status
    )
  );

  insert into public.xrd_record_evidence (record_id, evidence_item_id, relation, created_by)
    values (request_row.record_id, evidence_id, 'supports', request_row.profile_id);

  insert into public.xrd_institution_verification_events (
    request_id, profile_id, event_type, summary, details
  ) values (
    request_row.id,
    request_row.profile_id,
    case completed_status
      when 'verified' then 'response_validated'
      when 'discrepancy' then 'response_discrepancy'
      else 'response_indeterminate'
    end,
    case
      when completed_status = 'verified' then 'Institution signature validated and requested fields matched the claim.'
      when completed_status = 'discrepancy' then 'Institution signature validated; one or more requested fields differ from the claim.'
      else 'Institution signature validated; the claim does not contain enough information to compare every requested field.'
    end,
    jsonb_build_object(
      'comparison_status', p_comparison_status,
      'verified_fields', request_row.requested_fields,
      'evidence_id', evidence_id,
      'issuer_issued_at', p_issuer_issued_at
    )
  );

  return jsonb_build_object(
    'request_id', request_row.id,
    'status', completed_status,
    'evidence_id', evidence_id
  );
end;
$$;

revoke all on function public.complete_xrd_institution_verification_request(uuid, jsonb, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.complete_xrd_institution_verification_request(uuid, jsonb, text, text, timestamptz) to service_role;
