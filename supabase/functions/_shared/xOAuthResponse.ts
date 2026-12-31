type XOAuthTokenResponse = {
  error?: unknown;
  error_description?: unknown;
  access_token?: unknown;
};

type RefreshFailure =
  | { kind: "reauthorization"; message: string }
  | { kind: "provider_error"; message: string }
  | { kind: "invalid_response"; message: string };

export function classifyRefreshFailure(
  status: number,
  result: XOAuthTokenResponse | null,
): RefreshFailure | null {
  if (result?.error === "invalid_grant") {
    return {
      kind: "reauthorization",
      message: "X authorization expired or was revoked. Reauthorize X posting from Account → Identity.",
    };
  }

  if (status < 200 || status >= 300) {
    const providerMessage = typeof result?.error_description === "string"
      ? `: ${result.error_description}`
      : "";
    return {
      kind: "provider_error",
      message: `X token refresh failed with HTTP ${status}${providerMessage}`,
    };
  }

  if (typeof result?.access_token !== "string" || !result.access_token) {
    return {
      kind: "invalid_response",
      message: "X returned an invalid token-refresh response.",
    };
  }

  return null;
}
