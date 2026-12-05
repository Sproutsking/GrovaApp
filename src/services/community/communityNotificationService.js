import { supabase } from "../config/supabase";

const MESSAGE_MODES = new Set(["all", "mentions", "none"]);

const communityNotificationService = {
  async getMessageMode(communityId, userId) {
    if (!communityId || !userId) throw new Error("Community and user are required.");
    const { data, error } = await supabase
      .from("community_user_notification_preferences")
      .select("message_mode")
      .eq("community_id", communityId)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw error;
    return data?.message_mode || "all";
  },

  async setMessageMode(communityId, userId, messageMode) {
    if (!communityId || !userId) throw new Error("Community and user are required.");
    if (!MESSAGE_MODES.has(messageMode)) throw new Error("Invalid community message notification mode.");
    const { data, error } = await supabase
      .from("community_user_notification_preferences")
      .upsert({
        community_id: communityId,
        user_id: userId,
        message_mode: messageMode,
        updated_at: new Date().toISOString(),
      }, { onConflict: "user_id,community_id" })
      .select("message_mode")
      .single();
    if (error) throw error;
    return data.message_mode;
  },
};

export default communityNotificationService;
