alter table public.notifications
  drop constraint if exists notifications_type_check;

alter table public.notifications
  add constraint notifications_type_check
  check (
    type = any (array[
      'like', 'comment', 'follow', 'profile_view', 'unlock', 'share',
      'new_post', 'new_story', 'new_reel', 'story_unlocked_by_you',
      'milestone_followers', 'payment_confirmed', 'comment_reply', 'mention',
      'ad_campaign_offer', 'admin_broadcast'
    ])
  );
