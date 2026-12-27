import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import TreasuryWalletPanel from "./TreasuryWalletPanel";
import { supabase } from "../../../services/config/supabase";
import { epTreasuryService } from "../../../services/wallet/epTreasuryService";

jest.mock("../../../services/config/supabase", () => ({
  supabase: {
    from: jest.fn(),
    rpc: jest.fn(),
  },
}));

jest.mock("../../../services/wallet/epTreasuryService", () => ({
  epTreasuryService: {
    getBalances: jest.fn(),
    getCategorySummary: jest.fn(),
    getLedger: jest.fn(),
  },
}));

jest.mock("../../wallet/components/XevAvatar", () => () => null);
jest.mock("../../Modals/TransactionPinModal", () => () => null);
jest.mock("../../Modals/TwoFAModal", () => () => null);
jest.mock("../AdminUI.jsx", () => ({ C: { text: "#fff", muted: "#aaa", accent: "#afa", info: "#acf", success: "#afa", danger: "#f88", warn: "#fc8" } }));
jest.mock("../../../contexts/ToastContext", () => ({
  notifyAdminAction: jest.fn(),
  notifyAdminActionFailed: jest.fn(),
}));

describe("TreasuryWalletPanel recipient search", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    epTreasuryService.getBalances.mockResolvedValue({});
    epTreasuryService.getCategorySummary.mockResolvedValue([]);
    epTreasuryService.getLedger.mockResolvedValue([]);
    supabase.rpc.mockResolvedValue({ data: { has_pin: true }, error: null });
  });

  it("searches profiles using the schema's avatar fields", async () => {
    const searchResults = [{
      id: "recipient-1",
      username: "notthereal",
      full_name: "Not Thereal",
      account_status: "active",
      avatar_id: "avatar-1",
      avatar_metadata: {},
    }];
    const query = {
      select: jest.fn(function () { return this; }),
      eq: jest.fn(function () { return this; }),
      ilike: jest.fn(function () { return this; }),
      neq: jest.fn(function () { return this; }),
      limit: jest.fn().mockResolvedValue({ data: searchResults, error: null }),
      maybeSingle: jest.fn().mockResolvedValue({ data: { require_2fa: false }, error: null }),
    };
    supabase.from.mockReturnValue(query);

    render(<TreasuryWalletPanel adminData={{ user_id: "admin-1" }} />);
    fireEvent.change(screen.getByPlaceholderText("Search active user"), {
      target: { value: "notthereal" },
    });

    expect(await screen.findByText("@notthereal")).toBeInTheDocument();
    await waitFor(() => {
      expect(query.select).toHaveBeenCalledWith(
        "id, username, full_name, account_status, avatar_id, avatar_metadata",
      );
    });
  });
});
