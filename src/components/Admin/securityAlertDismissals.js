export async function loadSecurityAlertState(client) {
  const [alertsResult, dismissalsResult] = await Promise.all([
    client
      .from("security_alerts")
      .select("*, viewers:security_alert_viewers(admin_user_id)")
      .order("created_at", { ascending: false })
      .limit(100),
    client.from("security_alert_dismissals").select("alert_id"),
  ]);
  if (alertsResult.error) throw alertsResult.error;
  if (dismissalsResult.error) throw dismissalsResult.error;

  return {
    alerts: alertsResult.data || [],
    dismissedAlertIds: (dismissalsResult.data || []).map(({ alert_id }) => alert_id),
  };
}

export async function persistSecurityAlertDismissal(client, id) {
  const { error } = await client.rpc("dismiss_security_alert", { p_alert_id: id });
  if (error) throw new Error(error.message || "Failed to dismiss security alert.");
}
