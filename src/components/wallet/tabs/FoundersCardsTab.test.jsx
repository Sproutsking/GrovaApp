import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import FoundersCardsTab from "./FoundersCardsTab";
import { foundersCardService } from "../../../services/foundersCardService";
import { requestCardanoPayment } from "../../../services/auth/paymentService";

jest.mock("../../../services/foundersCardService", () => ({
  foundersCardService: {
    getCatalog: jest.fn(),
    getMyCards: jest.fn(),
    subscribeToCatalogUpdates: jest.fn(),
    reservePurchase: jest.fn(),
    getOrder: jest.fn(),
    transferCard: jest.fn(),
  },
}));

jest.mock("../../../services/auth/paymentService", () => ({
  createPaystackTransaction: jest.fn(),
  requestWalletPayment: jest.fn(),
  requestSolanaPayment: jest.fn(),
  requestCardanoPayment: jest.fn(),
  verifyWeb3Payment: jest.fn(),
}));

let catalogUpdateCallback;

function createCatalog({ registryReady = true, supply = 30, saleEnabled = true, listPrice = 12 } = {}) {
  const cards = registryReady
    ? Array.from({ length: supply }, (_, index) => ({
        tier: "Silver",
        serial: supply - index,
        supply,
        serial_display: `#${String(supply - index).padStart(6, "0")}/${String(supply).padStart(4, "0")}`,
        status: "available",
      }))
    : [];
  return {
    tiers: [{
      tier: "Silver",
      supply,
      list_price: listPrice,
      price_currency: "USD",
      max_per_user: 5,
      sale_enabled: saleEnabled,
      available: registryReady ? supply : 0,
      reserved: 0,
      owned: 0,
    }],
    cards,
  };
}

