import { supabase } from "../config/supabase";

class PostPollService {
  async getResults(postId) {
    const { data, error } = await supabase.rpc("get_post_poll_results", {
      p_post_id: postId,
    });
    if (error) throw error;
    return data;
  }

  async vote(postId, optionIndex) {
    const { data, error } = await supabase.rpc("vote_on_post_poll", {
      p_post_id: postId,
      p_option_index: optionIndex,
    });
    if (error) throw error;
    return data;
  }
}

export default new PostPollService();
