export function isOAuthCallbackUrl(rawUrl = "") {
  try {
    const input = typeof rawUrl === "string" ? rawUrl : String(rawUrl || "");
    const fallback = input.startsWith("?") || input.startsWith("#") ? `https://app.local${input}` : input;
    const url = new URL(fallback, "https://app.local");
    const params = new URLSearchParams(`${url.search.slice(1)}&${url.hash.slice(1)}`);

    if (params.has("error") || params.has("error_code")) {
      return false;
    }

    const code = params.get("code");
    return Boolean(code && code.trim().length > 0);
  } catch {
    return false;
  }
}

export function getOAuthCallbackError(rawUrl = "") {
  try {
    const input = typeof rawUrl === "string" ? rawUrl : String(rawUrl || "");
    const fallback = input.startsWith("?") || input.startsWith("#") ? `https://app.local${input}` : input;
    const url = new URL(fallback, "https://app.local");
    const params = new URLSearchParams(`${url.search.slice(1)}&${url.hash.slice(1)}`);
    if (!params.has("error") && !params.has("error_code")) return null;
    return (params.get("error_description")
      || params.get("error_code")
      || params.get("error")
      || "OAuth sign-in was not completed.").replace(/\+/g, " ");
  } catch {
    return null;
  }
}

export function cleanOAuthCallbackParams(rawUrl = "") {
  try {
    const input = typeof rawUrl === "string" ? rawUrl : String(rawUrl || "");
    const fallback = input.startsWith("?") || input.startsWith("#") ? `https://app.local${input}` : input;
    const url = new URL(fallback, "https://app.local");

    ["error", "error_code", "error_description", "state", "code"].forEach((key) => {
      url.searchParams.delete(key);
    });

    const hashParams = new URLSearchParams(url.hash.slice(1));
    ["error", "error_code", "error_description", "state", "code"].forEach((key) => {
      hashParams.delete(key);
    });
    url.hash = hashParams.toString();

    return url;
  } catch {
    return new URL("https://app.local");
  }
}
