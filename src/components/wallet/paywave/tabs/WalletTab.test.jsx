import React from "react";
import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";
import WalletTab from "./WalletTab";

jest.mock("../components/UI", () => ({
  Header: ({ title }) => <h1>{title}</h1>,
  CopyField: () => null,
  PlainField: () => null,
}));

jest.mock("../../../Modals/TransactionPinModal", () => () => null);
jest.mock("../../../Modals/TwoFAModal", () => () => null);
jest.mock("../../../../components/Auth/AuthContext", () => ({
  useAuth: () => ({ profile: { id: "user-1" } }),
}));
jest.mock("../../../../services/wallet/withdrawServiceV2", () => ({
  verifyWithdrawalPin: jest.fn(),
}));

describe("PayWave send transfer type", () => {
  it("selects between internal and bank transfers with two inline toggle buttons", () => {
    render(<WalletTab view="send" pwBalance={10000} />);

    const internalTransfer = screen.getByRole("button", { name: /Xeevia · Free/ });
    const bankTransfer = screen.getByRole("button", { name: /Bank · OPay/ });

    expect(internalTransfer).toHaveAttribute("aria-pressed", "false");
    expect(bankTransfer).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(internalTransfer);
    expect(internalTransfer).toHaveAttribute("aria-pressed", "true");
    expect(bankTransfer).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByPlaceholderText("@username")).toBeInTheDocument();

    fireEvent.click(bankTransfer);
    expect(internalTransfer).toHaveAttribute("aria-pressed", "false");
    expect(bankTransfer).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByPlaceholderText("Phone or account number")).toBeInTheDocument();
  });
});