describe("FoundersCardsTab supply gallery", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    foundersCardService.getCatalog.mockResolvedValue(createCatalog());
    foundersCardService.getMyCards.mockResolvedValue([]);
    foundersCardService.subscribeToCatalogUpdates.mockImplementation((onUpdate) => {
      catalogUpdateCallback = onUpdate;
      return jest.fn();
    });
  });

  it("uses the available mobile wallet area for the collection screen too", async () => {
    render(<FoundersCardsTab setActiveTab={jest.fn()} />);

    expect(await screen.findByText("Balances")).toBeInTheDocument();
    expect(screen.getByRole("main")).toHaveClass("fc-page-mobile-fullscreen");
  });

  it("sorts registered serials and paginates instead of rendering the whole supply", async () => {
    const { container } = render(<FoundersCardsTab setActiveTab={jest.fn()} initialScreen="marketplace" />);
    const silverTier = await screen.findByRole("button", { name: /Silver/ });
    expect(silverTier.style.getPropertyValue("--fc-backdrop")).toBe("#b9c2c6");
    expect(silverTier.querySelector(".fc-tier-crest img"))
      .toHaveAttribute("src", "/xeevia-crest.png");
    const issuedProgress = silverTier.querySelector('[role="progressbar"]');
    expect(issuedProgress).toHaveAttribute("aria-label", "Silver cards issued");
    expect(issuedProgress).toHaveAttribute("aria-valuemax", "30");
    expect(issuedProgress).toHaveAttribute("aria-valuenow", "0");
    expect(silverTier.querySelector(".fc-progress span")).toHaveStyle({ width: "0%" });
    expect(silverTier.closest("main").querySelector("style").textContent)
      .toContain("@keyframes fc-progress-scan");
    fireEvent.click(silverTier);

    expect(screen.getByRole("main")).toHaveClass("fc-page-mobile-fullscreen", "fc-market-tier-page");
    await waitFor(() => {
      expect(screen.getAllByRole("img", { name: /Silver card/ })).toHaveLength(24);
    });
    expect(screen.getByRole("img", { name: /Silver card #000001\/0030/ }).style.getPropertyValue("--fc-backdrop"))
      .toBe("#b9c2c6");
    expect(container.querySelectorAll(".fc-preview-crest img[src='/xeevia-crest.png']")).toHaveLength(24);
    expect(screen.getByRole("img", { name: /Silver card #000001\/0030/ })).toBeInTheDocument();
    expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Next supply page" }));
    expect(screen.getAllByRole("img", { name: /Silver card/ })).toHaveLength(6);
    expect(screen.getByRole("img", { name: /Silver card #000025\/0030/ })).toBeInTheDocument();
  });

  it("shifts unminted Diamond previews and keeps each minted color fixed", async () => {
    foundersCardService.getCatalog.mockResolvedValue({
      tiers: [{
        tier: "Diamond",
        supply: 3,
        list_price: 50,
        price_currency: "USD",
        max_per_user: 1,
        sale_enabled: true,
        available: 2,
        reserved: 0,
        owned: 1,
      }],
      cards: [
        { tier: "Diamond", serial: 1, supply: 3, serial_display: "#000001/0003", status: "available" },
        { tier: "Diamond", serial: 2, supply: 3, serial_display: "#000002/0003", status: "owned", diamond_color: "Ruby" },
        { tier: "Diamond", serial: 3, supply: 3, serial_display: "#000003/0003", status: "available" },
      ],
    });

    const { container } = render(<FoundersCardsTab setActiveTab={jest.fn()} initialScreen="marketplace" />);
    fireEvent.click(await screen.findByRole("button", { name: /Diamond/ }));

    const firstAvailable = screen.getByRole("img", { name: /Diamond card #000001\/0003/ });
    const mintedCard = screen.getByRole("img", { name: /Diamond card #000002\/0003/ });
    const secondAvailable = screen.getByRole("img", { name: /Diamond card #000003\/0003/ });

    expect(firstAvailable).toHaveClass("available");
    expect(secondAvailable).toHaveClass("available");
    expect(firstAvailable.style.getPropertyValue("--fc-diamond-delay")).toBe("0s");
    expect(secondAvailable.style.getPropertyValue("--fc-diamond-delay")).toBe("-9s");
    expect(mintedCard).toHaveClass("owned");
    expect(mintedCard.style.getPropertyValue("--fc-diamond-color")).toBe("#873e55");
    expect(container.querySelector("style").textContent).toContain("@keyframes fc-diamond-spectrum");
    expect(container.querySelector("style").textContent).toContain("@media(prefers-reduced-motion:reduce)");
  });

  it("keeps the VIP preview finish without the black-label series text", async () => {
    foundersCardService.getCatalog.mockResolvedValue({
      tiers: [{
        tier: "VIP",
        supply: 1,
        list_price: 500,
        price_currency: "USD",
        max_per_user: 1,
        sale_enabled: true,
        available: 1,
        reserved: 0,
        owned: 0,
      }],
      cards: [{
        tier: "VIP",
        serial: 1,
        supply: 1,
        serial_display: "#000001/0001",
        status: "available",
      }],
    });

    const { container } = render(<FoundersCardsTab setActiveTab={jest.fn()} initialScreen="marketplace" />);
    fireEvent.click(await screen.findByRole("button", { name: /VIP/ }));

    expect(screen.queryByText(/BLACK LABEL|OCEAN SERIES/i)).not.toBeInTheDocument();
    expect(container.querySelector(".fc-preview-watermark.vip svg")).toBeInTheDocument();
    expect(container.querySelector("style").textContent)
      .toContain(".fc-preview[data-tier=\"vip\"].available{border-color:var(--fc-highlight)");
  });

  it("keeps purchase controls closed until opened and dismisses the dialog with Escape", async () => {
    render(<FoundersCardsTab setActiveTab={jest.fn()} initialScreen="marketplace" />);
    fireEvent.click(await screen.findByRole("button", { name: /Silver/ }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const openButton = screen.getByRole("button", { name: "Open purchase options for Silver card" });
    fireEvent.click(openButton);
    expect(screen.getByRole("dialog", { name: "Silver Founders Card" })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("keeps unregistered serials as labeled previews and disables purchase", async () => {
    foundersCardService.getCatalog.mockResolvedValue(createCatalog({ registryReady: false, supply: 30 }));
    render(<FoundersCardsTab setActiveTab={jest.fn()} initialScreen="marketplace" />);
    fireEvent.click(await screen.findByRole("button", { name: /Silver/ }));

    expect(await screen.findByText("Serial preview")).toBeInTheDocument();
    expect(screen.getAllByRole("img", { name: /Silver card/ })).toHaveLength(24);
    fireEvent.click(screen.getByRole("button", { name: "Open purchase options for Silver card" }));
    expect(screen.getByRole("button", { name: "Inventory pending" })).toBeDisabled();
  });

  it("offers a clear fiat or crypto choice and reveals the EVM network selector", async () => {
    render(<FoundersCardsTab setActiveTab={jest.fn()} initialScreen="marketplace" />);
    fireEvent.click(await screen.findByRole("button", { name: /Silver/ }));
    fireEvent.click(screen.getByRole("button", { name: "Open purchase options for Silver card" }));

    expect(screen.getByRole("radio", { name: /Fiat/ })).toBeChecked();
    fireEvent.click(screen.getByRole("radio", { name: /Crypto/ }));

    expect(screen.getByRole("radio", { name: /Crypto/ })).toBeChecked();
    expect(screen.getByLabelText("Network")).toBeInTheDocument();
  });

  it("switches the network and asset choices for Solana and Cardano", async () => {
    render(<FoundersCardsTab setActiveTab={jest.fn()} initialScreen="marketplace" />);
    fireEvent.click(await screen.findByRole("button", { name: /Silver/ }));
    fireEvent.click(screen.getByRole("button", { name: "Open purchase options for Silver card" }));
    fireEvent.click(screen.getByRole("radio", { name: /Crypto/ }));

    fireEvent.change(screen.getByLabelText("Network family"), { target: { value: "SOLANA" } });
    expect(screen.getByLabelText("Network")).toHaveValue("solana");
    expect(screen.getByLabelText("Asset")).toHaveValue("USDC");

    fireEvent.change(screen.getByLabelText("Network family"), { target: { value: "CARDANO" } });
    expect(screen.getByLabelText("Network")).toHaveValue("cardano");
    expect(screen.getByLabelText("Asset")).toHaveValue("ADA");
  });

  it("routes Cardano checkout through the order's server-quoted ADA payment flow", async () => {
    foundersCardService.reservePurchase.mockResolvedValue({
      order_id: "order-123",
      total_price: 12,
    });
    requestCardanoPayment.mockResolvedValue({ success: true });

    render(<FoundersCardsTab setActiveTab={jest.fn()} initialScreen="marketplace" />);
    fireEvent.click(await screen.findByRole("button", { name: /Silver/ }));
    fireEvent.click(screen.getByRole("button", { name: "Open purchase options for Silver card" }));
    fireEvent.click(screen.getByRole("radio", { name: /Crypto/ }));
    fireEvent.change(screen.getByLabelText("Network family"), { target: { value: "CARDANO" } });
    fireEvent.click(screen.getByRole("button", { name: "Reserve & pay" }));

    await waitFor(() => {
      expect(requestCardanoPayment).toHaveBeenCalledWith({
        foundersOrderId: "order-123",
        amountUSD: 12,
        onStep: expect.any(Function),
      });
    });
  });

  it("refreshes the open marketplace when a CEO changes tier sales or pricing", async () => {
    render(<FoundersCardsTab setActiveTab={jest.fn()} initialScreen="marketplace" />);
    fireEvent.click(await screen.findByRole("button", { name: /Silver/ }));
    fireEvent.click(screen.getByRole("button", { name: "Open purchase options for Silver card" }));
    expect(await screen.findByRole("button", { name: "Reserve & pay" })).toBeEnabled();

    foundersCardService.getCatalog.mockResolvedValue(
      createCatalog({ saleEnabled: false, listPrice: 18.5 }),
    );
    await act(async () => {
      await catalogUpdateCallback({ tier: "Silver" });
    });

    expect(await screen.findByRole("button", { name: "Sales paused" })).toBeDisabled();
    expect(screen.getAllByText("$18.50").length).toBeGreaterThan(0);
  });
});
