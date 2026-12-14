jest.mock("../config/supabase", () => ({
  supabase: {
    functions: { invoke: jest.fn() },
  },
}));

import { supabase } from "../config/supabase";
import marketplaceService from "./marketplaceService";

describe("marketplaceService.checkout", () => {
  beforeEach(() => jest.clearAllMocks());

  it("sends product ids and quantities to server-side price resolution", async () => {
    supabase.functions.invoke.mockResolvedValue({
      data: {
        order_id: "order-id",
        authorization_url: "https://checkout.paystack.com/example",
        amount_minor: 12500,
      },
      error: null,
    });

    await marketplaceService.checkout({
      items: [{ productId: "product-id", quantity: 2, price_minor: 1 }],
      shippingAddress: { recipient: "Buyer" },
      idempotencyKey: "checkout-key",
    });

    expect(supabase.functions.invoke).toHaveBeenCalledWith("marketplace-create-checkout", {
      body: {
        items: [{ product_id: "product-id", quantity: 2 }],
        shipping_address: { recipient: "Buyer" },
        idempotency_key: "checkout-key",
        callback_url: `${window.location.origin}${window.location.pathname}`,
      },
    });
  });

  it("surfaces the checkout error returned by the Edge Function", async () => {
    const response = { json: jest.fn().mockResolvedValue({ error: "Not enough stock" }) };
    supabase.functions.invoke.mockResolvedValue({
      data: null,
      error: { message: "Edge Function returned a non-2xx status code", context: response },
    });

    await expect(marketplaceService.checkout({
      items: [],
      shippingAddress: {},
      idempotencyKey: "checkout-key",
    })).rejects.toThrow("Not enough stock");
  });
});
