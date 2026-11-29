import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import FoundersCardsSection from "./FoundersCardsSection";
import { foundersCardService } from "../../../services/foundersCardService";

jest.mock("../../../services/foundersCardService", () => ({
  foundersCardService: {
    getAdminConfig: jest.fn(),
    updateTier: jest.fn(),
    updatePolicy: jest.fn(),
    importRegistry: jest.fn(),
  },
  parseFoundersCardsCsv: jest.fn(),
}));

function createConfig({ currency = "USD" } = {}) {
  return {
    registry_count: 1400,
    policy: { reservation_hours: 24, late_paystack_action: "auto_refund" },
    late_payments: [],
    tiers: ["Silver", "Gold", "Diamond", "VIP"].map((tier, index) => ({
      tier,
      supply: [900, 300, 150, 50][index],
      list_price: [12, 25, 50, 100][index],
      price_currency: currency,
      max_per_user: 1,
      sale_enabled: false,
      transfers_enabled: false,
      available: [900, 300, 150, 50][index],
      reserved: 0,
      owned: 0,
    })),
  };
}

describe("FoundersCardsSection tier controls", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    foundersCardService.getAdminConfig.mockResolvedValue(createConfig());
    foundersCardService.updateTier.mockResolvedValue();
  });

  it("saves a sales toggle immediately and rolls the optimistic state back on failure", async () => {
    let rejectUpdate;
    foundersCardService.updateTier.mockImplementation(() => new Promise((resolve, reject) => {
      rejectUpdate = reject;
    }));

    render(<FoundersCardsSection />);
    const salesSwitch = await screen.findByRole("switch", { name: "Enable Silver sales" });
    expect(salesSwitch).toHaveAttribute("aria-checked", "false");
    expect(screen.getAllByText("OFF · Sales paused")).toHaveLength(4);
    expect(screen.getByRole("switch", { name: "Allow Silver internal transfers" })).toHaveAttribute("aria-checked", "false");
    fireEvent.click(salesSwitch);

    expect(salesSwitch).toBeChecked();
    expect(screen.getByText("ON · Sales enabled")).toBeInTheDocument();
    await waitFor(() => {
      expect(foundersCardService.updateTier).toHaveBeenCalledWith(
        "Silver",
        expect.objectContaining({ sale_enabled: true, price_currency: "USD" }),
      );
    });

    await act(async () => rejectUpdate(new Error("Sales update denied.")));
    expect(salesSwitch).not.toBeChecked();
    expect(await screen.findByRole("alert")).toHaveTextContent("Sales update denied.");
  });

  it("saves edited tier pricing through the CEO control", async () => {
    render(<FoundersCardsSection />);
    const priceInput = (await screen.findAllByLabelText("Price (USD)", { selector: "input" }))[0];
    fireEvent.change(priceInput, { target: { value: "18.5" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Save tier settings" })[0]);

    await waitFor(() => {
      expect(foundersCardService.updateTier).toHaveBeenCalledWith(
        "Silver",
        expect.objectContaining({ list_price: "18.5", price_currency: "USD" }),
      );
    });
    expect(await screen.findByRole("status")).toHaveTextContent("Silver settings saved.");
  });

  it("previews full-supply and available-inventory revenue using unsaved USD prices", async () => {
    render(<FoundersCardsSection />);
    const revenue = await screen.findByRole("region", { name: "Revenue potential (USD)" });

    expect(within(revenue).getByLabelText("Full-supply potential total")).toHaveTextContent("$30,800.00");
    expect(within(revenue).getByLabelText("Available-inventory potential total")).toHaveTextContent("$30,800.00");

    const priceInput = (await screen.findAllByLabelText("Price (USD)", { selector: "input" }))[0];
    fireEvent.change(priceInput, { target: { value: "18.5" } });

    expect(within(revenue).getByLabelText("Full-supply potential total")).toHaveTextContent("$36,650.00");
    expect(within(revenue).getByLabelText("Available-inventory potential total")).toHaveTextContent("$36,650.00");
    expect(foundersCardService.updateTier).not.toHaveBeenCalled();
  });

  it("excludes tiers until their USD price is confirmed", async () => {
    foundersCardService.getAdminConfig.mockResolvedValue(createConfig({ currency: null }));
    render(<FoundersCardsSection />);

    const revenue = await screen.findByRole("region", { name: "Revenue potential (USD)" });
    expect(within(revenue).getByLabelText("Full-supply potential total")).toHaveTextContent("$0.00");
    expect(within(revenue).getByText("All configured tiers · 0 of 4 priced")).toBeInTheDocument();
    expect(within(revenue).getAllByText("Confirm a USD price to include this tier.")).toHaveLength(4);
  });

  it("does not allow sales before saved currency confirmation", async () => {
    foundersCardService.getAdminConfig.mockResolvedValue(createConfig({ currency: null }));
    render(<FoundersCardsSection />);

    expect(await screen.findByRole("switch", { name: "Enable Silver sales" })).toBeDisabled();
  });
});
