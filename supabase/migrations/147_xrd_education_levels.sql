alter table public.xrd_records
  add column if not exists education_level text;

alter table public.xrd_records
  drop constraint if exists xrd_records_education_level_check;
alter table public.xrd_records
  add constraint xrd_records_education_level_check
  check (
    (record_type = 'education' and (
      education_level is null
      or education_level in ('primary', 'secondary', 'tertiary')
    ))
    or (record_type <> 'education' and education_level is null)
  );

create or replace function public.validate_xrd_education_level()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.record_type = 'education' then
    if tg_op = 'INSERT' then
      if new.education_level is null then
        raise exception 'Choose an education level for new Education records';
      end if;
    elsif old.record_type <> 'education'
      or new.education_level is distinct from old.education_level then
      if new.education_level is null then
        raise exception 'Choose an education level for new Education records';
      end if;
    end if;
    if new.education_level is not null
      and new.education_level not in ('primary', 'secondary', 'tertiary') then
      raise exception 'Choose Primary, Secondary, or Tertiary education';
    end if;
  elsif new.education_level is not null then
    raise exception 'Education levels can only be set on Education records';
  end if;
  return new;
end;
$$;

drop trigger if exists xrd_records_validate_education_level on public.xrd_records;
create trigger xrd_records_validate_education_level
  before insert or update of record_type, education_level on public.xrd_records
  for each row execute function public.validate_xrd_education_level();

create unique index if not exists xrd_records_one_published_stage_per_level_idx
  on public.xrd_records(profile_id, education_level)
  where record_type = 'education'
    and education_level in ('primary', 'secondary')
    and lifecycle_status = 'published';

alter table public.xrd_institutions
  add column if not exists source_type text not null default 'institution';
alter table public.xrd_institutions
  add column if not exists supported_education_levels text[] not null default array['tertiary']::text[];

alter table public.xrd_institutions
  drop constraint if exists xrd_institutions_source_type_check;
alter table public.xrd_institutions
  add constraint xrd_institutions_source_type_check
  check (source_type in ('institution', 'exam_board', 'school_registry'));

alter table public.xrd_institutions
  drop constraint if exists xrd_institutions_supported_education_levels_check;
alter table public.xrd_institutions
  add constraint xrd_institutions_supported_education_levels_check
  check (
    cardinality(supported_education_levels) between 1 and 3
    and array_position(supported_education_levels, null) is null
    and supported_education_levels <@ array['primary', 'secondary', 'tertiary']::text[]
  );

alter table public.xrd_institution_verification_requests
  drop constraint if exists xrd_institution_verification_requests_requested_fields_check;
alter table public.xrd_institution_verification_requests
  add constraint xrd_institution_verification_requests_requested_fields_check
  check (
    cardinality(requested_fields) between 1 and 7
    and array_position(requested_fields, null) is null
    and requested_fields <@ array[
      'credential_title', 'institution', 'start_date', 'completion_date',
      'exam_board', 'exam_year', 'result_status'
    ]::text[]
  );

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
  education_level_value text;
  new_request_id uuid;
begin
  if current_profile_id is null then
    raise exception 'Sign in before requesting education source verification';
  end if;

  if p_consent_confirmed is distinct from true
    or p_consent_version is distinct from 'education-institution-consent-v1' then
    raise exception 'Explicit, current consent is required';
  end if;

  if p_requested_fields is null
    or cardinality(p_requested_fields) not between 1 and 7
    or array_position(p_requested_fields, null) is not null
    or p_requested_fields <@ array[
      'credential_title', 'institution', 'start_date', 'completion_date',
      'exam_board', 'exam_year', 'result_status'
    ]::text[]
    or cardinality(p_requested_fields) <> cardinality(array(select distinct unnest(p_requested_fields))) then
    raise exception 'Choose valid education fields without duplicates';
  end if;

  select record_row.education_level
    into education_level_value
    from public.xrd_records record_row
    where record_row.id = p_record_id
      and record_row.profile_id = current_profile_id
      and record_row.record_type = 'education'
      and record_row.lifecycle_status = 'published';
  if education_level_value is null then
    raise exception 'A categorized Education record owned by you is required';
  end if;

  if (
    education_level_value = 'primary'
    and not (p_requested_fields <@ array['institution', 'start_date', 'completion_date']::text[])
  ) or (
    education_level_value = 'secondary'
    and not (p_requested_fields <@ array[
      'institution', 'exam_board', 'credential_title', 'exam_year', 'completion_date', 'result_status'
    ]::text[])
  ) or (
    education_level_value = 'tertiary'
    and not (p_requested_fields <@ array['credential_title', 'institution', 'start_date', 'completion_date']::text[])
  ) then
    raise exception 'The requested fields are not available for this education level';
  end if;

  select institution.display_name
    into institution_name
    from public.xrd_institutions institution
    where institution.id = p_institution_id
      and institution.status = 'active'
      and institution.supported_education_levels @> array[education_level_value]::text[];
  if institution_name is null then
    raise exception 'This source is not currently connected for this education level';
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
    'Consent recorded. This request is prepared but has not been sent to the education source.',
    jsonb_build_object(
      'requested_fields', p_requested_fields,
      'consent_version', p_consent_version,
      'consented_at', now(),
      'education_level', education_level_value
    )
  );

  return new_request_id;
end;
$$;

revoke all on function public.create_xrd_institution_verification_request(uuid, text, text[], text, boolean) from public, anon;
grant execute on function public.create_xrd_institution_verification_request(uuid, text, text[], text, boolean) to authenticated;

