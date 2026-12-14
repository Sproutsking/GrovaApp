export const createCallRetry = (call) => {
  const type = call?.type || call?.callType || "audio";
  const target = [call?.user, call?.caller, {
    id: call?.calleeId || call?.callerId,
    full_name: call?.callerName || call?.name,
    avatar_id: call?.callerAvatarId || call?.callerAvId,
  }].find((candidate) => candidate?.id);
  const participants = Array.isArray(call?.participants) ? call.participants : [];
  const isGroup = type === "group" || type === "group-video";

  if (!target && (!isGroup || !participants.some((participant) => participant?.id))) return null;

  return {
    callId: `call_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    name: call?.name || target?.full_name || call?.callerName || "Unknown",
    type,
    outgoing: true,
    calleeId: target?.id,
    user: target,
    ...(participants.length ? { participants } : {}),
  };
};
