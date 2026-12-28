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

jest.mock("../../../services/notifications/pushService", () => ({
  __esModule: true,
  default: { sendPushToUser: jest.fn() },
}));

jest.mock("../../wallet/components/XevAvatar", () => () => null);
jest.mock("../../Modals/TransactionPinModal", () => () => null);
jest.mock("../../Modals/TwoFAModal", () => () => null);
jest.mock("../../Modals/TwoFactorSetupModal", () => ({ show, onSuccess }) => (
  show ? <div role="dialog" aria-label="Two-factor setup"><button type="button" onClick={onSuccess}>Complete setup</button></div> : null
));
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
    fireEvent.click(screen.getByRole("button", { name: /Send EP/ }));
    fireEvent.change(screen.getByPlaceholderText("Search active users by username"), {
      target: { value: "notthereal" },
    });

    expect(await screen.findByText("@notthereal")).toBeInTheDocument();
    await waitFor(() => {
      expect(query.select).toHaveBeenCalledWith(
        "id, username, full_name, account_status, avatar_id, avatar_metadata",
      );
    });
  });

  it("previews the branded sender selected for a delivery purpose", () => {
    render(<TreasuryWalletPanel adminData={{ user_id: "admin-1" }} />);
    fireEvent.click(screen.getByRole("button", { name: /Send EP/ }));
    fireEvent.change(screen.getByLabelText("Delivery channel and purpose"), {
      target: { value: "growth" },
    });

    expect(screen.getByText("Xeevia Growth")).toBeInTheDocument();
    expect(screen.getByText("Growth programs and platform expansion")).toBeInTheDocument();
  });

  it("shows validation feedback inside the send dialog", () => {
    render(<TreasuryWalletPanel adminData={{ user_id: "admin-1" }} />);
    fireEvent.click(screen.getByRole("button", { name: /Send EP/ }));
    fireEvent.click(screen.getByRole("button", { name: "Continue securely" }));

    expect(screen.getByRole("alert")).toHaveTextContent("Select an active recipient.");
  });

  it("opens 2FA setup instead of attempting a treasury send when 2FA is disabled", async () => {
    render(<TreasuryWalletPanel adminData={{ user_id: "admin-1" }} />);
    fireEvent.click(screen.getByRole("button", { name: /Send EP/ }));
    fireEvent.click(screen.getByRole("button", { name: "Set up 2FA" }));

    expect(screen.getByRole("dialog", { name: "Two-factor setup" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Complete setup" }));
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Set up 2FA" })).not.toBeInTheDocument();
    });
    expect(screen.getByText(/2FA is enabled/)).toBeInTheDocument();
  });

  it("opens the send dialog when requested from the Liquidity header", async () => {
    const onSendRequestHandled = jest.fn();
    render(
      <TreasuryWalletPanel
        adminData={{ user_id: "admin-1" }}
        openSendRequest
        onSendRequestHandled={onSendRequestHandled}
      />,
    );

    expect(await screen.findByRole("dialog", { name: "Send EP" })).toBeInTheDocument();
    expect(onSendRequestHandled).toHaveBeenCalled();
  });
});
