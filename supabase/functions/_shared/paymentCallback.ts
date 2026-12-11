const DEFAULT_PAYMENT_CALLBACK_ORIGINS = ["https://app.xeevia.com"];

function parseAllowedOrigin(value: string): string | null {
  try {
    const url = new URL(value.trim());
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    ) {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
}

export function getAllowedPaymentCallbackUrl(
  callbackUrl: unknown,
  configuredOrigins = "",
): string | null {
  if (typeof callbackUrl !== "string") return null;

  let url: URL;
  try {
    url = new URL(callbackUrl);
  } catch {
    return null;
  }

  if (url.protocol !== "https:" || url.username || url.password) return null;

  const allowedOrigins = new Set(DEFAULT_PAYMENT_CALLBACK_ORIGINS);
  for (const candidate of configuredOrigins.split(",")) {
    const origin = parseAllowedOrigin(candidate);
    if (origin) allowedOrigins.add(origin);
  }
  if (!allowedOrigins.has(url.origin)) return null;

  url.search = "";
  url.hash = "";
  return url.toString();
}
