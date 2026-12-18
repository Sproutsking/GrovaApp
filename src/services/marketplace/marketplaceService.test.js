jest.mock("../config/supabase", () => ({
  supabase: {
    functions: { invoke: jest.fn() },
    from: jest.fn(),
  },
}));

import { supabase } from "../config/supabase";
import marketplaceService from "./marketplaceService";

const makeQuery = (result) => {
  const query = {};
  ["select", "eq", "order", "limit", "in"].forEach((method) => {
    query[method] = jest.fn(() => query);
  });
  query.then = (resolve, reject) => Promise.resolve(result).then(resolve, reject);
  return query;
};

describe("marketplaceService", () => {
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

  describe("marketplaceService marketplace data", () => {
    beforeEach(() => jest.clearAllMocks());

    it("explains how to restore a missing Marketplace table", async () => {
      supabase.from.mockReturnValue(makeQuery({
        data: null,
        error: {
          code: "PGRST205",
          message: "Could not find the table 'public.marketplace_wishlist' in the schema cache",
        },
      }));

      await expect(marketplaceService.getWishlist("buyer-id"))
        .rejects.toThrow("Apply Supabase migration 163_marketplace.sql");
    });

    it("returns featured store product counts from the related product aggregate", async () => {
      supabase.from
        .mockReturnValueOnce(makeQuery({
          data: [{ id: "store-id", marketplace_products: [{ count: 4 }] }],
          error: null,
        }))
        .mockReturnValueOnce(makeQuery({
          data: [{ id: "product-id", store_id: "store-id", name: "Featured product" }],
          error: null,
        }));

      const stores = await marketplaceService.getFeaturedStores();

      expect(stores[0].product_count).toBe(4);
      expect(stores[0].products[0].id).toBe("product-id");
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
