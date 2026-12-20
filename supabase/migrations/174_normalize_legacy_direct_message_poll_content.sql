update public.messages
   set content = '__GROVA_DM_POLL_V1__:' ||
     substring(content from length('_GROVA_DM_POLL_V1_:') + 1)
 where left(content, length('_GROVA_DM_POLL_V1_:')) = '_GROVA_DM_POLL_V1_:';
