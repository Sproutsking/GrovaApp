import React, { useEffect, useState } from "react";
import { supabase } from "../../services/config/supabase";

const PENDING_LINK_KEY = "xeevia_pending_identity_link";

const STYLES = `
  @keyframes linkCbSpin { to { transform: rotate(360deg); } }
  @keyframes linkCbFade { from { opacity: 0; } to { opacity: 1; } }
`;

export default function LinkIdentityCallback() {
  const [status, setStatus] = useState("loading");
  const [message, setMessage] = useState("Completing identity connection…");

  useEffect(() => {
    let mounted = true;

    const complete = async () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const error = params.get("error_description") || params.get("error");
        if (error) {
          const decodedError = decodeURIComponent(error).replace(/\+/g, " ");
          if (/identity.*(already|exists)|already.*identity/i.test(decodedError)) {
            throw new Error("That provider account is already connected to another Xeevia account.");
          }
          throw new Error(decodedError);
        }

        const code = params.get("code");
        if (!code) throw new Error("The provider callback did not include an authorization code.");
        const { data: exchanged, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
        if (exchangeError) throw exchangeError;
        if (!exchanged?.session) throw new Error("The provider session could not be established.");

        const { data, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;
        if (!data?.session) throw new Error("Your session expired. Sign in again before connecting an identity.");

        const { data: userData, error: userError } = await supabase.auth.getUser();
        if (userError) throw userError;
        const pendingRaw = sessionStorage.getItem(PENDING_LINK_KEY);
        const pending = pendingRaw ? JSON.parse(pendingRaw) : null;
        if (!pending || pending.userId !== userData?.user?.id || Date.now() - pending.startedAt > 10 * 60 * 1000) {
          throw new Error("This identity link expired or belongs to a different Xeevia account. Start the connection again.");
        }
        const latestIdentity = userData?.user?.identities?.at(-1);
        if (!latestIdentity) throw new Error("The provider identity could not be confirmed.");

        const expectedProviders = {
          x: ["x", "twitter"],
          linkedin: ["linkedin", "linkedin_oidc"],
          instagram: ["instagram", "facebook"],
        }[pending.platform] || [pending.platform];
        if (!expectedProviders.includes(latestIdentity.provider)) {
          throw new Error("The returned provider did not match the identity you selected.");
        }

        const platformUserId = latestIdentity.identity_data?.user_name
          || latestIdentity.identity_data?.preferred_username
          || latestIdentity.identity_data?.sub
          || latestIdentity.id;
        const providerToken = data.session.provider_token || exchanged.session.provider_token;
        const providerRefreshToken = data.session.provider_refresh_token || exchanged.session.provider_refresh_token || null;
        if (pending.platform === "x" && providerToken && providerRefreshToken) {
          const { data: connectionData, error: connectionError } = await supabase.functions.invoke("x-social-connection", {
            body: {
              action: "authorize",
              accessToken: providerToken,
              refreshToken: providerRefreshToken,
              expiresIn: data.session.provider_token_expires_in || exchanged.session.provider_token_expires_in || 7200,
            },
          });
          if (connectionError) throw new Error(connectionError.message || "X posting authorization could not be saved.");
          if (!connectionData?.success) throw new Error("X authorized, but its posting connection could not be confirmed.");
        } else {
          const { error: connectionError } = await supabase.from("connections").upsert({
            user_id: userData.user.id,
            provider: pending.platform,
            platform_user_id: platformUserId,
            auth_status: "active",
            connected_via: "supabase_identity",
          }, { onConflict: "user_id,provider" });
          if (connectionError) throw new Error(`Identity verified, but connection tracking failed: ${connectionError.message}`);
        }

        if (pending.platform !== "x" && providerToken) {
          const { data: connection, error: connectionLookupError } = await supabase.from("connections")
            .select("id")
            .eq("user_id", userData.user.id)
            .eq("provider", pending.platform)
            .single();
          if (connectionLookupError) {
            throw new Error(`Identity connected, but the connection record could not be loaded: ${connectionLookupError.message}`);
          }
          const { error: tokenError } = await supabase.from("tokens").upsert({
            connection_id: connection.id,
            encrypted_token: providerToken,
            refresh_token: providerRefreshToken,
            expires_at: null,
            revoked: false,
          }, { onConflict: "connection_id" });
          if (tokenError) throw new Error(`Identity connected, but permission storage failed: ${tokenError.message}`);
        }
        sessionStorage.removeItem(PENDING_LINK_KEY);

        if (!mounted) return;
        setStatus("success");
        setMessage(pending.platform === "x" && (!providerToken || !providerRefreshToken)
          ? "Your X identity is linked. Approve posting from Account → Identity whenever you are ready."
          : providerToken
            ? `${pending.platform} is now connected to this Xeevia account.`
            : `${pending.platform} is linked. Posting access was not granted, so reconnect with publishing permissions to publish.`);
        window.history.replaceState({}, "", "/");
        window.setTimeout(() => { window.location.href = "/"; }, 650);
      } catch (error) {
        if (!mounted) return;
        sessionStorage.removeItem(PENDING_LINK_KEY);
        setStatus("error");
        setMessage(error?.message || "The identity could not be connected.");
        window.setTimeout(() => { window.location.href = "/"; }, 2600);
      }
    };

    complete();
    return () => { mounted = false; };
  }, []);

  return (
    <>
      <style>{STYLES}</style>
      <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 24, background: "#080808", color: "#f5f5f5", fontFamily: "inherit", animation: "linkCbFade .25s ease" }}>
        <section style={{ width: "min(420px, 100%)", textAlign: "center" }}>
          {status === "loading" && <div style={{ width: 42, height: 42, margin: "0 auto 18px", border: "3px solid rgba(163,230,53,.14)", borderTopColor: "#a3e635", borderRadius: "50%", animation: "linkCbSpin .75s linear infinite" }} />}
          <div style={{ fontSize: 19, fontWeight: 800, color: status === "error" ? "#f87171" : "#a3e635" }}>{status === "error" ? "Connection not completed" : status === "success" ? "Identity connected" : "Connecting identity"}</div>
          <p style={{ margin: "10px auto 0", color: "#a1a1aa", fontSize: 14, lineHeight: 1.6 }}>{message}</p>
        </section>
      </main>
    </>
  );
}