import { supabase } from "../config/supabase";

export const COMMUNITY_NOTIFICATION_MODES = ["all", "mentions", "none"];
export const COMMUNITY_CHANNEL_NOTIFICATION_MODES = ["inherit", ...COMMUNITY_NOTIFICATION_MODES];

const isValidMode = (mode) => COMMUNITY_NOTIFICATION_MODES.includes(mode);

export const resolveCommunityChannelMode = (communityMode, channelMode = "inherit") => (
  channelMode === "inherit" ? communityMode || "all" : channelMode
);

const communityNotificationService = {
  async getPreferences(communityId, userId) {
    if (!communityId || !userId) throw new Error("Community and user are required.");
    const [communityResult, channelResult] = await Promise.all([
      supabase
        .from("community_user_notification_preferences")
        .select("message_mode")
        .eq("community_id", communityId)
        .eq("user_id", userId)
        .maybeSingle(),
      supabase
        .from("community_user_channel_notification_preferences")
        .select("channel_id, mode")
        .eq("community_id", communityId)
        .eq("user_id", userId),
    ]);
    if (communityResult.error) throw communityResult.error;
    if (channelResult.error) throw channelResult.error;
    return {
      messageMode: communityResult.data?.message_mode || "all",
      channelModes: Object.fromEntries(
        (channelResult.data || []).map(({ channel_id: channelId, mode }) => [channelId, mode]),
      ),
    };
  },

  async setPreferences(communityId, { messageMode = null, channelModes = {} }) {
    if (!communityId) throw new Error("A community is required.");
    if (messageMode !== null && !isValidMode(messageMode)) {
      throw new Error("Invalid community message notification mode.");
    }
    if (!channelModes || typeof channelModes !== "object" || Array.isArray(channelModes)) {
      throw new Error("Channel notification overrides must be an object.");
    }
    Object.values(channelModes).forEach((mode) => {
      if (!COMMUNITY_CHANNEL_NOTIFICATION_MODES.includes(mode)) {
        throw new Error("Invalid channel notification mode.");
      }
    });

    const { error } = await supabase.rpc("set_community_notification_preferences", {
      p_community_id: communityId,
      p_message_mode: messageMode,
      p_channel_modes: channelModes,
    });
    if (error) throw error;
  },

  async setChannelMode(communityId, channelId, mode) {
    if (!channelId || !COMMUNITY_CHANNEL_NOTIFICATION_MODES.includes(mode)) {
      throw new Error("A valid channel and notification mode are required.");
    }
    await this.setPreferences(communityId, {
      channelModes: { [channelId]: mode },
    });
    return mode;
  },
};

export default communityNotificationService;
