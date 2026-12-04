ALTER TABLE public.profiles
  ALTER COLUMN preferences SET DEFAULT jsonb_build_object(
    'notify_profile_visits', true,
    'notify_comments', true,
    'notify_likes', true,
    'notify_shares', true,
    'notify_followers', true,
    'notify_unlocks', true,
    'notify_messages', true,
    'notify_calls', true,
    'notify_payments', true
  );

UPDATE public.profiles
SET preferences = COALESCE(preferences, '{}'::jsonb) || jsonb_build_object(
  'notify_profile_visits', true,
  'notify_comments', true,
  'notify_likes', true,
  'notify_shares', true,
  'notify_followers', true,
  'notify_unlocks', true,
  'notify_messages', true,
  'notify_calls', true,
  'notify_payments', true
);
