import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

async function providerRequest(
  url: string,
  token: string,
  body: Record<string, unknown>,
) {
  return await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS_HEADERS });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const authorization = req.headers.get("Authorization");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!authorization || !supabaseUrl || !anonKey || !serviceRoleKey) {
    return json({ error: "Authenticated call service is unavailable" }, 503);
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
  });
  const { data: { user }, error: authError } = await userClient.auth.getUser();
  if (authError || !user) return json({ error: "Unauthorized" }, 401);

  let requestBody: { callId?: unknown };
  try {
    requestBody = await req.json();
  } catch {
    return json({ error: "A valid call ID is required" }, 400);
  }
  const callId = typeof requestBody?.callId === "string" ? requestBody.callId : "";
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(callId)) {
    return json({ error: "A valid call ID is required" }, 400);
  }

  const { data: call, error: callError } = await userClient
    .from("active_calls")
    .select("id, caller_id, callee_ids, group_id, community_id, community_channel_id, status")
    .eq("id", callId)
    .maybeSingle();
  if (callError) {
    console.error("[realtimekit-call-token] Could not verify call access:", callError.message);
    return json({ error: "Could not verify access to this call" }, 500);
  }
  if (!call
    || !["answered", "connected"].includes(call.status)
    || (call.caller_id !== user.id && !call.callee_ids?.includes(user.id))) {
    return json({ error: "This call is unavailable" }, 403);
  }

  const accountId = Deno.env.get("CLOUDFLARE_ACCOUNT_ID");
  const appId = Deno.env.get("CLOUDFLARE_REALTIMEKIT_APP_ID");
  const apiToken = Deno.env.get("CLOUDFLARE_API_TOKEN");
  const presetName = Deno.env.get("CLOUDFLARE_REALTIMEKIT_PRESET_NAME");
  if (!accountId || !appId || !apiToken || !presetName) {
    console.error("[realtimekit-call-token] RealtimeKit secrets are not configured");
    return json({ error: "Managed call service is not configured" }, 503);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  if (call.group_id) {
    const { data: group, error: groupError } = await adminClient
      .from("group_chats")
      .select("id, created_by, member_ids")
      .eq("id", call.group_id)
      .maybeSingle();
    if (groupError) {
      console.error("[realtimekit-call-token] Could not verify group membership:", groupError.message);
      return json({ error: "Could not verify access to this call" }, 500);
    }
    if (call.community_id || call.community_channel_id) {
      if (!call.community_id || !call.community_channel_id) {
        return json({ error: "This community voice room is incomplete" }, 403);
      }
      const { data: channel, error: channelError } = await adminClient
        .from("community_channels")
        .select("id, community_id, type, deleted_at")
        .eq("id", call.community_channel_id)
        .eq("community_id", call.community_id)
        .maybeSingle();
      if (channelError) {
        console.error("[realtimekit-call-token] Could not verify community channel:", channelError.message);
        return json({ error: "Could not verify access to this call" }, 500);
      }
      if (!channel || channel.type !== "voice" || channel.deleted_at) {
        return json({ error: "This community voice room is unavailable" }, 403);
      }
      const { data: membership, error: membershipError } = await adminClient
        .from("community_members")
        .select("user_id")
        .eq("community_id", call.community_id)
        .eq("user_id", user.id)
        .maybeSingle();
      if (membershipError) {
        console.error("[realtimekit-call-token] Could not verify community membership:", membershipError.message);
        return json({ error: "Could not verify access to this call" }, 500);
      }
      if (!membership) {
        const { data: community, error: communityError } = await adminClient
          .from("communities")
          .select("owner_id")
          .eq("id", call.community_id)
          .maybeSingle();
        if (communityError || !community || community.owner_id !== user.id) {
          return json({ error: "You are not a member of this community" }, 403);
        }
      }
    }
    if (!group || (group.created_by !== user.id && !group.member_ids?.includes(user.id))) {
      return json({ error: "You are no longer a member of this group call" }, 403);
    }
  }
  const { data: departure, error: departureError } = await adminClient
    .from("call_participant_departures")
    .select("user_id")
    .eq("call_id", callId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (departureError) {
    console.error("[realtimekit-call-token] Could not verify call participation:", departureError.message);
    return json({ error: "Could not verify access to this call" }, 500);
  }
  if (departure) return json({ error: "You have left this call" }, 403);

  const { error: createRowError } = await adminClient
    .from("call_provider_rooms")
    .upsert({ call_id: callId }, { onConflict: "call_id", ignoreDuplicates: true });
  if (createRowError) {
    console.error("[realtimekit-call-token] Could not initialize call room:", createRowError.message);
    return json({ error: "Could not prepare the call room" }, 500);
  }

  const provisioningToken = crypto.randomUUID();
  const { data: claimedRoom, error: claimError } = await adminClient
    .from("call_provider_rooms")
    .update({
      provisioning_token: provisioningToken,
      provisioning_until: new Date(Date.now() + 30_000).toISOString(),
    })
    .eq("call_id", callId)
    .is("meeting_id", null)
    .or(`provisioning_until.is.null,provisioning_until.lt.${new Date().toISOString()}`)
    .select("call_id")
    .maybeSingle();
  if (claimError) {
    console.error("[realtimekit-call-token] Could not claim room provisioning:", claimError.message);
    return json({ error: "Could not prepare the call room" }, 500);
  }

  if (claimedRoom) {
    let meetingId: string | null = null;
    try {
      const meetingResponse = await providerRequest(
        `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/realtime/kit/${encodeURIComponent(appId)}/meetings`,
        apiToken,
        {
          title: "Xeevia call",
          record_on_start: false,
          live_stream_on_start: false,
          persist_chat: false,
          transcribe_on_end: false,
          summarize_on_end: false,
        },
      );
      if (!meetingResponse.ok) {
        console.error("[realtimekit-call-token] Meeting creation failed:", meetingResponse.status);
        return json({ error: "Could not create the call room" }, 502);
      }
      const response = await meetingResponse.json();
      meetingId = typeof response?.data?.id === "string" ? response.data.id : null;
    } catch (error) {
      console.error("[realtimekit-call-token] Meeting creation request failed:", error);
      return json({ error: "Managed call service is temporarily unavailable" }, 502);
    } finally {
      if (!meetingId) {
        await adminClient
          .from("call_provider_rooms")
          .update({ provisioning_token: null, provisioning_until: null })
          .eq("call_id", callId)
          .eq("provisioning_token", provisioningToken);
      }
    }

    if (!meetingId) {
      console.error("[realtimekit-call-token] Meeting response did not contain an ID");
      return json({ error: "Managed call service returned an invalid room" }, 502);
    }

    const { data: savedRoom, error: saveError } = await adminClient
      .from("call_provider_rooms")
      .update({ meeting_id: meetingId, provisioning_token: null, provisioning_until: null })
      .eq("call_id", callId)
      .eq("provisioning_token", provisioningToken)
      .select("meeting_id")
      .maybeSingle();
    if (saveError || !savedRoom) {
      console.error("[realtimekit-call-token] Could not persist call room:", saveError?.message);
      return json({ error: "Could not prepare the call room" }, 500);
    }
  }

  let room: { meeting_id: string } | null = null;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const { data, error } = await adminClient
      .from("call_provider_rooms")
      .select("meeting_id")
      .eq("call_id", callId)
      .maybeSingle();
    if (error) {
      console.error("[realtimekit-call-token] Could not load call room:", error.message);
      return json({ error: "Could not prepare the call room" }, 500);
    }
    if (data?.meeting_id) {
      room = data;
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  if (!room) {
    return json({ error: "Call room is still being prepared; please retry" }, 503);
  }

  const { data: currentCall, error: currentCallError } = await userClient
    .from("active_calls")
    .select("id, caller_id, callee_ids, group_id, community_id, community_channel_id, status")
    .eq("id", callId)
    .maybeSingle();
  if (currentCallError) {
    console.error("[realtimekit-call-token] Could not revalidate call access:", currentCallError.message);
    return json({ error: "Could not verify access to this call" }, 500);
  }
  if (!currentCall
    || !["answered", "connected"].includes(currentCall.status)
    || (currentCall.caller_id !== user.id && !currentCall.callee_ids?.includes(user.id))) {
    return json({ error: "This call is unavailable" }, 403);
  }
  if (currentCall.group_id) {
    const { data: currentGroup, error: currentGroupError } = await adminClient
      .from("group_chats")
      .select("id, created_by, member_ids")
      .eq("id", currentCall.group_id)
      .maybeSingle();
    if (currentGroupError) {
      console.error("[realtimekit-call-token] Could not revalidate group membership:", currentGroupError.message);
      return json({ error: "Could not verify access to this call" }, 500);
    }
    if (!currentGroup || (currentGroup.created_by !== user.id && !currentGroup.member_ids?.includes(user.id))) {
      return json({ error: "You are no longer a member of this group call" }, 403);
    }
  }
  if (currentCall.community_id || currentCall.community_channel_id) {
    const { data: currentChannel, error: currentChannelError } = await adminClient
      .from("community_channels")
      .select("id, community_id, type, deleted_at")
      .eq("id", currentCall.community_channel_id)
      .eq("community_id", currentCall.community_id)
      .maybeSingle();
    if (currentChannelError) {
      return json({ error: "Could not revalidate access to this call" }, 500);
    }
    if (!currentChannel || currentChannel.type !== "voice" || currentChannel.deleted_at) {
      return json({ error: "This community voice room is unavailable" }, 403);
    }
    const { data: currentMembership, error: currentMembershipError } = await adminClient
      .from("community_members")
      .select("user_id")
      .eq("community_id", currentCall.community_id)
      .eq("user_id", user.id)
      .maybeSingle();
    if (currentMembershipError) {
      return json({ error: "Could not revalidate access to this call" }, 500);
    }
    if (!currentMembership) {
      const { data: currentCommunity, error: currentCommunityError } = await adminClient
        .from("communities")
        .select("owner_id")
        .eq("id", currentCall.community_id)
        .maybeSingle();
      if (currentCommunityError || !currentCommunity || currentCommunity.owner_id !== user.id) {
        return json({ error: "You are no longer a member of this community" }, 403);
      }
    }
  }
  const { data: latestDeparture, error: latestDepartureError } = await adminClient
    .from("call_participant_departures")
    .select("user_id")
    .eq("call_id", callId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (latestDepartureError) {
    console.error("[realtimekit-call-token] Could not revalidate call participation:", latestDepartureError.message);
    return json({ error: "Could not verify access to this call" }, 500);
  }
  if (latestDeparture) return json({ error: "You have left this call" }, 403);

  const { data: profile } = await userClient
    .from("profiles")
    .select("full_name, username")
    .eq("id", user.id)
    .maybeSingle();
  const participantName = profile?.full_name || profile?.username || "Xeevia member";
  let participantResponse: Response;
  try {
    participantResponse = await providerRequest(
      `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/realtime/kit/${encodeURIComponent(appId)}/meetings/${encodeURIComponent(room.meeting_id)}/participants`,
      apiToken,
      {
        name: participantName,
        custom_participant_id: user.id,
        preset_name: presetName,
      },
    );
  } catch (error) {
    console.error("[realtimekit-call-token] Participant token request failed:", error);
    return json({ error: "Could not authorize this call participant" }, 502);
  }

  if (!participantResponse.ok) {
    console.error("[realtimekit-call-token] Participant token request failed:", participantResponse.status);
    return json({ error: "Could not authorize this call participant" }, 502);
  }

  let authToken: string;
  try {
    const response = await participantResponse.json();
    authToken = response?.data?.token;
  } catch (error) {
    console.error("[realtimekit-call-token] Invalid participant response:", error);
    return json({ error: "Managed call service returned an invalid participant token" }, 502);
  }
  if (typeof authToken !== "string" || !authToken) {
    console.error("[realtimekit-call-token] Participant response did not contain a token");
    return json({ error: "Managed call service returned an invalid participant token" }, 502);
  }

  return json({ authToken, meetingId: room.meeting_id });
});
