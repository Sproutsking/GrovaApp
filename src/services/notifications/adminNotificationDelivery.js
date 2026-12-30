const AUDIENCE_PAGE_SIZE = 500;
const RECIPIENT_BATCH_SIZE = 100;

export async function deliverAdminNotification(client, notif) {
  const targetType = notif.targetType || notif.target_type || "all";
  const title = String(notif.title || "").trim();
  const body = String(notif.message || notif.body || "").trim();
  const type = notif.type || "info";
  const agentId = notif.agentId || notif.agent_id || "xeevia";
  const agentName = notif.agentName || notif.agent_name || "Xeevia";
  const agentIcon = notif.agentIcon || notif.agent_icon || "⚡";
  if (!title || !body) throw new Error("Title and message are required.");
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi?.randomUUID && !cryptoApi?.getRandomValues) {
    throw new Error("Secure broadcast IDs are not available in this browser.");
  }
  const broadcastId = cryptoApi.randomUUID
    ? cryptoApi.randomUUID()
    : (() => {
      const bytes = cryptoApi.getRandomValues(new Uint8Array(16));
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
      return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    })();

  let userIds = [];
  let targetEmails = [];
  if (targetType === "specific") {
    targetEmails = [...new Set((notif.targetEmails || [])
      .map((email) => String(email).trim().toLowerCase())
      .filter(Boolean))];
    if (!targetEmails.length) throw new Error("Enter at least one user email.");

    const matches = [];
    for (let i = 0; i < targetEmails.length; i += RECIPIENT_BATCH_SIZE) {
      const emailBatch = targetEmails.slice(i, i + RECIPIENT_BATCH_SIZE);
      const { data, error } = await client
        .from("profiles")
        .select("id,email")
        .in("email", emailBatch)
        .eq("account_status", "active")
        .is("deleted_at", null);
      if (error) throw error;
      matches.push(...(data || []));
    }

    const matchedEmails = new Set(matches.map((profile) => profile.email?.toLowerCase()));
    const missingEmails = targetEmails.filter((email) => !matchedEmails.has(email));
    if (missingEmails.length) {
      throw new Error(`No active user account found for: ${missingEmails.join(", ")}`);
    }
    userIds = [...new Set(matches.map((profile) => profile.id))];
  } else {
    if (!["all", "vip", "pro"].includes(targetType)) {
      throw new Error("Choose a supported notification audience.");
    }

    for (let offset = 0; ; offset += AUDIENCE_PAGE_SIZE) {
      let query = client
        .from("profiles")
        .select("id")
        .eq("account_status", "active")
        .is("deleted_at", null);
      if (targetType === "vip") query = query.eq("subscription_tier", "vip");
      if (targetType === "pro") query = query.eq("is_pro", true);
      const { data, error } = await query.range(offset, offset + AUDIENCE_PAGE_SIZE - 1);
      if (error) throw error;
      const page = data || [];
      userIds.push(...page.map((profile) => profile.id));
      if (page.length < AUDIENCE_PAGE_SIZE) break;
    }
  }

  if (!userIds.length) throw new Error("No active users match this audience.");

  let delivered = 0;
  let deliveryError = null;
  for (let i = 0; i < userIds.length; i += RECIPIENT_BATCH_SIZE) {
    const recipientIds = userIds.slice(i, i + RECIPIENT_BATCH_SIZE);
    const notifications = recipientIds.map((recipientId) => ({
      recipient_user_id: recipientId,
      message: `${title}: ${body}`,
      metadata: {
        category: "system",
        admin_notification: true,
        sender_name: agentName,
        sender_logo_url: "/logo192.png",
        notif_type: type,
        title,
        body,
        agent_id: agentId,
        agent_name: agentName,
        agent_icon: agentIcon,
      },
    }));
    const { data, error } = await client.rpc(
      "admin_insert_broadcast_notifications",
      { p_notifications: notifications, p_broadcast_id: broadcastId },
    );
    if (error) {
      deliveryError = error;
      break;
    }
    if (data !== recipientIds.length) {
      deliveryError = new Error(
        `Database acknowledged ${data ?? 0} of ${recipientIds.length} notifications.`,
      );
      break;
    }
    delivered += data;
  }

  const { error: logError } = await client.from("push_notifications").insert({
    title,
    body,
    target_type: targetType,
    target_ids: targetEmails,
    type,
    sent_by_name: notif.sentByName,
    sent_by: notif.sentById,
    reach: delivered,
    sent_at: new Date().toISOString(),
  });
  if (logError) {
    throw new Error(
      `Delivered to ${delivered} of ${userIds.length} users, but the send history could not be saved: ${logError.message}`,
    );
  }
  if (deliveryError) {
    throw new Error(
      `Notification delivery stopped after ${delivered} of ${userIds.length} users: ${deliveryError.message}`,
    );
  }

  return { reach: delivered, total: userIds.length };
}