create or replace function public.get_public_xrd_share(p_username text)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with target as (
    select p.id, p.full_name, p.username, p.bio, p.avatar_id, p.created_at
    from public.profiles p
    where lower(ltrim(trim(p.username), '@')) = lower(ltrim(trim(p_username), '@'))
      and p.deleted_at is null
    limit 1
  )
  select jsonb_build_object(
    'profile', jsonb_build_object(
      'id', target.id,
      'fullName', target.full_name,
      'username', target.username,
      'bio', target.bio,
      'avatarId', target.avatar_id,
      'createdAt', target.created_at
    ),
    'identityDetails', coalesce((
      select jsonb_object_agg(detail.field_key, detail.value)
      from public.xrd_identity_details detail
      where detail.profile_id = target.id
        and detail.visibility = 'public'
        and detail.field_key in ('headline', 'bio', 'location', 'pronouns', 'website', 'note', 'availability')
        and detail.value <> ''
    ), '{}'::jsonb),
    'claims', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', claim.id,
          'profile_id', claim.profile_id,
          'record_type', claim.record_type,
          'education_level', claim.education_level,
          'title', claim.title,
          'claim_text', claim.claim_text,
          'structured_claim', jsonb_strip_nulls(jsonb_build_object(
            'role', claim.structured_claim->'role',
            'organization', claim.structured_claim->'organization',
            'institution', claim.structured_claim->'institution',
            'institutions', claim.structured_claim->'institutions',
            'schoolsAttended', claim.structured_claim->'schoolsAttended',
            'educationLevel', claim.structured_claim->'educationLevel',
            'examBoard', claim.structured_claim->'examBoard',
            'examYear', claim.structured_claim->'examYear',
            'resultStatus', claim.structured_claim->'resultStatus',
            'startDate', claim.structured_claim->'startDate',
            'endDate', claim.structured_claim->'endDate',
            'projectUrl', case
              when claim.structured_claim->>'projectUrl' ~* '^https?://' then claim.structured_claim->'projectUrl'
              else null
            end
          )),
          'lifecycle_status', claim.lifecycle_status,
          'visibility', claim.visibility,
          'created_at', claim.created_at,
          'evidence_links', coalesce((
            select jsonb_agg(jsonb_build_object(
              'id', link.id,
              'evidence_item_id', evidence.id,
              'relation', link.relation
            ) order by link.created_at)
            from public.xrd_record_evidence link
            join public.evidence_items evidence
              on evidence.id = link.evidence_item_id
             and evidence.profile_id = target.id
             and evidence.verified is true
             and coalesce(upper(evidence.metadata->>'visibility'), 'PUBLIC') = 'PUBLIC'
            where link.record_id = claim.id
          ), '[]'::jsonb)
        ) order by claim.created_at desc
      )
      from public.xrd_records claim
      where claim.profile_id = target.id
        and claim.lifecycle_status = 'published'
        and claim.visibility = 'public'
    ), '[]'::jsonb),
    'evidenceItems', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', evidence.id,
        'profile_id', evidence.profile_id,
        'provider', evidence.provider,
        'evidence_type', evidence.evidence_type,
        'entity_type', evidence.entity_type,
        'title', evidence.title,
        'summary', evidence.summary,
        'description', evidence.description,
        'url', evidence.url,
        'source', evidence.source,
        'verified', evidence.verified,
        'confidence', evidence.confidence,
        'metadata', jsonb_strip_nulls(jsonb_build_object(
          'visibility', evidence.metadata->'visibility',
          'status', evidence.metadata->'status',
          'username', evidence.metadata->'username',
          'handle', evidence.metadata->'handle',
          'avatarUrl', evidence.metadata->'avatarUrl',
          'avatar_url', evidence.metadata->'avatar_url',
          'profile_image_url', evidence.metadata->'profile_image_url',
          'profileImageUrl', evidence.metadata->'profileImageUrl',
          'entityType', evidence.metadata->'entityType',
          'entity_type', evidence.metadata->'entity_type',
          'institution', evidence.metadata->'institution'
        )),
        'created_at', evidence.created_at,
        'updated_at', evidence.updated_at
      ) order by evidence.created_at desc)
      from public.evidence_items evidence
      where evidence.profile_id = target.id
        and evidence.verified is true
        and coalesce(upper(evidence.metadata->>'visibility'), 'PUBLIC') = 'PUBLIC'
    ), '[]'::jsonb),
    'bindings', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', binding.id,
        'provider', binding.provider,
        'binding_method', binding.binding_method,
        'assurance_scope', binding.assurance_scope,
        'status', binding.status,
        'visibility', binding.visibility,
        'evidence_id', case when exists (
          select 1
          from public.evidence_items evidence
          where evidence.id = binding.evidence_id
            and evidence.profile_id = target.id
            and evidence.verified is true
            and coalesce(upper(evidence.metadata->>'visibility'), 'PUBLIC') = 'PUBLIC'
        ) then binding.evidence_id else null end,
        'created_at', binding.created_at,
        'updated_at', binding.updated_at
      ) order by binding.created_at desc)
      from public.xrd_identity_bindings binding
      where binding.profile_id = target.id
        and binding.visibility = 'public'
        and binding.status in ('claimed', 'pending', 'bound', 'verified')
    ), '[]'::jsonb)
  )
  from target;
$$;

revoke all on function public.get_public_xrd_share(text) from public;
grant execute on function public.get_public_xrd_share(text) to anon, authenticated;
