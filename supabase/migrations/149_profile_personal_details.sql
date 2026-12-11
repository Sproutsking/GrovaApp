-- Extend the supported self-asserted profile details after the upstream migrations.
alter table public.xrd_identity_details
  drop constraint if exists xrd_identity_details_field_key_check;

alter table public.xrd_identity_details
  add constraint xrd_identity_details_field_key_check
  check (field_key in (
    'headline',
    'bio',
    'location',
    'pronouns',
    'website',
    'note',
    'availability',
    'current_location',
    'hometown',
    'occupation',
    'birth_date',
    'relationship_status'
  ));
