import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import OverviewTab from "./OverviewTab";

jest.mock("../components/BalanceCard", () => ({
  __esModule: true,
  default: ({ onDeposit }) => (
    <button type="button" onClick={onDeposit}>Balance deposit</button>
  ),
}));

jest.mock("../../Shared/ProfilePreview", () => ({
  __esModule: true,
  default: () => null,
}));

const transactions = [
  {
    id: "in-1",
    amount: 25,
    change_type: "credit",
    displayCurrency: "EP",
    displayLabel: "Earned",
    created_at: new Date().toISOString(),
  },
  {
    id: "out-1",
    amount: 5,
    change_type: "debit",
    displayCurrency: "EP",
    displayLabel: "Sent",
    created_at: new Date().toISOString(),
  },
];

describe("Wallet overview", () => {
  const setActiveTab = jest.fn();

  beforeEach(() => setActiveTab.mockClear());

  it("keeps Send, Receive, Assets, and expandable More as the primary actions", () => {
    render(
      <OverviewTab
        balance={{ points: 100, tokens: 10 }}
        setActiveTab={setActiveTab}
        loading={false}
        transactions={transactions}
        showPayWave={false}
      />,
    );

    expect(screen.getByRole("button", { name: "Send" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Receive" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Assets" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Withdraw" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /More/ }));
    expect(screen.getByRole("button", { name: "Withdraw" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Settings" })).toBeInTheDocument();
  });

  it("opens deposit from the balance card action", () => {
    render(
      <OverviewTab
        balance={{ points: 100, tokens: 10 }}
        setActiveTab={setActiveTab}
        loading={false}
        transactions={[]}
        showPayWave={false}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Balance deposit" }));
    expect(setActiveTab).toHaveBeenCalledWith("deposit");
  });

  it("filters history and reports real income and expense totals in analytics", () => {
    render(
      <OverviewTab
        balance={{ points: 100, tokens: 10 }}
        setActiveTab={setActiveTab}
        loading={false}
        transactions={transactions}
        showPayWave={false}
      />,
    );

    fireEvent.click(screen.getByRole("tab", { name: "Analytics" }));
    expect(screen.getByText("+25 EP")).toBeInTheDocument();
    expect(screen.getByText("−5 EP")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /EP income and expenses/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "History" }));
    fireEvent.click(screen.getByRole("button", { name: "Income" }));
    expect(screen.getByText("Earned")).toBeInTheDocument();
    expect(screen.queryByText("Sent")).not.toBeInTheDocument();
  });
});
