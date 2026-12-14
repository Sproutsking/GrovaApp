import {
  getCorsHeaders,
  requireAuth,
  supabaseAdmin,
  checkPaymentRateLimit,
  validateEnv,
  AuthError,
} from "../_shared/payments.ts";
import { getAllowedPaymentCallbackUrl } from "../_shared/paymentCallback.ts";

const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function respond(req: Request, body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
  });
}

async function cancelOrder(db: ReturnType<typeof supabaseAdmin>, orderId: string): Promise<void> {
  const { data, error } = await db.rpc("cancel_marketplace_order", { p_order_id: orderId });
  if (error || data !== true) {
    console.error(`[marketplace-checkout] Could not release order ${orderId}:`, error?.message || "Order was not cancelled");
  }
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") return new Response(null, { headers: getCorsHeaders(req) });
  if (req.method !== "POST") return respond(req, { error: "Method not allowed" }, 405);

  const envError = validateEnv(["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "PAYSTACK_SECRET_KEY"]);
  if (envError) return envError;

  let userId: string;
  let email: string;
  try {
    ({ userId, email } = await requireAuth(req));
  } catch (error) {
    const code = error instanceof AuthError ? error.code : "UNAUTHORIZED";
    const status = code === "SERVER_MISCONFIGURED" ? 503 : 401;
    return respond(req, { error: error instanceof Error ? error.message : "Unauthorized", code }, status);
  }

  if (!(await checkPaymentRateLimit(userId))) {
    return respond(req, { error: "Too many payment attempts. Please wait a few minutes." }, 429);
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return respond(req, { error: "Invalid JSON body" }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return respond(req, { error: "Invalid checkout request" }, 400);
  }

  const idempotencyKey = String(body.idempotency_key ?? "");
  const callbackOrigins = [
    Deno.env.get("PAYMENT_CALLBACK_ORIGINS") ?? "",
    Deno.env.get("ALLOWED_ORIGIN") ?? "",
  ].join(",");
  const safeCallbackUrl = getAllowedPaymentCallbackUrl(body.callback_url, callbackOrigins);
  const address = body.shipping_address;
  const items = body.items;

  if (!uuidV4.test(idempotencyKey) || !safeCallbackUrl || !Array.isArray(items) || items.length < 1 || items.length > 30) {
    return respond(req, { error: "Invalid checkout request" }, 400);
  }

  const normalizedItems: Array<{ product_id: string; quantity: number }> = [];
  for (const item of items) {
    const productId = String(item?.product_id ?? "");
    const quantity = Number(item?.quantity);
    if (!uuidV4.test(productId) || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
      return respond(req, { error: "One or more cart items are invalid" }, 400);
    }
    normalizedItems.push({ product_id: productId, quantity });
  }

  if (!address || typeof address !== "object" || Array.isArray(address)) {
    return respond(req, { error: "Shipping details are required" }, 400);
  }
  const addressFields = ["recipient", "phone", "street", "city", "region", "country"];
  const shippingAddress: Record<string, string> = {};
  for (const field of addressFields) {
    const value = String((address as Record<string, unknown>)[field] ?? "").trim();
    if (!value || value.length > 200) {
      return respond(req, { error: `Enter a valid ${field} for delivery` }, 400);
    }
    shippingAddress[field] = value;
  }

  const db = supabaseAdmin();
  const { data: orderData, error: orderError } = await db.rpc("create_marketplace_order", {
    p_user_id: userId,
    p_idempotency_key: idempotencyKey,
    p_items: normalizedItems,
    p_shipping_address: shippingAddress,
  });
  if (orderError || !orderData?.id) {
    console.error("[marketplace-checkout] Could not reserve order:", orderError?.message);
    return respond(req, { error: orderError?.message || "Could not reserve this order" }, 409);
  }

  if (orderData.checkout_url) {
    return respond(req, {
      order_id: orderData.id,
      authorization_url: orderData.checkout_url,
      reference: orderData.provider_reference,
      amount_minor: orderData.total_minor,
    });
  }

  const reference = `xv_mp_${String(orderData.id).replace(/-/g, "")}`;
  const callback = new URL(safeCallbackUrl);
  callback.searchParams.set("marketplace_order", String(orderData.id));
  const amount = Number(orderData.total_minor);
  if (!Number.isSafeInteger(amount) || amount < 1) {
    await cancelOrder(db, String(orderData.id));
    return respond(req, { error: "Invalid order total" }, 500);
  }

  const { data: referenceSaved, error: referenceError } = await db.rpc("set_marketplace_checkout", {
    p_order_id: orderData.id,
    p_user_id: userId,
    p_reference: reference,
    p_checkout_url: "",
  });
  if (referenceError || referenceSaved !== true) {
    await cancelOrder(db, String(orderData.id));
    console.error("[marketplace-checkout] Could not reserve payment reference:", referenceError?.message);
    return respond(req, { error: "Could not safely reserve this payment attempt." }, 503);
  }

  let paystackResponse: Response;
  try {
    paystackResponse = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${Deno.env.get("PAYSTACK_SECRET_KEY")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email,
        amount,
        currency: "NGN",
        reference,
        callback_url: callback.toString(),
        metadata: {
          purchase_kind: "marketplace",
          marketplace_order_id: orderData.id,
          user_id: userId,
          custom_fields: [
            { display_name: "Purchase", variable_name: "purchase_kind", value: "Xeevia Marketplace" },
            { display_name: "Order", variable_name: "marketplace_order_id", value: orderData.id },
          ],
        },
      }),
    });
  } catch (error) {
    await cancelOrder(db, String(orderData.id));
    console.error("[marketplace-checkout] Paystack request failed:", error);
    return respond(req, { error: "Could not connect to Paystack. Please try again." }, 502);
  }

  const paymentResult = await paystackResponse.json().catch(() => null);
  const authorizationUrl = paymentResult?.data?.authorization_url;
  if (!paystackResponse.ok || paymentResult?.status !== true || typeof authorizationUrl !== "string") {
    await cancelOrder(db, String(orderData.id));
    console.error("[marketplace-checkout] Paystack rejected checkout:", paymentResult?.message);
    return respond(req, { error: paymentResult?.message || "Paystack could not start checkout" }, 502);
  }

  const { data: checkoutSaved, error: checkoutError } = await db.rpc("set_marketplace_checkout", {
    p_order_id: orderData.id,
    p_user_id: userId,
    p_reference: reference,
    p_checkout_url: authorizationUrl,
  });
  if (checkoutError || checkoutSaved !== true) {
    console.error("[marketplace-checkout] Could not save checkout reference:", checkoutError?.message);
    return respond(req, { error: "Could not save your checkout. Please contact support before retrying." }, 503);
  }

  return respond(req, {
    order_id: orderData.id,
    authorization_url: authorizationUrl,
    reference,
    amount_minor: amount,
  });
});
