import { supabase } from "../config/supabase";

const directMessagePollService = {
  async getResults(messageId) {
    const { data, error } = await supabase.rpc("get_direct_message_poll_results", {
      p_message_id: messageId,
    });
    if (error) throw error;
    return data;
  },

  async vote(messageId, optionIndex) {
    const { data, error } = await supabase.rpc("vote_direct_message_poll", {
      p_message_id: messageId,
      p_option_index: optionIndex,
    });
    if (error) throw error;
    return data;
  },

  subscribe(messageId, onChange) {
    const channel = supabase
      .channel(`dm-poll:${messageId}`)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "direct_message_poll_votes",
        filter: `message_id=eq.${messageId}`,
      }, onChange)
      .subscribe();

    return () => supabase.removeChannel(channel);
  },
};

export default directMessagePollService;
